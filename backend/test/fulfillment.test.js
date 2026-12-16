import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import {
  AuditLog,
  BloodRequest,
  Donation,
  Donor,
  DonorResponse,
  Hospital,
  Notification,
  User,
} from '../src/models/index.js';
import { fulfillRequest } from '../src/services/fulfillmentService.js';

const uri = process.env.BLOODLINK_FULFILLMENT_TEST_URI;
const integration = uri ? describe : describe.skip;
const id = () => new mongoose.Types.ObjectId();

integration('fulfillment on a real replica set', () => {
  const models = [
    AuditLog,
    BloodRequest,
    Donation,
    Donor,
    DonorResponse,
    Hospital,
    Notification,
    User,
  ];
  let actor, donorId, recipientUserId, requestId, options;

  beforeAll(async () => {
    await mongoose.connect(uri, {
      dbName: 'bloodlink_fulfill_' + randomUUID().replaceAll('-', ''),
      serverSelectionTimeoutMS: 5000,
    });
    await Promise.all(models.map((model) => model.init()));
    await Donation.createIndexes();
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Promise.all(models.map((model) => model.deleteMany({})));
    actor = { id: id(), role: 'hospital' };
    donorId = id();
    recipientUserId = id();
    requestId = id();
    const hospitalId = id();
    await User.collection.insertOne({
      _id: actor.id,
      role: actor.role,
      accountStatus: 'active',
      email: 'fixture@example.test',
    });
    await Hospital.collection.insertOne({
      _id: hospitalId,
      staffUserIds: [actor.id],
      approvalStatus: 'approved',
    });
    await BloodRequest.collection.insertOne({
      _id: requestId,
      hospitalId,
      status: 'matched',
      units: 3,
      expiresAt: new Date(Date.now() + 120_000),
      statusHistory: [],
    });
    await Donor.collection.insertOne({ _id: donorId, userId: recipientUserId });
    await DonorResponse.collection.insertOne({ requestId, donorId, status: 'accepted' });
    options = { actor, confirmations: [{ donorId, units: 2 }], note: 'Verified in fixture' };
  });

  async function counts() {
    return Promise.all([Donation, Notification, AuditLog].map((model) => model.countDocuments({})));
  }

  test.each(['open', 'matched'])('fulfills from %s with all related records', async (status) => {
    await BloodRequest.updateOne({ _id: requestId }, { status });
    const result = await fulfillRequest(requestId, options);
    expect(result).toMatchObject({
      alreadyFulfilled: false,
      request: { status: 'fulfilled' },
      donations: [{ donorId, units: 2 }],
    });
    expect(result.request.statusHistory.map(({ from, to }) => [from, to])).toEqual(
      status === 'open'
        ? [
            ['open', 'matched'],
            ['matched', 'fulfilled'],
          ]
        : [['matched', 'fulfilled']],
    );
    expect(await counts()).toEqual([1, 1, 1]);
    expect(await Notification.findOne().lean()).toMatchObject({
      recipientUserId,
      relatedRequestId: requestId,
      type: 'requestFulfilled',
    });
    expect(await AuditLog.findOne().lean()).toMatchObject({
      action: 'request.fulfilled',
      before: { status },
      after: { status: 'fulfilled' },
    });
    expect(await DonorResponse.findOne().lean()).toMatchObject({ status: 'accepted' });
  });

  test.each([3, 5, 7, 9])('T-06 rolls back after step %i', async (failAt) => {
    await expect(
      fulfillRequest(requestId, {
        ...options,
        hooks: {
          afterStep(step) {
            if (step === failAt) throw new Error('forced failure');
          },
        },
      }),
    ).rejects.toThrow('forced failure');
    expect(await BloodRequest.findById(requestId).lean()).toMatchObject({
      status: 'matched',
      statusHistory: [],
    });
    expect(await counts()).toEqual([0, 0, 0]);
  });

  test('replay returns the original donation even with different confirmations', async () => {
    const first = await fulfillRequest(requestId, options);
    const result = await fulfillRequest(requestId, {
      ...options,
      confirmations: [{ donorId: id(), units: 1 }],
    });
    expect(result).toMatchObject({
      alreadyFulfilled: true,
      donations: [{ _id: first.donations[0]._id }],
    });
    expect(await counts()).toEqual([1, 1, 1]);
  });

  test('concurrent fulfillment commits once', async () => {
    const results = await Promise.all([
      fulfillRequest(requestId, options),
      fulfillRequest(requestId, options),
    ]);
    expect(results.map(({ alreadyFulfilled }) => alreadyFulfilled).sort()).toEqual([false, true]);
    expect(await counts()).toEqual([1, 1, 1]);
  });

  test.each(['hospital', 'donor', 'admin'])('rejects unauthorized %s', async (role) => {
    const userId = id();
    await User.collection.insertOne({
      _id: userId,
      role,
      accountStatus: 'active',
      email: 'other@example.test',
    });
    await expect(
      fulfillRequest(requestId, { ...options, actor: { id: userId, role } }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test('rechecks current account status and hospital approval', async () => {
    await User.updateOne({ _id: actor.id }, { accountStatus: 'suspended' });
    await expect(fulfillRequest(requestId, options)).rejects.toMatchObject({ statusCode: 403 });
    await User.updateOne({ _id: actor.id }, { accountStatus: 'active' });
    await Hospital.updateOne({ staffUserIds: actor.id }, { approvalStatus: 'pending' });
    await expect(fulfillRequest(requestId, options)).rejects.toMatchObject({ statusCode: 403 });
  });

  test.each(['expired', 'cancelled', 'draft', 'elapsed'])('rejects %s', async (status) => {
    await BloodRequest.updateOne(
      { _id: requestId },
      status === 'elapsed' ? { expiresAt: new Date(0) } : { status },
    );
    await expect(fulfillRequest(requestId, options)).rejects.toMatchObject({ statusCode: 409 });
  });

  test.each([0, 1.5, 4])('rejects bad units %s', async (units) => {
    await expect(
      fulfillRequest(requestId, { ...options, confirmations: [{ donorId, units }] }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  test('rejects duplicate donors', async () => {
    await expect(
      fulfillRequest(requestId, {
        ...options,
        confirmations: [
          { donorId, units: 1 },
          { donorId, units: 1 },
        ],
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  test('rejects a donor without an accepted response and rolls back', async () => {
    await DonorResponse.updateOne({ requestId }, { status: 'declined' });
    await expect(fulfillRequest(requestId, options)).rejects.toMatchObject({ statusCode: 409 });
    expect(await counts()).toEqual([0, 0, 0]);
  });

  test('an existing donation without committed fulfillment is a conflict', async () => {
    await Donation.create({ requestId, donorId, units: 1, recordedBy: actor.id });
    await expect(fulfillRequest(requestId, options)).rejects.toMatchObject({ statusCode: 409 });
    expect(await BloodRequest.findById(requestId).lean()).toMatchObject({ status: 'matched' });
    expect(await counts()).toEqual([1, 0, 0]);
  });
});
