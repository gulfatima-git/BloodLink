import { beforeEach, expect, jest, test } from '@jest/globals';
import request from 'supertest';
import { BloodRequest, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';

jest.unstable_mockModule('../src/config/db.js', () => ({
  connectDatabase: async () => ({ readyState: 1 }),
}));
const { default: app } = await import('../src/app.js');

const path = '/api/v1/admin/analytics';
const id = '660000000000000000000001';
const aggregate = jest.spyOn(BloodRequest, 'aggregate');
const findById = jest.spyOn(User, 'findById');
const from = '2026-11-01T00:00:00.000Z';
const to = '2026-12-01T00:00:00.000Z';

function bearer(role) {
  findById.mockReturnValue({
    select: () => ({ lean: async () => ({ _id: id, role, accountStatus: 'active' }) }),
  });
  return 'Bearer ' + signToken({ id, role, accountStatus: 'active' });
}

beforeEach(() => {
  jest.clearAllMocks();
  aggregate.mockImplementation(async (pipeline) =>
    pipeline.at(-1).$facet ? [{ fulfillmentByBloodGroup: [], engagement: [] }] : [],
  );
});

test('analytics requires authentication', async () => {
  await request(app).get(path).expect(401);
  expect(aggregate).not.toHaveBeenCalled();
});

test.each(['donor', 'hospital'])('analytics rejects a %s with 403', async (role) => {
  await request(app).get(path).set('Authorization', bearer(role)).expect(403);
  expect(aggregate).not.toHaveBeenCalled();
});

test('an empty database gives an empty analytics report with zero totals', async () => {
  await request(app)
    .get(path)
    .query({ from, to, city: ' Karachi ' })
    .set('Authorization', bearer('admin'))
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      success: true,
      data: {
        from,
        to,
        city: 'Karachi',
        summary: {
          totals: {
            requests: 0,
            published: 0,
            fulfilled: 0,
            requestsWithAcceptedResponse: 0,
            responses: 0,
            requestsWithTimedResponse: 0,
          },
          fulfillmentRate: null,
          responseRate: null,
          avgResponsesPerRequest: null,
          avgFirstResponseMinutes: null,
        },
        fulfillmentByBloodGroup: [],
        byBloodGroup: [],
        byCity: [],
        byUrgency: [],
        byStatus: [],
        monthlyTrend: [],
      },
    });
  expect(aggregate).toHaveBeenCalledTimes(6);
  for (const [pipeline] of aggregate.mock.calls) {
    expect(pipeline[0].$match).toEqual({
      hidden: { $ne: true },
      city: 'Karachi',
      createdAt: { $gte: new Date(from), $lt: new Date(to) },
    });
  }
});

test.each([
  { from: 'yesterday' },
  { from: '2026-02-30T00:00:00.000Z', to },
  { from: to, to: from },
  { from: '2024-01-01T00:00:00.000Z', to },
  { city: '' },
  { city: ['Karachi', 'Lahore'] },
  { limit: 10 },
])('analytics rejects an invalid query %j', async (query) => {
  await request(app).get(path).query(query).set('Authorization', bearer('admin')).expect(422);
  expect(aggregate).not.toHaveBeenCalled();
});
