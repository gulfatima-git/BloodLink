import { beforeEach, expect, jest, test } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { config } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errors.js';
import { BloodRequest, Donor, Hospital, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';
import { buildDonorProximityPipeline } from '../src/services/matchingService.js';

jest.unstable_mockModule('../src/config/db.js', () => ({
  connectDatabase: async () => ({ readyState: 1 }),
}));
const { matchesRouter } = await import('../src/routes/matches.js');
const app = express().use('/api/v1/requests', matchesRouter).use(errorHandler);
const id = '660000000000000000000001';
const hospitalId = '660000000000000000000002';
const requestId = '660000000000000000000003';
const path = '/api/v1/requests/' + requestId + '/matches';
const point = { type: 'Point', coordinates: [67, 24.86] };
const query = (value) => ({ select: () => ({ lean: async () => value }) });
const lookup = jest.spyOn(BloodRequest, 'findById');
const owns = jest.spyOn(Hospital, 'findOne');
const aggregate = jest.spyOn(Donor, 'aggregate');
const user = jest.spyOn(User, 'findById');

function asRole(role) {
  user.mockReturnValue(query({ _id: id, role, accountStatus: 'active' }));
  return 'Bearer ' + signToken({ id, role, accountStatus: 'active' });
}

beforeEach(() => {
  jest.clearAllMocks();
  lookup.mockReturnValue(
    query({
      hospitalId,
      location: point,
      status: 'open',
      expiresAt: new Date(Date.now() + 60_000),
      bloodGroup: 'O+',
    }),
  );
  owns.mockReturnValue(query({ approvalStatus: 'approved' }));
  aggregate
    .mockReset()
    .mockImplementation(async (pipeline) =>
      pipeline.at(-1).$facet ? [{ matches: [], count: [] }] : [],
    );
});

test('the seeded radius-edge request produces a first-stage 10,000-meter indexed proximity search', () => {
  const fixture = (name) =>
    JSON.parse(readFileSync(new URL(`../scripts/data/${name}.json`, import.meta.url), 'utf8'));
  const { radiusEdge } = fixture('fixtures');
  const seededRequest = fixture('bloodRequests').find(({ _id }) => _id === radiusEdge.requestId);
  const seededDonor = fixture('donors').find(({ _id }) => _id === radiusEdge.donorId);
  expect(seededDonor).toMatchObject({
    bloodGroup: seededRequest.bloodGroup,
    availability: true,
    locationVisible: true,
  });
  const pipeline = buildDonorProximityPipeline({
    location: seededRequest.location,
    bloodGroup: seededRequest.bloodGroup,
    radiusKm: radiusEdge.radiusKm,
    page: 1,
    limit: 20,
  });
  expect(pipeline[0].$geoNear).toMatchObject({
    near: seededRequest.location,
    distanceField: 'distanceMeters',
    maxDistance: 10000,
    key: 'location',
    spherical: true,
  });
  expect(pipeline[3].$project).toEqual({
    _id: 1,
    bloodGroup: 1,
    city: 1,
    availability: 1,
    distanceMeters: 1,
  });
});

test('a non-owner hospital gets 403 before any donor query', async () => {
  owns.mockReturnValue(query(null));
  await request(app)
    .get(path)
    .set('Authorization', asRole('hospital'))
    .expect(403, {
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Only the owning approved hospital can view these matches',
      },
    });
  expect(owns).toHaveBeenCalledWith({
    _id: hospitalId,
    staffUserIds: id,
  });
  expect(aggregate).not.toHaveBeenCalled();
});

test.each([
  ['open', new Date(0), 'expired'],
  ['expired', new Date(0), 'expired'],
  ['cancelled', new Date(0), 'cancelled'],
  ['fulfilled', new Date(0), 'fulfilled'],
  ['draft', new Date(0), 'draft'],
])(
  '%s request returns 409 with a reason and runs no donor query',
  async (status, expiresAt, reason) => {
    lookup.mockReturnValue(query({ hospitalId, location: point, status, expiresAt }));
    await request(app)
      .get(path)
      .set('Authorization', asRole('hospital'))
      .expect(409, {
        success: false,
        error: { code: 'CONFLICT', message: 'Blood request is not active for matching', reason },
      });
    expect(aggregate).not.toHaveBeenCalled();
  },
);

