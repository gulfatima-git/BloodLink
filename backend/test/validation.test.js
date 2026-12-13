import { expect, jest, test } from '@jest/globals';
import { Types } from 'mongoose';
import { applyValidators } from '../scripts/applyValidators.js';
import { collectionSchemas } from '../src/config/collection-validators.js';
import { BloodRequest, Donation, Donor, Hospital, User } from '../src/models/index.js';

const id = () => new Types.ObjectId();
const point = { type: 'Point', coordinates: [67.07, 24.91] };
function requestFixture(patch = {}) {
  return {
    hospitalId: id(),
    createdBy: id(),
    bloodGroup: 'O+',
    units: 2,
    urgency: 'urgent',
    city: 'Karachi',
    location: point,
    status: 'open',
    expiresAt: new Date(Date.now() + 86_400_000),
    ...patch,
  };
}

test('Mongoose rejects bloodGroup Z+ with ValidationError', async () => {
  const request = new BloodRequest(requestFixture({ bloodGroup: 'Z+' }));
  await expect(request.validate()).rejects.toMatchObject({
    name: 'ValidationError',
    errors: { bloodGroup: { kind: 'enum', value: 'Z+' } },
  });
});

test.each([
  ['zero units', { units: 0 }, 'units'],
  ['over-limit units', { units: 101 }, 'units'],
  ['fractional units', { units: 1.5 }, 'units'],
  ['unknown status', { status: 'unknown' }, 'status'],
  ['expired creation', { expiresAt: new Date(0) }, 'expiresAt'],
  [
    'longitude outside range',
    { location: { ...point, coordinates: [181, 24] } },
    'location.coordinates',
  ],
  [
    'latitude outside range',
    { location: { ...point, coordinates: [67, -91] } },
    'location.coordinates',
  ],
  ['extra dimension', { location: { ...point, coordinates: [67, 24, 0] } }, 'location.coordinates'],
  [
    'string coordinate',
    { location: { ...point, coordinates: ['67', 24] } },
    'location.coordinates',
  ],
])('rejects %s', async (_label, patch, path) => {
  const request = new BloodRequest(requestFixture(patch));
  await expect(request.validate()).rejects.toMatchObject({
    name: 'ValidationError',
    errors: { [path]: expect.any(Error) },
  });
});

test('valid new requests and expired persisted requests pass model validation', async () => {
  await expect(new BloodRequest(requestFixture()).validate()).resolves.toBeUndefined();
  const existing = BloodRequest.hydrate({
    ...requestFixture({ expiresAt: new Date(0), status: 'expired' }),
    _id: id(),
  });
  await expect(existing.validate()).resolves.toBeUndefined();
});

test('checks facility and user emails, donor phones, and donation units', async () => {
  await expect(
    new User({ email: 'invalid@', passwordHash: 'synthetic', role: 'donor' }).validate(),
  ).rejects.toMatchObject({ errors: { email: expect.any(Error) } });
  const hospital = new Hospital({
    name: 'Synthetic Hospital',
    city: 'Karachi',
    location: point,
    contactEmail: 'no-domain',
  });
  await expect(hospital.validate()).rejects.toMatchObject({
    errors: { contactEmail: expect.any(Error) },
  });
  const donor = new Donor({
    userId: id(),
    bloodGroup: 'O+',
    city: 'Karachi',
    phone: '+92 300-1234567',
  });
  await expect(donor.validate()).resolves.toBeUndefined();
  donor.phone = 'BAD-PHONE';
  await expect(donor.validate()).rejects.toMatchObject({ errors: { phone: expect.any(Error) } });
  const donation = new Donation({ donorId: id(), requestId: id(), recordedBy: id(), units: 101 });
  await expect(donation.validate()).rejects.toMatchObject({ errors: { units: expect.any(Error) } });
});

test('creates missing validators, skips unchanged ones, and updates only changed rules', async () => {
  const installed = new Map();
  const db = {
    listCollections: ({ name }) => ({
      next: async () => installed.has(name) ? { name, options: installed.get(name) } : null,
    }),
    createCollection: jest.fn(async (name, options) => installed.set(name, options)),
    command: jest.fn(async ({ collMod, ...options }) => installed.set(collMod, options)),
  };
  await applyValidators(db);
  expect(db.createCollection).toHaveBeenCalledTimes(8);
  expect(db.command).not.toHaveBeenCalled();
  await applyValidators(db);
  expect(db.createCollection).toHaveBeenCalledTimes(8);
  expect(db.command).not.toHaveBeenCalled();

  const previous = JSON.parse(JSON.stringify(installed.get('hospitals')));
  const hospitalStatus = previous.validator.$jsonSchema.properties.approvalStatus;
  hospitalStatus.enum = hospitalStatus.enum.filter((status) => status !== 'rejected');
  installed.set('hospitals', previous);
  await applyValidators(db);
  expect(db.command).toHaveBeenCalledTimes(1);
  expect(db.command).toHaveBeenCalledWith({
    collMod: 'hospitals',
    validator: { $jsonSchema: collectionSchemas.hospitals },
    validationLevel: 'strict',
    validationAction: 'error',
  });
  const options = {
    validator: { $jsonSchema: collectionSchemas.bloodRequests },
    validationLevel: 'strict',
    validationAction: 'error',
  };
  expect(db.createCollection).toHaveBeenCalledWith('bloodRequests', options);
  const { bloodGroup, units, status } = collectionSchemas.bloodRequests.properties;
  expect(bloodGroup.enum).not.toContain('Z+');
  expect(units).toMatchObject({ minimum: 1, maximum: 100, multipleOf: 1 });
  expect(status.enum).not.toContain('unknown');
});

test('reports denied updates without exposing MongoDB command details', async () => {
  const db = {
    listCollections: () => ({ next: async () => ({ options: {} }) }),
    command: jest.fn().mockRejectedValue(
      Object.assign(new Error('user is not allowed to do action collMod: private command details'), {
        code: 8000,
      }),
    ),
  };
  await expect(applyValidators(db)).rejects.toThrow(
    'Could not apply validation to users via collMod (MongoDB code 8000). The database user needs collMod permission on this collection.',
  );
});
