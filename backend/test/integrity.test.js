import { expect, jest, test } from '@jest/globals';
import { Types } from 'mongoose';
import { AuditLog, Donor, DonorResponse, User } from '../src/models/index.js';
import { REQUEST_STATUSES } from '../src/shared/constants.js';
import { assertExists } from '../src/utils/assertExists.js';
import { canTransition, REQUEST_STATUS_TRANSITIONS } from '../src/utils/statusTransitions.js';

test('request transitions cover exactly the supported states and allowed edges', () => {
  const allowed = [
    'draft:open',
    'open:matched',
    'open:cancelled',
    'open:expired',
    'matched:fulfilled',
    'matched:cancelled',
    'matched:expired',
  ];
  expect(Object.keys(REQUEST_STATUS_TRANSITIONS)).toEqual(REQUEST_STATUSES);
  const permitted = REQUEST_STATUSES.flatMap((from) =>
    REQUEST_STATUSES.filter((to) => canTransition(from, to)).map((to) => from + ':' + to),
  );
  expect(permitted).toEqual(allowed);
  expect(canTransition('expired', 'fulfilled')).toBe(false);
  expect(canTransition('unknown', 'open')).toBe(false);
  expect(canTransition('__proto__', 'open')).toBe(false);
});

test('reference checks reject malformed IDs before querying and missing records after querying', async () => {
  const Model = { exists: jest.fn().mockResolvedValue(null) };
  await expect(assertExists(Model, 'bad-id')).rejects.toMatchObject({ statusCode: 400 });
  expect(Model.exists).not.toHaveBeenCalled();

  const id = new Types.ObjectId().toHexString();
  await expect(assertExists(Model, id)).rejects.toMatchObject({ statusCode: 404 });
  expect(Model.exists).toHaveBeenCalledWith({ _id: id });
});

test('reference checks use the supplied transaction session', async () => {
  const id = new Types.ObjectId();
  const session = {};
  const lookup = Promise.resolve({ _id: id });
  lookup.session = jest.fn();
  const Model = { exists: jest.fn().mockReturnValue(lookup) };

  await expect(assertExists(Model, id, { session })).resolves.toEqual({ _id: id });
  expect(lookup.session).toHaveBeenCalledWith(session);
});

test('audit entity references resolve each category to a registered model', () => {
  const targets = {
    user: 'User',
    donor: 'Donor',
    hospital: 'Hospital',
    bloodRequest: 'BloodRequest',
    donorResponse: 'DonorResponse',
    donation: 'Donation',
    notification: 'Notification',
  };
  const path = AuditLog.schema.path('entityId');
  expect(path.instance).toBe('ObjectId');
  for (const [entityType, target] of Object.entries(targets)) {
    const entry = new AuditLog({ entityType });
    expect(path.options.ref.call(entry)).toBe(target);
    expect(AuditLog.db.model(target).modelName).toBe(target);
  }
});

test('business uniqueness is declared on the required indexes', () => {
  for (const [Model, fields] of [
    [User, { email: 1 }],
    [Donor, { userId: 1 }],
    [DonorResponse, { requestId: 1, donorId: 1 }],
  ]) {
    expect(Model.schema.indexes()).toContainEqual([
      fields,
      expect.objectContaining({ unique: true }),
    ]);
  }
});
