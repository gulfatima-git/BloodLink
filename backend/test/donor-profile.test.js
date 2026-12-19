import { beforeEach, expect, jest, test } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middleware/errors.js';
import { Donor, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';
import { toPublicDonorSummary } from '../src/utils/serializers.js';

jest.unstable_mockModule('../src/config/db.js', () => ({
  connectDatabase: async () => ({ readyState: 1 }),
}));
const { adminDonorRouter, donorRouter } = await import('../src/routes/donors.js');
const app = express()
  .use(express.json())
  .use('/api/v1/donors', donorRouter)
  .use('/api/v1/admin/donors', adminDonorRouter)
  .use(errorHandler);

const ownerId = '660000000000000000000001';
const profileId = '660000000000000000000002';
const otherId = '660000000000000000000003';
const originalTime = new Date(0);
const session = {};
const token = (role, id = ownerId) => 'Bearer ' + signToken({ id, role, accountStatus: 'active' });

let profile;
const userLookup = jest.spyOn(User, 'findById');
const ownerLookup = jest.spyOn(Donor, 'findOne');
const adminLookup = jest.spyOn(Donor, 'findById');
const save = jest.spyOn(Donor.prototype, 'save');
const transact = jest.spyOn(Donor.db, 'transaction');

beforeEach(() => {
  jest.clearAllMocks();
  profile = new Donor({
    _id: profileId,
    userId: ownerId,
    city: 'Karachi',
    bloodGroup: 'O+',
    phone: '+92 000-1234567',
    location: { type: 'Point', coordinates: [67.0011, 24.8607] },
    consentUpdatedAt: originalTime,
  });
  userLookup.mockImplementation((id) => ({
    select: () => ({
      lean: async () => ({
        _id: id,
        role: id === ownerId ? 'donor' : 'admin',
        accountStatus: 'active',
      }),
    }),
  }));
  ownerLookup.mockImplementation(({ userId }) => ({
    select: () => {
      const result = Promise.resolve(userId === ownerId ? profile : null);
      result.session = () => result;
      return result;
    },
  }));
  adminLookup.mockReturnValue({ select: async () => profile });
  save.mockResolvedValue(undefined);
  transact.mockImplementation((work) => work(session));
});

test('owner reads own phone and rounded point using authenticated ID', async () => {
  const { body } = await request(app)
    .get('/api/v1/donors/me')
    .query({ userId: otherId })
    .set('Authorization', token('donor'))
    .expect(200);
  expect(ownerLookup).toHaveBeenCalledWith({ userId: ownerId });
  expect(body.data).toMatchObject({
    id: profileId,
    phone: profile.phone,
    approximateLocation: { coordinates: [67, 24.86] },
  });
  expect(body.data).not.toHaveProperty('location');
});

test('T-11: admin gets no phone or location, and non-admins cannot read by profile ID', async () => {
  const path = '/api/v1/admin/donors/' + profileId;
  const { body } = await request(app)
    .get(path)
    .set('Authorization', token('admin', otherId))
    .expect(200);
  for (const field of ['phone', 'location', 'approximateLocation', 'userId']) {
    expect(body.data).not.toHaveProperty(field);
  }
  await request(app).get(path).set('Authorization', token('donor')).expect(403);
  await request(app)
    .get('/api/v1/donors/' + profileId)
    .set('Authorization', token('donor'))
    .expect(404);
  userLookup.mockReturnValue({
    select: () => ({
      lean: async () => ({
        _id: otherId,
        role: 'hospital',
        accountStatus: 'active',
      }),
    }),
  });
  await request(app)
    .get('/api/v1/donors/me')
    .set('Authorization', token('hospital', otherId))
    .expect(403);
  await request(app).get(path).set('Authorization', token('hospital', otherId)).expect(403);
  expect(adminLookup).toHaveBeenCalledTimes(1);
});

test.each(['role', 'userId', 'accountStatus'])(
  'rejects PATCH field %s before any write',
  async (field) => {
    await request(app)
      .patch('/api/v1/donors/me')
      .set('Authorization', token('donor'))
      .send({ city: 'Lahore', [field]: 'admin' })
      .expect(422);
    expect(transact).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  },
);

test('rounds stored location and timestamps actual consent changes only', async () => {
  const path = '/api/v1/donors/me';
  await request(app)
    .patch(path)
    .set('Authorization', token('donor'))
    .send({ city: 'Lahore' })
    .expect(200);
  expect(profile.consentUpdatedAt).toEqual(originalTime);
  await request(app)
    .patch(path)
    .set('Authorization', token('donor'))
    .send({
      availability: 'available',
      locationVisible: true,
      location: { type: 'Point', coordinates: [74.3587, 31.5204] },
    })
    .expect(200);
  expect(profile.location.coordinates).toEqual([74.36, 31.52]);
  expect(profile.consentUpdatedAt.getTime()).toBeGreaterThan(0);
  expect(save).toHaveBeenCalledWith({ session });
  save.mockClear();
  await request(app)
    .patch(path)
    .set('Authorization', token('donor'))
    .send({ location: null })
    .expect(422);
  expect(save).not.toHaveBeenCalled();
});

test('public summary omits phone and shows only an opted-in approximate point', () => {
  const hidden = toPublicDonorSummary(profile);
  expect(hidden).toEqual({
    donorId: profileId,
    bloodGroup: 'O+',
    city: 'Karachi',
    availability: false,
  });
  profile.locationVisible = true;
  expect(toPublicDonorSummary(profile)).toEqual({
    ...hidden,
    approximateLocation: { type: 'Point', coordinates: [67, 24.86] },
  });
});

test('donor can update the account display name without editing other profile fields', async () => {
  const update = jest.spyOn(User, 'updateOne').mockResolvedValue({ matchedCount: 1 });
  try {
    const { body } = await request(app)
      .patch('/api/v1/donors/me')
      .set('Authorization', token('donor'))
      .send({ fullName: 'Updated Demo Name' })
      .expect(200);
    expect(body.data.fullName).toBe('Updated Demo Name');
    expect(update).toHaveBeenCalledWith(
      { _id: ownerId, role: 'donor', accountStatus: 'active' },
      { $set: { name: 'Updated Demo Name' } },
      { session },
    );
  } finally {
    update.mockRestore();
  }
});