test.each([undefined, { type: 'Point', coordinates: [181, 24.86] }])(
  'a request with missing or invalid coordinates returns 422 (%j)',
  async (location) => {
    lookup.mockReturnValue(
      query({
        hospitalId,
        location,
        status: 'open',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );
    await request(app)
      .get(path)
      .set('Authorization', asRole('hospital'))
      .expect(422, {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Blood request needs a valid location for matching',
        },
      });
    expect(aggregate).not.toHaveBeenCalled();
  },
);

test('a malformed request ID returns 400 without a request lookup', async () => {
  await request(app)
    .get('/api/v1/requests/not-an-id/matches')
    .set('Authorization', asRole('hospital'))
    .expect(400, {
      success: false,
      error: { code: 'BAD_REQUEST', message: 'Invalid identifier' },
    });
  expect(lookup).not.toHaveBeenCalled();
});

test('a missing request returns 404 before any donor query', async () => {
  lookup.mockReturnValue(query(null));
  await request(app)
    .get(path)
    .set('Authorization', asRole('hospital'))
    .expect(404, {
      success: false,
      error: { code: 'NOT_FOUND', message: 'Blood request not found' },
    });
  expect(aggregate).not.toHaveBeenCalled();
});

test('a hospital that owns the request but is pending approval gets 403', async () => {
  owns.mockReturnValue(query({ approvalStatus: 'pending' }));
  await request(app)
    .get(path)
    .set('Authorization', asRole('hospital'))
    .expect(403, {
      success: false,
      error: { code: 'FORBIDDEN', message: 'Hospital approval required' },
    });
  expect(aggregate).not.toHaveBeenCalled();
});

const preliminaryMeta = {
  disclaimer:
    'Potential matches only. Blood bank staff must verify compatibility, screening and eligibility.',
  matchType: 'preliminary',
  compatibilityPolicy: 'exact_blood_group_only',
};

test('admin can read matches with safe fields and deterministic paginated distance ordering', async () => {
  aggregate.mockResolvedValue([
    {
      count: [{ total: 11 }],
      distanceBands: [{ _id: 0, count: 7 }, { _id: 1, count: 4 }],
      matches: [
        {
          _id: id,
          bloodGroup: 'O+',
          city: 'Karachi',
          availability: true,
          distanceMeters: 1800,
          phone: 'private',
          location: point,
        },
      ],
    },
  ]);
  await request(app)
    .get(path)
    .query({ radiusKm: 10, limit: 5, page: 2 })
    .set('Authorization', asRole('admin'))
    .expect(200, {
      success: true,
      data: [
        { donorId: id, bloodGroup: 'O+', city: 'Karachi', availability: true, distanceKmApprox: 2 },
      ],
      meta: {
        page: 2, limit: 5, total: 11, totalPages: 3, radiusKm: 10,
        distanceBands: [{ fromKm: 0, toKm: 5, count: 7 }, { fromKm: 5, toKm: 10, count: 4 }],
        ...preliminaryMeta,
      },
    })
    .expect(({ text }) => {
      expect(text).not.toMatch(
        /eligible|compatible|approved[\s_-]*donor|safe[\s_-]*to[\s_-]*donate/i,
      );
    });
  expect(owns).not.toHaveBeenCalled();
  const [pipeline] = aggregate.mock.calls[0];
  expect(pipeline[0].$geoNear).toMatchObject({
    near: point,
    maxDistance: 10000,
    key: 'location',
    query: {
      bloodGroup: 'O+',
      availability: true,
      locationVisible: true,
      'location.type': 'Point',
    },
  });
  expect(pipeline[1].$lookup.pipeline[0]).toEqual({
    $match: { role: 'donor', accountStatus: 'active' },
  });
  expect(pipeline.at(-1).$facet.matches).toEqual([
    { $sort: { distanceMeters: 1, _id: 1 } },
    { $skip: 5 },
    { $limit: 5 },
  ]);
});

test('match response recursively excludes private donor keys for both permitted roles', async () => {
  const forbidden = new Set([
    'phone',
    'phonenumber',
    'email',
    'name',
    'fullname',
    'firstname',
    'lastname',
    'coordinates',
    'location',
    'exactcoordinates',
    'approximatelocation',
    'longitude',
    'latitude',
    'consentupdatedat',
    'consenttimestamp',
    'userid',
    'passwordhash',
    'distancemeters',
  ]);
  function findLeaks(value) {
    if (!value || typeof value !== 'object') return [];
    return Object.entries(value).flatMap(([key, child]) => [
      ...(forbidden.has(key.replace(/[^a-z0-9]/gi, '').toLowerCase()) ? [key] : []),
      ...findLeaks(child),
    ]);
  }
  aggregate.mockResolvedValue([
    {
      count: [{ total: 1 }],
      matches: [
        {
          _id: id,
          bloodGroup: 'O+',
          city: 'Karachi',
          availability: true,
          distanceMeters: 3400,
          phone: '000-0000000',
          email: 'private@example.test',
          fullName: 'Synthetic Private Name',
          locationVisible: true,
          location: point,
          consentUpdatedAt: new Date(),
          profile: [{ phone_number: 'hidden', exactCoordinates: point.coordinates }],
        },
      ],
    },
  ]);

  for (const role of ['hospital', 'admin']) {
    const { text } = await request(app).get(path).set('Authorization', asRole(role)).expect(200);
    const body = JSON.parse(text);
    expect(findLeaks(body)).toEqual([]);
    expect(body.data).toEqual([
      {
        donorId: id,
        bloodGroup: 'O+',
        city: 'Karachi',
        availability: true,
        distanceKmApprox: 3,
      },
    ]);
  }
});

test('approved owner gets an empty page with configured defaults', async () => {
  await request(app)
    .get(path)
    .set('Authorization', asRole('hospital'))
    .expect(200, {
      success: true,
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        radiusKm: config.DEFAULT_SEARCH_RADIUS_KM,
        ...preliminaryMeta,
        reason: 'no_matching_donors',
        message: 'No matching donors in this search radius.',
      },
    });
});

