/**
 * Member 3 integration tests: request lifecycle, donor responses, fulfillment
 * route, notifications, expiry and donor history. They need a replica set
 * because the workflows use multi-document transactions:
 *   BLOODLINK_REQUESTS_TEST_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm test
 */
import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';

const uri = process.env.BLOODLINK_REQUESTS_TEST_URI;
const integration = uri ? describe : describe.skip;

integration('request coordination on a real replica set', () => {
  let request, app, models, mongoose, signToken, lifecycle;
  const ids = {};
  const tokens = {};
  const point = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });
  const hoursFromNow = (hours) => new Date(Date.now() + hours * 3_600_000);
  const auth = (who) => ({ Authorization: `Bearer ${tokens[who]}` });

  beforeAll(async () => {
    process.env.MONGODB_URI = uri;
    process.env.DB_NAME = 'bloodlink_m3_' + randomUUID().replaceAll('-', '').slice(0, 20);
    process.env.REQUEST_EXPIRY_SWEEP = 'off';
    ({ default: request } = await import('supertest'));
    ({ default: app } = await import('../src/app.js'));
    ({ default: mongoose } = await import('mongoose'));
    models = await import('../src/models/index.js');
    ({ signToken } = await import('../src/services/authService.js'));
    lifecycle = await import('../src/services/requestLifecycle.js');
    const { connectDatabase } = await import('../src/config/db.js');
    await connectDatabase();
    await Promise.all(Object.values(models).map((model) => model.init()));
  });

  afterAll(async () => {
    if (mongoose?.connection.readyState === 1) await mongoose.connection.dropDatabase();
    const { disconnectDatabase } = await import('../src/config/db.js');
    await disconnectDatabase();
  });

  async function user(key, role, accountStatus = 'active') {
    const doc = await models.User.create({
      email: `${key}@example.test`,
      passwordHash: 'x'.repeat(60),
      role,
      accountStatus,
    });
    ids[key] = doc._id;
    tokens[key] = signToken(doc);
    return doc;
  }

  async function donor(key, bloodGroup, extra = {}) {
    const account = await user(key, 'donor');
    const profile = await models.Donor.create({
      userId: account._id,
      bloodGroup,
      city: 'Karachi',
      availability: true,
      locationVisible: true,
      location: point(67.0, 24.86),
      phone: '+92 300 0000000',
      ...extra,
    });
    ids[`${key}Donor`] = profile._id;
  }

  beforeEach(async () => {
    await Promise.all(Object.values(models).map((model) => model.deleteMany({})));
    lifecycle.resetExpirySweepThrottle();
    await user('admin', 'admin');
    await user('staffA', 'hospital');
    await user('staffB', 'hospital');
    await user('staffPending', 'hospital', 'pending');
    const [hospitalA, hospitalB] = await models.Hospital.create([
      {
        name: 'Synthetic A',
        city: 'Karachi',
        location: point(67, 24.95),
        staffUserIds: [ids.staffA],
        approvalStatus: 'approved',
      },
      {
        name: 'Synthetic B',
        city: 'Lahore',
        location: point(74.3, 31.5),
        staffUserIds: [ids.staffB],
        approvalStatus: 'approved',
      },
    ]);
    await models.Hospital.create({
      name: 'Synthetic Pending',
      city: 'Karachi',
      location: point(67, 24.9),
      staffUserIds: [ids.staffPending],
      approvalStatus: 'pending',
    });
    ids.hospitalA = hospitalA._id;
    ids.hospitalB = hospitalB._id;
    await donor('donor1', 'O+');
    await donor('donor2', 'O+');
    await donor('donorA', 'A+');
  });

  const validBody = (overrides = {}) => ({
    bloodGroup: 'O+',
    units: 2,
    urgency: 'urgent',
    city: 'Karachi',
    location: point(67, 24.95),
    expiresAt: hoursFromNow(6).toISOString(),
    ...overrides,
  });

  async function createOpen(overrides = {}) {
    const res = await request(app)
      .post('/api/v1/requests')
      .set(auth('staffA'))
      .send(validBody(overrides));
    expect(res.status).toBe(201);
    return res.body.data.id;
  }

  /** Insert directly, bypassing the create-time future-expiry validator. */
  async function insertRequest(fields) {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      hospitalId: ids.hospitalA,
      createdBy: ids.staffA,
      bloodGroup: 'O+',
      units: 2,
      urgency: 'routine',
      city: 'Karachi',
      location: point(67, 24.95),
      status: 'open',
      expiresAt: hoursFromNow(6),
      statusHistory: [],
      hidden: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...fields,
    };
    await models.BloodRequest.collection.insertOne(doc);
    return String(doc._id);
  }

  const respond = (who, id, status) =>
    request(app).post(`/api/v1/requests/${id}/responses`).set(auth(who)).send({ status });

  test('pending hospital saves and edits a private draft, then publishes after approval', async () => {
    const path = '/api/v1/requests';
    const staff = auth('staffPending');
    await request(app).post(path + '/drafts').set(auth('donor1')).send(validBody()).expect(403);
    const draft = await request(app).post(path + '/drafts').set(staff)
      .send(validBody({ location: point(67, 24.9) })).expect(201);
    expect(draft.body.data.status).toBe('draft');
    const draftPath = path + '/' + draft.body.data.id;
    await request(app).get(draftPath).set(auth('donor1')).expect(404);
    await request(app).patch(draftPath).set(auth('staffA')).send({ units: 3 }).expect(404);
    await request(app).post(draftPath + '/publish').set(staff).expect(403);
    await request(app).get(draftPath).set(staff).expect(200);
    const mine = await request(app).get(path).query({ scope: 'mine' }).set(staff).expect(200);
    expect(mine.body.data.map(({ id }) => id)).toEqual([draft.body.data.id]);
    await request(app).patch(draftPath).set(staff).send({ units: 3 }).expect(200);
    expect(await models.Notification.countDocuments({ type: 'requestPublished' })).toBe(0);

    const hospital = await models.Hospital.findOne({ staffUserIds: ids.staffPending });
    await request(app).patch('/api/v1/admin/hospitals/' + hospital.id + '/approve')
      .set(auth('admin')).send({}).expect(200);
    await request(app).post(draftPath + '/publish').set(auth('staffA')).expect(404);
    const publishing = await Promise.all([
      request(app).post(draftPath + '/publish').set(staff),
      request(app).post(draftPath + '/publish').set(staff),
    ]);
    expect(publishing.map(({ status }) => status).sort()).toEqual([200, 409]);
    const published = publishing.find(({ status }) => status === 200);
    expect(published.body.data).toMatchObject({ units: 3, status: 'open' });
    expect(published.body.data.statusHistory.map(({ status }) => status)).toEqual(['draft', 'open']);
    expect(await models.Notification.countDocuments({ type: 'requestPublished' })).toBe(2);
    await request(app).get(draftPath).set(auth('donor1')).expect(200);
  });

  test('admin distribution covers all eligible matches without returning donor coordinates', async () => {
    const id = await createOpen();
    await donor('nearby', 'O+', { location: point(67, 24.95) });
    await donor('private', 'O+', { locationVisible: false });
    const path = '/api/v1/requests/' + id + '/matches';
    const report = await request(app).get(path).query({ radiusKm: 15, limit: 1 })
      .set(auth('admin')).expect(200);
    expect(report.body.data).toHaveLength(1);
    expect(report.body.data[0]).not.toHaveProperty('approximateLocation');
    expect(report.body.meta.distanceBands).toEqual([
      { fromKm: 0, toKm: 5, count: 1 },
      { fromKm: 10, toKm: 15, count: 2 },
    ]);
    const hospital = await request(app).get(path).set(auth('staffA')).expect(200);
    expect(hospital.body.meta).not.toHaveProperty('distanceBands');
  });

  describe('creation (FR-04, FR-05, T-02, T-03)', () => {
    test('approved hospital creates an open request with history and audit', async () => {
      const res = await request(app).post('/api/v1/requests').set(auth('staffA')).send(validBody());
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        status: 'open',
        hospitalName: 'Synthetic A',
        units: 2,
      });
      expect(res.body.data.statusHistory).toEqual([
        expect.objectContaining({ from: null, status: 'open', actorRole: 'hospital' }),
      ]);
      expect(await models.AuditLog.countDocuments({ action: 'request.created' })).toBe(1);
    });

    test('donor and pending hospital are rejected without writing', async () => {
      const donorRes = await request(app)
        .post('/api/v1/requests')
        .set(auth('donor1'))
        .send(validBody());
      const pendingRes = await request(app)
        .post('/api/v1/requests')
        .set(auth('staffPending'))
        .send(validBody());
      expect(donorRes.status).toBe(403);
      expect(pendingRes.status).toBe(403);
      expect(await models.BloodRequest.countDocuments({})).toBe(0);
    });

    test.each([
      ['invalid group', { bloodGroup: 'C+' }],
      ['zero units', { units: 0 }],
      ['fractional units', { units: 1.5 }],
      ['past expiry', { expiresAt: new Date(Date.now() - 60_000).toISOString() }],
      ['expiry without Z', { expiresAt: '2030-01-01T10:00:00' }],
      ['client-set status', { status: 'fulfilled' }],
    ])('rejects %s with 422 and no record', async (_name, overrides) => {
      const res = await request(app)
        .post('/api/v1/requests')
        .set(auth('staffA'))
        .send(validBody(overrides));
      expect(res.status).toBe(422);
      expect(await models.BloodRequest.countDocuments({})).toBe(0);
    });
  });

  describe('browse and read access (FR-10, FR-17)', () => {
    test('donor open scope lists active requests of their own group only', async () => {
      const own = await createOpen();
      await createOpen({ bloodGroup: 'A+' });
      await insertRequest({ expiresAt: new Date(Date.now() - 1000) });
      await insertRequest({ hidden: true });
      await insertRequest({ status: 'draft' });
      const res = await request(app).get('/api/v1/requests').set(auth('donor1'));
      expect(res.status).toBe(200);
      expect(res.body.data.map(({ id }) => id)).toEqual([own]);
      expect(res.body.data[0].myResponse).toBeNull();
      expect(res.body.data[0]).not.toHaveProperty('statusHistory');
    });

    test('scope rules: mine is hospital-only and all is admin-only', async () => {
      await createOpen();
      const mineDonor = await request(app).get('/api/v1/requests?scope=mine').set(auth('donor1'));
      const allHospital = await request(app).get('/api/v1/requests?scope=all').set(auth('staffA'));
      const mineB = await request(app).get('/api/v1/requests?scope=mine').set(auth('staffB'));
      const all = await request(app).get('/api/v1/requests?scope=all').set(auth('admin'));
      expect(mineDonor.status).toBe(403);
      expect(allHospital.status).toBe(403);
      expect(mineB.body.meta.total).toBe(0);
      expect(all.body.data[0]).toMatchObject({ hidden: false, responseCount: 0 });
    });

    test('effective status filter treats overdue open requests as expired', async () => {
      const overdue = await insertRequest({ expiresAt: new Date(Date.now() - 1000) });
      const live = await createOpen();
      const q = (status) =>
        request(app).get(`/api/v1/requests?scope=mine&status=${status}`).set(auth('staffA'));
      const expired = await q('expired');
      const open = await q('open');
      expect(expired.body.data.map(({ id }) => id)).toEqual([overdue]);
      expect(expired.body.data[0]).toMatchObject({ status: 'expired', storedStatus: 'open' });
      expect(open.body.data.map(({ id }) => id)).toEqual([live]);
    });

    test('pagination is predictable and invalid or repeated queries return 422', async () => {
      for (let i = 0; i < 5; i += 1) await createOpen();
      const pages = await Promise.all(
        [1, 2, 3].map((page) =>
          request(app)
            .get(`/api/v1/requests?scope=mine&limit=2&page=${page}&sort=createdAt`)
            .set(auth('staffA')),
        ),
      );
      const seen = pages.flatMap((res) => res.body.data.map(({ id }) => id));
      expect(new Set(seen).size).toBe(5);
      expect(pages[0].body.meta).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });
      for (const bad of [
        'limit=101',
        'scope=everything',
        'status=pending',
        'urgency=low&urgency=urgent',
        'extra=1',
      ]) {
        const res = await request(app).get(`/api/v1/requests?${bad}`).set(auth('staffA'));
        expect(res.status).toBe(422);
      }
    });

    test('detail visibility returns 404 outside role scope', async () => {
      const id = await createOpen();
      const hidden = await insertRequest({ hidden: true });
      expect((await request(app).get(`/api/v1/requests/${id}`).set(auth('donor1'))).status).toBe(
        200,
      );
      expect((await request(app).get(`/api/v1/requests/${id}`).set(auth('donorA'))).status).toBe(
        404,
      );
      expect((await request(app).get(`/api/v1/requests/${id}`).set(auth('staffB'))).status).toBe(
        404,
      );
      expect(
        (await request(app).get(`/api/v1/requests/${hidden}`).set(auth('donor1'))).status,
      ).toBe(404);
      expect((await request(app).get(`/api/v1/requests/${hidden}`).set(auth('admin'))).status).toBe(
        200,
      );
      expect((await request(app).get('/api/v1/requests/not-an-id').set(auth('admin'))).status).toBe(
        400,
      );
    });
  });

  describe('donor responses (FR-08, T-05)', () => {
    test('concurrent duplicate accepts create one response and one matched transition', async () => {
      const id = await createOpen();
      const results = await Promise.all(
        Array.from({ length: 6 }, () => respond('donor1', id, 'accepted')),
      );
      const codes = results.map(({ status }) => status).sort();
      expect(codes).toEqual([200, 200, 200, 200, 200, 201]);
      expect(await models.DonorResponse.countDocuments({ requestId: id })).toBe(1);
      const stored = await models.BloodRequest.findById(id).lean();
      expect(stored.status).toBe('matched');
      expect(stored.statusHistory.filter(({ to }) => to === 'matched')).toHaveLength(1);
      expect(
        await models.Notification.countDocuments({
          recipientUserId: ids.staffA,
          type: 'requestMatched',
        }),
      ).toBe(1);
    });

    test('two donors accepting at once still record a single matched transition', async () => {
      const id = await createOpen();
      await Promise.all([respond('donor1', id, 'accepted'), respond('donor2', id, 'accepted')]);
      const stored = await models.BloodRequest.findById(id).lean();
      expect(stored.statusHistory.filter(({ to }) => to === 'matched')).toHaveLength(1);
      expect(await models.DonorResponse.countDocuments({ requestId: id, status: 'accepted' })).toBe(
        2,
      );
    });

    test('decline, accept and withdraw update the same record', async () => {
      const id = await createOpen();
      expect((await respond('donor1', id, 'withdrawn')).status).toBe(409);
      expect((await respond('donor1', id, 'declined')).status).toBe(201);
      expect((await respond('donor1', id, 'accepted')).status).toBe(200);
      const withdrawn = await respond('donor1', id, 'withdrawn');
      expect(withdrawn.status).toBe(200);
      expect(withdrawn.body.data).toEqual({
        id: expect.any(String),
        requestId: id,
        donorId: String(ids.donor1Donor),
        status: 'withdrawn',
        respondedAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(await models.DonorResponse.countDocuments({})).toBe(1);
    });

    test('closed, expired, mismatched and invalid responses are rejected', async () => {
      const id = await createOpen();
      const overdue = await insertRequest({ expiresAt: new Date(Date.now() - 1000) });
      const cancelled = await insertRequest({ status: 'cancelled' });
      expect((await respond('donor1', overdue, 'accepted')).status).toBe(409);
      expect((await respond('donor1', cancelled, 'accepted')).status).toBe(409);
      expect((await respond('donorA', id, 'accepted')).status).toBe(409);
      expect((await respond('donor1', id, 'confirmed')).status).toBe(422);
      expect((await respond('staffA', id, 'accepted')).status).toBe(403);
      expect(await models.DonorResponse.countDocuments({})).toBe(0);
    });

    test('review is limited to the owner or an admin and exposes no contact or location data', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      await respond('donor2', id, 'declined');
      const res = await request(app)
        .get(`/api/v1/requests/${id}/responses?status=accepted`)
        .set(auth('staffA'));
      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(1);
      const text = JSON.stringify(res.body);
      for (const secret of ['phone', 'email', 'coordinates', 'userId', '+92']) {
        expect(text).not.toContain(secret);
      }
      expect(
        (await request(app).get(`/api/v1/requests/${id}/responses`).set(auth('staffB'))).status,
      ).toBe(404);
      expect(
        (await request(app).get(`/api/v1/requests/${id}/responses`).set(auth('donor1'))).status,
      ).toBe(403);
      expect(
        (await request(app).get(`/api/v1/requests/${id}/responses`).set(auth('admin'))).status,
      ).toBe(200);
    });
  });

  describe('lifecycle updates (FR-06)', () => {
    test('field edits apply to open requests only and are audited', async () => {
      const id = await createOpen();
      const edit = await request(app)
        .patch(`/api/v1/requests/${id}`)
        .set(auth('staffA'))
        .send({ urgency: 'critical' });
      expect(edit.status).toBe(200);
      expect(edit.body.data.urgency).toBe('critical');
      expect(await models.AuditLog.countDocuments({ action: 'request.updated' })).toBe(1);
      await respond('donor1', id, 'accepted');
      const late = await request(app)
        .patch(`/api/v1/requests/${id}`)
        .set(auth('staffA'))
        .send({ units: 3 });
      expect(late.status).toBe(409);
      const empty = await request(app).patch(`/api/v1/requests/${id}`).set(auth('staffA')).send({});
      expect(empty.status).toBe(422);
      const mixed = await request(app)
        .patch(`/api/v1/requests/${id}`)
        .set(auth('staffA'))
        .send({ status: 'cancelled', units: 3 });
      expect(mixed.status).toBe(422);
    });

    test('cancel records history, audit and notifies accepted donors once', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      await respond('donor2', id, 'declined');
      const res = await request(app)
        .patch(`/api/v1/requests/${id}`)
        .set(auth('staffA'))
        .send({ status: 'cancelled', note: 'Ward no longer needs it' });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('cancelled');
      expect(res.body.data.statusHistory.at(-1)).toMatchObject({
        from: 'matched',
        status: 'cancelled',
        note: 'Ward no longer needs it',
      });
      expect(await models.Notification.countDocuments({ type: 'requestCancelled' })).toBe(1);
      expect(
        await models.Notification.countDocuments({
          recipientUserId: ids.donor1,
          type: 'requestCancelled',
        }),
      ).toBe(1);
      const again = await request(app)
        .patch(`/api/v1/requests/${id}`)
        .set(auth('staffA'))
        .send({ status: 'cancelled' });
      expect(again.status).toBe(409);
      expect(
        (
          await request(app)
            .patch(`/api/v1/requests/${id}`)
            .set(auth('staffB'))
            .send({ status: 'cancelled' })
        ).status,
      ).toBe(404);
    });

    test('admin can cancel for moderation; overdue requests cannot be cancelled', async () => {
      const id = await createOpen();
      const overdue = await insertRequest({ expiresAt: new Date(Date.now() - 1000) });
      expect(
        (
          await request(app)
            .patch(`/api/v1/requests/${id}`)
            .set(auth('admin'))
            .send({ status: 'cancelled' })
        ).status,
      ).toBe(200);
      expect(
        (
          await request(app)
            .patch(`/api/v1/requests/${overdue}`)
            .set(auth('staffA'))
            .send({ status: 'cancelled' })
        ).status,
      ).toBe(409);
    });
  });

  describe('fulfillment route (FR-09)', () => {
    test('owner fulfills, unconfirmed accepted donors are told, replay is idempotent', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      await respond('donor2', id, 'accepted');
      const body = {
        confirmations: [{ donorId: String(ids.donor1Donor), units: 2 }],
        note: 'Verified (synthetic)',
      };
      const res = await request(app)
        .post(`/api/v1/requests/${id}/fulfill`)
        .set(auth('staffA'))
        .send(body);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        request: { id, status: 'fulfilled', units: 2 },
        alreadyFulfilled: false,
      });
      expect(res.body.data.donations).toHaveLength(1);
      const notes = await models.Notification.find({ type: 'requestFulfilled' }).lean();
      expect(notes.map(({ recipientUserId }) => String(recipientUserId)).sort()).toEqual(
        [String(ids.donor1), String(ids.donor2)].sort(),
      );
      const replay = await request(app)
        .post(`/api/v1/requests/${id}/fulfill`)
        .set(auth('staffA'))
        .send(body);
      expect(replay.body.data.alreadyFulfilled).toBe(true);
      expect(await models.Notification.countDocuments({ type: 'requestFulfilled' })).toBe(2);
      expect(await models.Donation.countDocuments({})).toBe(1);
    });

    test('rejects non-owners, donors, non-accepted donors and invalid bodies', async () => {
      const id = await createOpen();
      await respond('donor2', id, 'declined');
      const body = { confirmations: [{ donorId: String(ids.donor2Donor), units: 1 }] };
      expect(
        (await request(app).post(`/api/v1/requests/${id}/fulfill`).set(auth('staffB')).send(body))
          .status,
      ).toBe(404);
      expect(
        (await request(app).post(`/api/v1/requests/${id}/fulfill`).set(auth('donor1')).send(body))
          .status,
      ).toBe(403);
      expect(
        (await request(app).post(`/api/v1/requests/${id}/fulfill`).set(auth('staffA')).send(body))
          .status,
      ).toBe(409);
      expect(
        (
          await request(app)
            .post(`/api/v1/requests/${id}/fulfill`)
            .set(auth('staffA'))
            .send({ confirmations: [] })
        ).status,
      ).toBe(422);
      expect(await models.Donation.countDocuments({})).toBe(0);
    });
  });

  describe('expiry (FR-16, T-07)', () => {
    test('overdue requests are excluded from active reads and matching before any sweep', async () => {
      const overdue = await insertRequest({ expiresAt: new Date(Date.now() - 1000) });
      const list = await request(app).get('/api/v1/requests').set(auth('donor1'));
      expect(list.body.data).toEqual([]);
      const matches = await request(app)
        .get(`/api/v1/requests/${overdue}/matches`)
        .set(auth('staffA'));
      expect(matches.status).toBe(409);
      expect(matches.body.error.reason).toBe('expired');
      expect((await models.BloodRequest.findById(overdue).lean()).status).toBe('open');
    });

    test('sweep stores expiry once with system history, audit and notifications', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      await models.BloodRequest.updateOne(
        { _id: id },
        { $set: { expiresAt: new Date(Date.now() - 1000) } },
      );
      const first = await lifecycle.expireOverdueRequests();
      const second = await lifecycle.expireOverdueRequests();
      expect(first).toEqual({ checked: 1, expired: 1 });
      expect(second).toEqual({ checked: 0, expired: 0 });
      const stored = await models.BloodRequest.findById(id).lean();
      expect(stored.status).toBe('expired');
      expect(stored.statusHistory.at(-1)).toMatchObject({
        from: 'matched',
        to: 'expired',
        changedBy: null,
      });
      expect(
        await models.AuditLog.countDocuments({ action: 'request.expired', actorId: null }),
      ).toBe(1);
      const recipients = (await models.Notification.find({ type: 'requestExpired' }).lean()).map(
        ({ recipientUserId }) => String(recipientUserId),
      );
      expect(recipients.sort()).toEqual([String(ids.staffA), String(ids.donor1)].sort());
      const fulfill = await request(app)
        .post(`/api/v1/requests/${id}/fulfill`)
        .set(auth('staffA'))
        .send({ confirmations: [{ donorId: String(ids.donor1Donor), units: 1 }] });
      expect(fulfill.status).toBe(409);
      const detail = await request(app).get(`/api/v1/requests/${id}`).set(auth('staffA'));
      expect(detail.body.data.statusHistory.at(-1)).toMatchObject({
        status: 'expired',
        actorRole: 'system',
      });
    });

    test('admin sweep endpoint is admin-only', async () => {
      await insertRequest({ expiresAt: new Date(Date.now() - 1000) });
      expect(
        (await request(app).post('/api/v1/admin/requests/expire-overdue').set(auth('staffA')))
          .status,
      ).toBe(403);
      const res = await request(app)
        .post('/api/v1/admin/requests/expire-overdue')
        .set(auth('admin'));
      expect(res.body.data).toEqual({ checked: 1, expired: 1 });
    });
  });

  describe('notifications (FR-11, T-11)', () => {
    test('list is recipient-scoped with unread filter, count and bounded paging', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      const staff = await request(app).get('/api/v1/notifications?unread=true').set(auth('staffA'));
      expect(staff.status).toBe(200);
      expect(staff.body.data).toEqual([
        {
          id: expect.any(String),
          type: 'requestMatched',
          requestId: id,
          message: expect.stringContaining('potential donor accepted'),
          createdAt: expect.any(String),
          readAt: null,
        },
      ]);
      expect(staff.body.meta.unreadCount).toBe(1);
      const other = await request(app).get('/api/v1/notifications').set(auth('staffB'));
      expect(other.body.data).toEqual([]);
      for (const bad of ['unread=yes', 'limit=101', 'page=0', 'unread=true&unread=false']) {
        expect(
          (await request(app).get(`/api/v1/notifications?${bad}`).set(auth('staffA'))).status,
        ).toBe(422);
      }
      expect((await request(app).get('/api/v1/notifications')).status).toBe(401);
    });

    test('mark read is idempotent and recipient-only', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      const [note] = (await request(app).get('/api/v1/notifications').set(auth('staffA'))).body
        .data;
      const first = await request(app)
        .patch(`/api/v1/notifications/${note.id}/read`)
        .set(auth('staffA'));
      const second = await request(app)
        .patch(`/api/v1/notifications/${note.id}/read`)
        .set(auth('staffA'));
      expect(first.status).toBe(200);
      expect(first.body.data.readAt).not.toBeNull();
      expect(second.body.data.readAt).toBe(first.body.data.readAt);
      expect(
        (await request(app).patch(`/api/v1/notifications/${note.id}/read`).set(auth('staffB')))
          .status,
      ).toBe(404);
      expect(
        (await request(app).patch(`/api/v1/notifications/${note.id}/read`).set(auth('admin')))
          .status,
      ).toBe(404);
      expect(
        (await request(app).patch('/api/v1/notifications/zzz/read').set(auth('staffA'))).status,
      ).toBe(400);
      const after = await request(app).get('/api/v1/notifications?unread=true').set(auth('staffA'));
      expect(after.body.meta.unreadCount).toBe(0);
    });
  });

  describe('published and donor response notifications (FR-11)', () => {
    const recipients = async (type) =>
      (await models.Notification.find({ type }).lean())
        .map(({ recipientUserId }) => String(recipientUserId))
        .sort();

    test('publishing notifies only nearby donors of the same blood group', async () => {
      await donor('farDonor', 'O+', { location: point(74.3, 31.5) });
      await donor('busyDonor', 'O+', { availability: false });
      const id = await createOpen({ location: point(67, 24.88) });
      expect(await recipients('requestPublished')).toEqual(
        [String(ids.donor1), String(ids.donor2)].sort(),
      );
      const inbox = await request(app).get('/api/v1/notifications').set(auth('donor1'));
      expect(inbox.body.data[0]).toMatchObject({ type: 'requestPublished', requestId: id });
    });

    test('hospital hears once about each decline or withdrawal', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'declined');
      await respond('donor1', id, 'declined');
      expect(await recipients('donorResponded')).toEqual([String(ids.staffA)]);
      await respond('donor1', id, 'accepted');
      await respond('donor1', id, 'withdrawn');
      expect(await recipients('donorResponded')).toEqual([String(ids.staffA), String(ids.staffA)]);
    });
  });

  describe('donor history', () => {
    test('responses and donations are owner-scoped with request summaries', async () => {
      const id = await createOpen();
      await respond('donor1', id, 'accepted');
      await respond('donor2', id, 'accepted');
      await request(app)
        .post(`/api/v1/requests/${id}/fulfill`)
        .set(auth('staffA'))
        .send({ confirmations: [{ donorId: String(ids.donor1Donor), units: 2 }] });
      const mine = await request(app).get('/api/v1/responses/me').set(auth('donor1'));
      expect(mine.body.data).toHaveLength(1);
      expect(mine.body.data[0]).toMatchObject({
        confirmed: true,
        request: { id, hospitalName: 'Synthetic A', status: 'fulfilled' },
      });
      const confirmedOnly = await request(app)
        .get('/api/v1/responses/me?status=confirmed')
        .set(auth('donor2'));
      expect(confirmedOnly.body.data).toEqual([]);
      const donations = await request(app).get('/api/v1/donations/me').set(auth('donor1'));
      expect(donations.body.data).toEqual([
        expect.objectContaining({ requestId: id, units: 2, hospitalName: 'Synthetic A' }),
      ]);
      expect(JSON.stringify(donations.body)).not.toContain('recordedBy');
      expect(
        (await request(app).get('/api/v1/donations/me').set(auth('donor2'))).body.data,
      ).toEqual([]);
      expect((await request(app).get('/api/v1/responses/me').set(auth('staffA'))).status).toBe(403);
      const detail = await request(app).get(`/api/v1/requests/${id}`).set(auth('donor1'));
      expect(detail.status).toBe(200);
      expect(detail.body.data).toMatchObject({
        status: 'fulfilled',
        myResponse: { status: 'accepted', confirmed: true },
      });
      expect(detail.body.data).not.toHaveProperty('statusHistory');
      expect((await request(app).get(`/api/v1/requests/${id}`).set(auth('donorA'))).status).toBe(
        404,
      );
    });
  });

  test('suspended donors cannot write responses (FR-13)', async () => {
    const id = await createOpen();
    await models.User.updateOne({ _id: ids.donor1 }, { $set: { accountStatus: 'suspended' } });
    expect((await respond('donor1', id, 'accepted')).status).toBe(403);
    expect(await models.DonorResponse.countDocuments({})).toBe(0);
  });
});
