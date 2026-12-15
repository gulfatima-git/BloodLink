import { expect, jest, test } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import app from '../src/app.js';
import { errorHandler } from '../src/middleware/errors.js';
import { User } from '../src/models/index.js';
import { AppError } from '../src/utils/app-error.js';

test('rejects the specified NoSQL login body before querying users', async () => {
  const query = jest.spyOn(User, 'findOne');
  try {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $gt: '' }, password: { $gt: '' } })
      .expect(400, {
        success: false,
        error: { code: 'BAD_REQUEST', message: 'Request contains an unsafe field name' },
      });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers).not.toHaveProperty('x-powered-by');
    expect(query).not.toHaveBeenCalled();
  } finally {
    query.mockRestore();
  }
});

test.each(['email%5B%24gt%5D=x', 'profile.city=x', 'constructor%5Bprototype%5D=x'])(
  'rejects unsafe query keys: %s',
  async (query) => {
    await request(app)
      .get('/api/v1/health?' + query)
      .expect(400);
  },
);

test('accepts safe field names and keeps special characters in field values', async () => {
  await request(app)
    .post('/api/v1/demo/echo')
    .send({ name: 'Synthetic $name@example.test' })
    .expect(200, { success: true, data: { name: 'Synthetic $name@example.test' } });
  await request(app)
    .post('/api/v1/demo/echo')
    .send({ name: 'Synthetic', role: 'admin' })
    .expect(422);
});

test('does not disclose unknown field names in validation errors', async () => {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'synthetic@example.test', password: 'demo', 'private-client-field': 'private' })
    .expect(422);
  expect(response.text).not.toContain('private-client-field');
});

test('AppError cannot leak private messages, field names, or attached properties', async () => {
  const testApp = express();
  testApp.get('/', () => {
    throw new AppError(422, 'private.jwt.token', 'Mongo payload other@example.test', [
      { path: 'email', message: 'private.jwt.token', passwordHash: 'private hash' },
      { path: 'other@example.test', message: 'Mongo internal' },
    ]);
  });
  testApp.use(errorHandler);
  await request(testApp)
    .get('/')
    .expect(422, {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [
          { path: 'email', message: 'Invalid value' },
          { path: '', message: 'Invalid value' },
        ],
      },
    });
});
