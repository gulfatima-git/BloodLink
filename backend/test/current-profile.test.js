import { beforeEach, expect, jest, test } from '@jest/globals';
import request from 'supertest';
import { Hospital, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';

jest.unstable_mockModule('../src/config/db.js', () => ({
  connectDatabase: async () => ({ readyState: 1 }),
}));
const { default: app } = await import('../src/app.js');

const id = '660000000000000000000001';
const path = '/api/v1/hospitals/me';
const findUser = jest.spyOn(User, 'findById');
const findHospital = jest.spyOn(Hospital, 'findOne');
const transaction = jest.spyOn(Hospital.db, 'transaction');
const location = { type: 'Point', coordinates: [67, 24.86] };

function bearer(role = 'hospital') {
  return 'Bearer ' + signToken({ id, role, accountStatus: 'pending' });
}

let user;
let hospital;
beforeEach(() => {
  jest.clearAllMocks();
  user = {
    _id: id,
    role: 'hospital',
    accountStatus: 'pending',
    name: 'Ali Khan',
    email: 'staff@example.test',
    save: jest.fn(),
  };
  hospital = {
    _id: '660000000000000000000002',
    name: 'Demo Hospital',
    city: 'Karachi',
    location,
    approvalStatus: 'pending',
    save: jest.fn(),
    set(fields) {
      Object.assign(this, fields);
    },
  };
  findUser.mockReturnValue({
    select: () => ({ lean: async () => user, session: async () => user }),
  });
  findHospital.mockReturnValue({ lean: async () => hospital, session: async () => hospital });
  transaction.mockImplementation((work) => work('session'));
});

test('auth/me and hospitals/me return the pending hospital in data', async () => {
  for (const url of ['/api/v1/auth/me', path]) {
    const { body } = await request(app).get(url).set('Authorization', bearer()).expect(200);
    expect(body.data).toMatchObject({
      id,
      fullName: 'Ali Khan',
      role: 'hospital',
      phone: '',
      hospital: { approvalStatus: 'pending', area: '', location },
    });
  }
  expect(findHospital).toHaveBeenCalledWith({ staffUserIds: id });
});

test('pending staff can save the profile form without changing approval', async () => {
  const { body } = await request(app)
    .patch(path)
    .set('Authorization', bearer())
    .send({
      fullName: 'Sara Khan',
      hospitalName: 'New Hospital',
      phone: '03001234567',
      address: 'Demo Road',
      city: 'Karachi',
      area: 'Clifton',
      location,
      licenseNumber: 'DEMO-42',
    })
    .expect(200);
  expect(body.data).toMatchObject({
    fullName: 'Sara Khan',
    phone: '03001234567',
    hospital: {
      name: 'New Hospital',
      area: 'Clifton',
      licenseNumber: 'DEMO-42',
      approvalStatus: 'pending',
    },
  });
  expect(findHospital).toHaveBeenCalledWith({ staffUserIds: id });
  expect(user.save).toHaveBeenCalledWith({ session: 'session' });
  expect(hospital.save).toHaveBeenCalledWith({ session: 'session' });
});

test('staff cannot patch approval status', async () => {
  await request(app)
    .patch(path)
    .set('Authorization', bearer())
    .send({ approvalStatus: 'approved' })
    .expect(422);
  expect(transaction).not.toHaveBeenCalled();
});

test('hospital profile rejects another role and missing staff membership', async () => {
  hospital = null;
  await request(app).get(path).set('Authorization', bearer()).expect(404);
  user.role = 'donor';
  await request(app).get(path).set('Authorization', bearer('donor')).expect(403);
});

test('logout acknowledges an authenticated client and requires a token', async () => {
  const url = '/api/v1/auth/logout';
  await request(app).post(url).expect(401);
  await request(app)
    .post(url)
    .set('Authorization', bearer())
    .expect(200, {
      success: true,
      data: { loggedOut: true },
    });
});
