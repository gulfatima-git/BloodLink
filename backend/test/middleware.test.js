import { expect, jest, test } from '@jest/globals';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { asyncHandler } from '../src/middleware/async-handler.js';
import { errorHandler } from '../src/middleware/errors.js';
import {
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  unprocessable,
} from '../src/utils/app-error.js';

test('validates and transforms the demo request', async () => {
  await request(app)
    .post('/api/v1/demo/echo')
    .send({ name: '  Synthetic donor  ' })
    .expect(200, { success: true, data: { name: 'Synthetic donor' } });
});

test('returns Zod field errors in the standard envelope', async () => {
  const { body } = await request(app).post('/api/v1/demo/echo').send({ name: 123 }).expect(422);
  expect(body).toEqual({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: [{ path: 'name', message: expect.any(String) }],
    },
  });
});

test('returns a standard 400 for malformed JSON', async () => {
  await request(app)
    .post('/api/v1/demo/echo')
    .type('json')
    .send('{"name":')
    .expect(400, { success: false, error: { code: 'BAD_REQUEST', message: 'Invalid JSON body' } });
});

test('rejects JSON over the configured body limit', async () => {
  await request(app)
    .post('/api/v1/demo/echo')
    .send({ name: 'x'.repeat(103_000) })
    .expect(400, {
      success: false,
      error: { code: 'BAD_REQUEST', message: 'Request body too large' },
    });
});

test('sets CORS headers only for an allowed origin without allowing credentials', async () => {
  const allowed = await request(app)
    .options('/api/v1/demo/echo')
    .set('Origin', 'http://localhost:5173')
    .set('Access-Control-Request-Method', 'POST')
    .expect(200);
  expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  expect(allowed.headers['access-control-allow-credentials']).toBeUndefined();

  const blocked = await request(app).get('/api/v1/health').set('Origin', 'https://example.test');
  expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
});

test('rate limits the auth namespace and returns a standard 429', async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await request(app).post('/api/v1/auth/login').expect(404);
  }

  await request(app)
    .post('/api/v1/auth/login')
    .expect('Retry-After', /\d+/)
    .expect(429, {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many auth requests' },
    });
});

const validationError = new mongoose.Error.ValidationError();
validationError.addError(
  'bloodGroup',
  new mongoose.Error.ValidatorError({ path: 'bloodGroup', message: 'Invalid private input' }),
);

test.each(
  [
    [
      badRequest('Invalid request', [{ path: 'x' }]),
      400,
      'BAD_REQUEST',
      'Invalid request',
      [{ path: 'x' }],
    ],
    [unauthorized(), 401, 'UNAUTHORIZED', 'Authentication required'],
    [forbidden(), 403, 'FORBIDDEN', 'Access forbidden'],
    [notFound(), 404, 'NOT_FOUND', 'Resource not found'],
    [conflict(), 409, 'CONFLICT', 'Resource already exists'],
    [unprocessable(), 422, 'VALIDATION_ERROR', 'Validation failed'],
    [
      validationError,
      422,
      'VALIDATION_ERROR',
      'Database validation failed',
      [{ path: 'bloodGroup', message: 'Invalid value' }],
    ],
    [
      Object.assign(new Error('Duplicate private value'), { code: 11000 }),
      409,
      'CONFLICT',
      'Resource already exists',
    ],
    [
      Object.assign(new Error('Database rejected a document with private values'), { code: 121 }),
      422,
      'VALIDATION_ERROR',
      'Database validation failed',
    ],
    [
      new mongoose.Error.CastError('ObjectId', 'private-value', '_id'),
      400,
      'BAD_REQUEST',
      'Invalid identifier',
    ],
    [
      new jwt.JsonWebTokenError('Private token data'),
      401,
      'UNAUTHORIZED',
      'Invalid or expired token',
    ],
    [
      new jwt.TokenExpiredError('Expired', new Date(0)),
      401,
      'UNAUTHORIZED',
      'Invalid or expired token',
    ],
    [
      new jwt.NotBeforeError('Inactive', new Date(0)),
      401,
      'UNAUTHORIZED',
      'Invalid or expired token',
    ],
  ].map(([error, status, code, message, details]) => ({ error, status, code, message, details })),
)('maps $error to HTTP $status ($code)', async ({ error, status, code, message, details }) => {
  await request(errorApp(error))
    .get('/')
    .expect(status, {
      success: false,
      error: { code, message, ...(details === undefined ? {} : { details }) },
    });
});

test('production hides unexpected error messages and stack traces', async () => {
  const previousMode = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const testApp = errorApp(new Error('private database URI'));
    expect(testApp.get('env')).toBe('production');
    await request(testApp)
      .get('/')
      .expect(500, {
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
      });

    await jest.isolateModulesAsync(async () => {
      const { default: productionApp } = await import('../src/app.js');
      await request(productionApp)
        .post('/api/v1/demo/echo')
        .send({ name: 'Synthetic' })
        .expect(404);
    });
  } finally {
    process.env.NODE_ENV = previousMode;
  }
});

function errorApp(error) {
  const testApp = express();
  testApp.get(
    '/',
    asyncHandler(async () => {
      throw error;
    }),
  );
  testApp.use(errorHandler);
  return testApp;
}