test('returns 200 with no_available_donors when only unavailable donors meet the remaining filters', async () => {
  aggregate
    .mockResolvedValueOnce([{ matches: [], count: [] }])
    .mockResolvedValueOnce([{ _id: id }]);
  await request(app)
    .get(path)
    .set('Authorization', asRole('hospital'))
    .expect(200, {
      success: true,
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        radiusKm: config.DEFAULT_SEARCH_RADIUS_KM,
        ...preliminaryMeta,
        reason: 'no_available_donors',
        message: 'Nearby matching donors are currently unavailable.',
      },
    });
  const [probe] = aggregate.mock.calls[1];
  expect(probe[0].$geoNear.query).toMatchObject({
    availability: false,
    locationVisible: true,
    'location.type': 'Point',
  });
  expect(probe.at(-1)).toEqual({ $limit: 1 });
});

test('an out-of-range page of existing matches does not report unavailable donors', async () => {
  aggregate.mockResolvedValueOnce([{ matches: [], count: [{ total: 1 }] }]);
  const { body } = await request(app)
    .get(path)
    .query({ page: 2 })
    .set('Authorization', asRole('hospital'))
    .expect(200);
  expect(body.data).toEqual([]);
  expect(body.meta).toMatchObject({ total: 1, reason: 'page_out_of_range' });
  expect(aggregate).toHaveBeenCalledTimes(1);
});

test('T-08: both availability and location consent must be on for matching', async () => {
  const fixture = {
    _id: id,
    bloodGroup: 'O+',
    city: 'Karachi',
    availability: true,
    locationVisible: true,
    'location.type': 'Point',
    distanceMeters: 700,
  };
  aggregate.mockImplementation(async (pipeline) => {
    const [{ $geoNear }] = pipeline;
    const matches = Object.entries($geoNear.query).every(([key, value]) => fixture[key] === value)
      ? [fixture]
      : [];
    return pipeline.at(-1).$facet ? [{ matches, count: [{ total: matches.length }] }] : matches;
  });
  const get = () => request(app).get(path).set('Authorization', asRole('hospital')).expect(200);
  expect((await get()).body.data).toHaveLength(1);
  fixture.availability = false;
  expect((await get()).body.data).toEqual([]);
  fixture.availability = true;
  fixture.locationVisible = false;
  expect((await get()).body.data).toEqual([]);
  fixture.locationVisible = true;
  delete fixture['location.type'];
  const { body } = await get();
  expect(body.data).toEqual([]);
  expect(body.meta.reason).toBe('no_matching_donors');
});

test('role and query guards reject invalid requests before accessing matches', async () => {
  await request(app).get(path).set('Authorization', asRole('donor')).expect(403);
  await request(app)
    .get(path)
    .query({ radiusKm: config.MAX_SEARCH_RADIUS_KM + 1 })
    .set('Authorization', asRole('hospital'))
    .expect(422);
  expect(lookup).not.toHaveBeenCalled();
  expect(aggregate).not.toHaveBeenCalled();
});

test.each(['0', '-1', 'NaN', 'Infinity', ''])(
  'rejects invalid radius %j before searching',
  async (radiusKm) => {
    await request(app)
      .get(path)
      .query({ radiusKm })
      .set('Authorization', asRole('hospital'))
      .expect(422);
    expect(lookup).not.toHaveBeenCalled();
    expect(aggregate).not.toHaveBeenCalled();
  },
);
