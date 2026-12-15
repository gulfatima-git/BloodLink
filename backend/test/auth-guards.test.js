import { beforeEach, expect, jest, test } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middleware/errors.js';
import { Hospital, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';

jest.unstable_mockModule('../src/config/db.js', () => ({
  connectDatabase: async () => ({ readyState: 1 }),
}));
const { authenticate, authorize, requireApprovedHospital, requireOwnerOrAdmin } =
  await import('../src/middleware/auth.js');

const userId = '660000000000000000000001';
const hospitalId = '660000000000000000000002';
const bearer = (role, accountStatus = 'active') =>
  'Bearer ' + signToken({ id: userId, role, accountStatus });
const query = (value) => ({ select: () => ({ lean: async () => value }) });
const write = jest.fn((_req, res) => res.sendStatus(204));
const ownerLookup = jest.fn(async () => hospitalId);
const recipientLookup = jest.fn(async () => '660000000000000000000003');
const app = express();
app.post('/requests', authenticate, authorize('hospital'), requireApprovedHospital, write);
app.patch(
  '/requests/:id',
  authenticate,
  authorize('hospital', 'admin'),
  requireOwnerOrAdmin(ownerLookup, { ownerType: 'hospital' }),
  write,
);
app.patch(
  '/notifications/:id/read',
  authenticate,
  authorize('donor', 'hospital', 'admin'),
  requireOwnerOrAdmin(recipientLookup, { allowAdmin: false }),
  write,
);
app.use(errorHandler);

const userLookup = jest.spyOn(User, 'findById');
const hospitalLookup = jest.spyOn(Hospital, 'findOne');
beforeEach(() => {
  jest.clearAllMocks();
  hospitalLookup.mockReturnValue(query({ _id: hospitalId }));
});

test.each([
  ['donor', 403],
  ['hospital', 204],
  ['admin', 403],
])('T-02: %s on hospital publishing returns %i', async (role, status) => {
  userLookup.mockReturnValue(query({ _id: userId, role, accountStatus: 'active' }));
  await request(app).post('/requests').set('Authorization', bearer(role)).expect(status);
  expect(write).toHaveBeenCalledTimes(status === 204 ? 1 : 0);
  expect(hospitalLookup).toHaveBeenCalledTimes(status === 204 ? 1 : 0);
});

test('FR-13: suspension in MongoDB blocks an earlier active token', async () => {
  userLookup.mockReturnValue(query({ _id: userId, role: 'hospital', accountStatus: 'suspended' }));
  await request(app).post('/requests').set('Authorization', bearer('hospital')).expect(403);
  expect(write).not.toHaveBeenCalled();
  expect(hospitalLookup).not.toHaveBeenCalled();
});

test('rejects missing and invalid tokens before looking up the account', async () => {
  await request(app).post('/requests').expect(401);
  await request(app).post('/requests').set('Authorization', 'Bearer invalid').expect(401);
  expect(userLookup).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

test('rejects a valid token for an account that was deleted', async () => {
  userLookup.mockReturnValue(query(null));
  await request(app).post('/requests').set('Authorization', bearer('hospital')).expect(401);
  expect(write).not.toHaveBeenCalled();
});

test('uses the current role rather than a stale hospital claim', async () => {
  userLookup.mockReturnValue(query({ _id: userId, role: 'donor', accountStatus: 'active' }));
  await request(app).post('/requests').set('Authorization', bearer('hospital')).expect(403);
  expect(write).not.toHaveBeenCalled();
});

test('FR-04: unapproved hospital cannot publish', async () => {
  userLookup.mockReturnValue(query({ _id: userId, role: 'hospital', accountStatus: 'active' }));
  hospitalLookup.mockReturnValue(query(null));
  await request(app).post('/requests').set('Authorization', bearer('hospital')).expect(403);
  expect(hospitalLookup).toHaveBeenCalledWith({ staffUserIds: userId, approvalStatus: 'approved' });
  expect(write).not.toHaveBeenCalled();
});

test('pending hospital staff cannot publish', async () => {
  userLookup.mockReturnValue(query({ _id: userId, role: 'hospital', accountStatus: 'pending' }));
  await request(app)
    .post('/requests')
    .set('Authorization', bearer('hospital', 'pending'))
    .expect(403);
  expect(hospitalLookup).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

test('hospital ownership checks the stored owner, while an admin may edit existing requests', async () => {
  userLookup.mockReturnValue(query({ _id: userId, role: 'hospital', accountStatus: 'active' }));
  hospitalLookup.mockReturnValue(query(null));
  await request(app).patch('/requests/demo').set('Authorization', bearer('hospital')).expect(404);
  expect(hospitalLookup).toHaveBeenCalledWith({
    _id: hospitalId,
    staffUserIds: userId,
    approvalStatus: 'approved',
  });
  expect(write).not.toHaveBeenCalled();
  userLookup.mockReturnValue(query({ _id: userId, role: 'admin', accountStatus: 'active' }));
  await request(app).patch('/requests/demo').set('Authorization', bearer('admin')).expect(204);
  await request(app)
    .patch('/notifications/demo/read')
    .set('Authorization', bearer('admin'))
    .expect(404);
  expect(write).toHaveBeenCalledTimes(1);
});
