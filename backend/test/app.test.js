import { expect, test } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';

test('returns the API health status and an ISO timestamp', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .expect('Content-Type', /json/)
    .expect('Cache-Control', 'no-store')
    .expect(200);
  const { time } = response.body;

  expect(response.body).toEqual({ success: true, status: 'ok', time });
  expect(new Date(time).toISOString()).toBe(time);
});

test('returns a JSON 404 for an unknown route', async () => {
  await request(app)
    .get('/api/v1/missing')
    .expect('Content-Type', /json/)
    .expect(404, { success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
});
