import { beforeEach, expect, jest, test } from '@jest/globals';
import request from 'supertest';
import { AuditLog, Hospital, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';

jest.unstable_mockModule('../src/config/db.js', () => ({
  connectDatabase: async () => ({ readyState: 1 }),
}));
const { default: app } = await import('../src/app.js');
const actor = '660000000000000000000001';
const id = '660000000000000000000002';
const url = '/api/v1/admin/hospitals/' + id + '/approve';
const findUser = jest.spyOn(User, 'findById');
const findHospital = jest.spyOn(Hospital, 'findById');
const transaction = jest.spyOn(Hospital.db, 'transaction');
const updateStaff = jest.spyOn(User, 'updateMany');
const createAudit = jest.spyOn(AuditLog, 'create');
const findAudit = jest.spyOn(AuditLog, 'findOne');
let hospital;

function bearer(role = 'admin') {
  const accountStatus = 'active';
  findUser.mockReturnValue({
    select: () => ({ lean: async () => ({ _id: actor, role, accountStatus }) }),
  });
  return 'Bearer ' + signToken({ id: actor, role, accountStatus });
}

beforeEach(() => {
  jest.clearAllMocks();
  hospital = {
    _id: id,
    name: 'Demo Hospital',
    approvalStatus: 'pending',
    staffUserIds: [actor],
    save: jest.fn(),
  };
  findHospital.mockReturnValue({ session: async () => hospital });
  transaction.mockImplementation((work) => work('session'));
  updateStaff.mockResolvedValue({});
  createAudit.mockResolvedValue([]);
});

test('approves a pending hospital, activates pending staff and audits in one transaction', async () => {
  const { body } = await request(app)
    .patch(url)
    .set('Authorization', bearer())
    .send({ note: 'Demo' })
    .expect(200);
  expect(body.data).toMatchObject({
    id,
    approvalStatus: 'approved',
    approvedAt: expect.any(String),
  });
  expect(hospital.save).toHaveBeenCalledWith({ session: 'session' });
  expect(updateStaff).toHaveBeenCalledWith(
    { _id: { $in: hospital.staffUserIds }, role: 'hospital', accountStatus: 'pending' },
    { $set: { accountStatus: 'active' } },
    { session: 'session' },
  );
  expect(createAudit).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        actorId: actor,
        entityId: id,
        action: 'hospital.approved',
        note: 'Demo',
      }),
    ],
    { session: 'session' },
  );
});

test('approved retry preserves the recorded approval timestamp without rewriting anything', async () => {
  hospital.approvalStatus = 'approved';
  const timestamp = new Date('2026-12-16T12:00:00Z');
  findAudit.mockReturnValue({ sort: () => ({ session: async () => ({ timestamp }) }) });
  const { body } = await request(app).patch(url).set('Authorization', bearer()).expect(200);
  expect(body.data.approvedAt).toBe(timestamp.toISOString());
  expect(hospital.save).not.toHaveBeenCalled();
  expect(updateStaff).not.toHaveBeenCalled();
  expect(createAudit).not.toHaveBeenCalled();
});

test('rejects unauthorized callers and unsupported bodies before any transaction', async () => {
  await request(app).patch(url).expect(401);
  await request(app).patch(url).set('Authorization', bearer('hospital')).expect(403);
  await request(app)
    .patch(url)
    .set('Authorization', bearer())
    .send({ approvalStatus: 'approved' })
    .expect(422);
  expect(transaction).not.toHaveBeenCalled();
});

test('returns conflict for a rejected hospital and not-found for an unknown hospital', async () => {
  hospital.approvalStatus = 'rejected';
  await request(app).patch(url).set('Authorization', bearer()).expect(409);
  hospital = null;
  await request(app).patch(url).set('Authorization', bearer()).expect(404);
  expect(createAudit).not.toHaveBeenCalled();
});
