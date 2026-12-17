import { afterEach, expect, jest, test } from '@jest/globals';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { config } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errors.js';
import { Donor, Hospital, User } from '../src/models/index.js';

jest.unstable_mockModule('../src/middleware/require-database.js', () => ({
  requireDatabase: (_req, _res, next) => next(),
}));
const { authRouter } = await import('../src/routes/auth.js');
const app = express().use(express.json()).use('/api/v1/auth', authRouter).use(errorHandler);

const password = 'Synthetic-Strong-123!';
const donor = {
  email: 'donor@example.test',
  password,
  role: 'donor',
  donorProfile: { bloodGroup: 'O+', city: 'Karachi' },
};

afterEach(() => jest.restoreAllMocks());

test('duplicate registration returns 409 and saves only one user and profile', async () => {
  const users = new Map();
  const session = {};
  jest.spyOn(User.db, 'transaction').mockImplementation((work) => work(session));
  jest.spyOn(User, 'exists').mockImplementation(async ({ email }) => users.has(email));
  const saveUser = jest.spyOn(User.prototype, 'save').mockImplementation(async function (options) {
    expect(options.session).toBe(session);
    users.set(this.email, this);
  });
  const saveDonor = jest
    .spyOn(Donor.prototype, 'save')
    .mockImplementation(async function (options) {
      expect(options.session).toBe(session);
      expect(this.location.coordinates).toEqual([67, 24.86]);
      expect(this.availability).toBe(false);
      expect(this.locationVisible).toBe(false);
    });
  const created = await request(app)
    .post('/api/v1/auth/register')
    .send({
      ...donor,
      donorProfile: {
        ...donor.donorProfile,
        location: { type: 'Point', coordinates: [67.0011, 24.8607] },
      },
    })
    .expect(201);
  expect(created.body.data).toEqual({
    user: { id: expect.any(String), email: donor.email, role: 'donor', accountStatus: 'active' },
  });
  await request(app)
    .post('/api/v1/auth/register')
    .send({ ...donor, email: ' DONOR@example.test ' })
    .expect(409);
  expect(saveUser).toHaveBeenCalledTimes(1);
  expect(saveDonor).toHaveBeenCalledTimes(1);
  expect(users.size).toBe(1);
  expect(await bcrypt.compare(password, users.get(donor.email).passwordHash)).toBe(true);
});

test.each([
  ['admin role', { ...donor, role: 'admin' }],
  ['weak password', { ...donor, password: 'weak' }],
  ['invalid blood group', { ...donor, donorProfile: { ...donor.donorProfile, bloodGroup: 'X+' } }],
])('rejects registration with %s before writing', async (_label, payload) => {
  const lookup = jest.spyOn(User, 'exists');
  const response = await request(app).post('/api/v1/auth/register').send(payload).expect(422);
  expect(response.body.error.code).toBe('VALIDATION_ERROR');
  expect(lookup).not.toHaveBeenCalled();
});

test('maps a duplicate email from a concurrent insert to 409', async () => {
  jest.spyOn(User, 'exists').mockResolvedValue(null);
  jest
    .spyOn(User.db, 'transaction')
    .mockRejectedValue(Object.assign(new Error(), { code: 11000, keyPattern: { email: 1 } }));
  await request(app)
    .post('/api/v1/auth/register')
    .send(donor)
    .expect(409, {
      success: false,
      error: { code: 'CONFLICT', message: 'An account with that email already exists' },
    });
});

test('registers pending hospital staff and issues a token with pending status at login', async () => {
  const session = {};
  let staff;
  jest.spyOn(User, 'exists').mockResolvedValue(null);
  jest.spyOn(User.db, 'transaction').mockImplementation((work) => work(session));
  jest.spyOn(User.prototype, 'save').mockImplementation(async function () {
    staff = this;
  });
  jest.spyOn(Hospital.prototype, 'save').mockImplementation(async function (options) {
    expect(options.session).toBe(session);
    expect(this.approvalStatus).toBe('pending');
    expect(this.staffUserIds[0].equals(staff._id)).toBe(true);
  });
  const registration = await request(app)
    .post('/api/v1/auth/register')
    .send({
      email: 'staff@example.test',
      password,
      role: 'hospital',
      hospitalProfile: {
        name: 'Demo Hospital',
        city: 'Karachi',
        location: { type: 'Point', coordinates: [67, 24] },
      },
    })
    .expect(201);
  expect(registration.body.data.user.accountStatus).toBe('pending');
  expect(registration.body.data).not.toHaveProperty('accessToken');
  jest.spyOn(User, 'findOne').mockReturnValue({ select: async () => staff });
  jest
    .spyOn(Hospital, 'findOne')
    .mockReturnValue({ select: async () => ({ approvalStatus: 'pending' }) });
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: staff.email, password })
    .expect(200);
  expect(response.body.data.approvalStatus).toBe('pending');
  expect(response.body.data.accessToken).toEqual(expect.any(String));
  expect(JSON.stringify(response.body)).not.toMatch(/password/i);
  expect(
    jwt.verify(response.body.data.accessToken, config.JWT_SECRET, { algorithms: ['HS256'] }),
  ).toMatchObject({ sub: String(staff._id), accountStatus: 'pending', role: 'hospital' });
});

test('unknown and wrong passwords produce the same error, while suspended accounts receive 403', async () => {
  const user = new User({
    ...donor,
    accountStatus: 'suspended',
    passwordHash: await bcrypt.hash(password, 4),
  });
  jest.spyOn(User, 'findOne').mockImplementation(({ email }) => ({
    select: async () => (email === user.email ? user : null),
  }));
  const endpoint = '/api/v1/auth/login';
  const unknown = await request(app)
    .post(endpoint)
    .send({ email: 'unknown@example.test', password })
    .expect(401);
  const wrong = await request(app)
    .post(endpoint)
    .send({ email: user.email, password: 'wrong' })
    .expect(401);
  expect(unknown.body).toEqual(wrong.body);
  expect(wrong.body.error.message).toBe('Invalid credentials');
  await request(app).post(endpoint).send({ email: user.email, password }).expect(403);
});
