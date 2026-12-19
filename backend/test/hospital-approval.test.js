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

test('lists pending hospitals with stable pagination and safe fields', async () => {
  const lean = jest.fn().mockResolvedValue([
    {
      _id: id,
      name: 'Demo Hospital',
      city: 'Karachi',
      approvalStatus: 'pending',
    },
  ]);
  const query = { select: jest.fn(), sort: jest.fn(), skip: jest.fn(), limit: jest.fn(), lean };
  for (const method of ['select', 'sort', 'skip', 'limit']) query[method].mockReturnValue(query);
  const find = jest.spyOn(Hospital, 'find').mockReturnValue(query);
  const count = jest.spyOn(Hospital, 'countDocuments').mockResolvedValue(3);
  try {
    const list = '/api/v1/admin/hospitals';
    await request(app).get(list).set('Authorization', bearer('hospital')).expect(403);
    await request(app).get(list).set('Authorization', bearer()).query({ limit: 101 }).expect(422);
    expect(find).not.toHaveBeenCalled();
    const { body } = await request(app)
      .get(list)
      .set('Authorization', bearer())
      .query({ approvalStatus: 'pending', page: 2, limit: 2 })
      .expect(200);
    expect(find).toHaveBeenCalledWith({ approvalStatus: 'pending' });
    expect(count).toHaveBeenCalledWith({ approvalStatus: 'pending' });
    expect(query.sort).toHaveBeenCalledWith({ name: 1, _id: 1 });
    expect(query.skip).toHaveBeenCalledWith(2);
    expect(query.limit).toHaveBeenCalledWith(2);
    expect(body).toEqual({
      success: true,
      data: [{ id, name: 'Demo Hospital', city: 'Karachi', approvalStatus: 'pending' }],
      meta: { page: 2, limit: 2, total: 3, totalPages: 2 },
    });
  } finally {
    find.mockRestore();
    count.mockRestore();
  }
});

test('rejects a pending hospital and suspends only its pending staff', async () => {
  const rejectUrl = url.replace('/approve', '/reject');
  await request(app).patch(rejectUrl).set('Authorization', bearer('hospital')).expect(403);
  const { body } = await request(app).patch(rejectUrl).set('Authorization', bearer()).expect(200);
  expect(body.data).toMatchObject({
    id,
    approvalStatus: 'rejected',
    rejectedAt: expect.any(String),
  });
  expect(updateStaff).toHaveBeenCalledWith(
    { _id: { $in: hospital.staffUserIds }, role: 'hospital', accountStatus: 'pending' },
    { $set: { accountStatus: 'suspended' } },
    { session: 'session' },
  );
  expect(createAudit).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        action: 'hospital.rejected',
        after: { approvalStatus: 'rejected' },
      }),
    ],
    { session: 'session' },
  );
  hospital.approvalStatus = 'approved';
  await request(app).patch(rejectUrl).set('Authorization', bearer()).expect(409);
  expect(createAudit).toHaveBeenCalledTimes(1);
});
