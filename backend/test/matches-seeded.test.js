import { expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import mongoose from 'mongoose';
import { buildDonorProximityPipeline } from '../src/services/matchingService.js';

const uri = process.env.BLOODLINK_MATCH_TEST_URI;
const integration = uri ? test : test.skip;
const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../scripts/data/${name}.json`, import.meta.url), 'utf8'));
const objectId = (value) => new mongoose.Types.ObjectId(value);

integration(
  'T-04: seeded radius filtering, stable distance and ID order, and disjoint pages',
  async () => {
    const dbName = 'bloodlink_t04_' + randomUUID().replaceAll('-', '');
    const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    const { radiusEdge, noCoordinatesDonorId } = fixture('fixtures');
    const request = fixture('bloodRequests').find(({ _id }) => _id === radiusEdge.requestId);
    const db = client.db(dbName);
    const donors = db.collection('donors');
    try {
      await db.collection('users').insertMany(
        fixture('users').map(({ _id, role, accountStatus }) => ({
          _id: objectId(_id),
          role,
          accountStatus,
        })),
      );
      await donors.insertMany(
        fixture('donors').map(({ _id, userId, ...data }) => ({
          ...data,
          _id: objectId(_id),
          userId: objectId(userId),
        })),
      );
      await donors.createIndex({ location: '2dsphere' });
      const noPointId = objectId(noCoordinatesDonorId);
      const noPoint = await donors.findOne({ _id: noPointId });
      expect(noPoint.location).toBeUndefined();
      await donors.updateOne(
        { _id: noPointId },
        {
          $set: { availability: true, locationVisible: true, bloodGroup: request.bloodGroup },
        },
      );
      await db
        .collection('users')
        .updateOne({ _id: noPoint.userId }, { $set: { accountStatus: 'active' } });
      const pipeline = (radiusKm, page, limit) =>
        buildDonorProximityPipeline({
          location: request.location,
          bloodGroup: request.bloodGroup,
          radiusKm,
          page,
          limit,
        });
      const run = async (radiusKm, page, limit) => {
        const [result] = await donors.aggregate(pipeline(radiusKm, page, limit)).toArray();
        return result.matches;
      };
      const ids = (rows) => rows.map(({ _id }) => String(_id));
      const first = await run(10, 1, 5);
      const second = await run(10, 2, 5);
      expect(first).toHaveLength(5);
      expect(second).toHaveLength(5);
      expect(ids(await run(10, 1, 5))).toEqual(ids(first));
      expect(ids(await run(10, 2, 5))).toEqual(ids(second));
      expect(ids(second).every((id) => !ids(first).includes(id))).toBe(true);
      const combined = [...first, ...second];
      expect(combined).toEqual(await run(10, 1, 10));
      expect(combined).toEqual(
        [...combined].sort(
          (a, b) =>
            a.distanceMeters - b.distanceMeters || String(a._id).localeCompare(String(b._id)),
        ),
      );
      const atTen = await run(10, 1, 100);
      expect(atTen.every(({ distanceMeters }) => distanceMeters <= 10000)).toBe(true);
      expect(ids(atTen)).toContain(radiusEdge.donorId);
      expect(ids(atTen)).not.toContain(noCoordinatesDonorId);
      expect(ids(await run(9.99999, 1, 100))).not.toContain(radiusEdge.donorId);
      const farther = await run(20, 1, 100);
      expect(
        farther.some(
          ({ distanceMeters, _id }) => distanceMeters > 10000 && !ids(atTen).includes(String(_id)),
        ),
      ).toBe(true);
    } finally {
      try {
        await db.dropDatabase();
      } finally {
        await client.close();
      }
    }
  },
  30000,
);
