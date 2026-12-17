import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { config } from '../../src/config/env.js';
import { projectModels } from '../projectModels.js';

const defaults = {
  donors: 20000,
  bloodRequests: 5000,
  donorResponses: 20000,
  notifications: 20000,
};
const flags = Object.fromEntries(Object.keys(defaults).map((key) => [key, { type: 'string' }]));

export function scaleOptions() {
  const { values } = parseArgs({ options: flags });
  const sizes = Object.fromEntries(
    Object.entries(defaults).map(([key, size]) => [key, Number(values[key] ?? size)]),
  );
  if (
    Object.values(sizes).some((n) => !Number.isSafeInteger(n) || n < 1 || n > 100000) ||
    sizes.donors < 8 ||
    sizes.donorResponses > sizes.donors * sizes.bloodRequests
  ) {
    throw new Error(
      'Use counts from 1 to 100000, at least 8 donors, and enough unique response pairs',
    );
  }
  return sizes;
}

export async function connectBench() {
  const name = process.env.BENCH_DB_NAME ?? 'bloodlink_bench';
  if (
    !/^[a-zA-Z0-9_-]{1,63}$/.test(name) ||
    [config.DB_NAME, 'bloodlink_dev', 'admin', 'local', 'config'].some(
      (reserved) => reserved.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new Error('BENCH_DB_NAME must identify a separate benchmark database');
  }
  await mongoose.connect(config.MONGODB_URI, { dbName: name, autoIndex: false, autoCreate: false });
  const db = mongoose.connection.db;
  if (db.databaseName !== name) throw new Error('Unexpected benchmark database');
  const marker = db.collection('_bloodlinkPerformance');
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  if (!(await marker.findOne({ _id: 'benchmark-v1' }))) {
    if (collections.length)
      throw new Error('Refusing an existing database without the benchmark marker');
    await marker.insertOne({ _id: 'benchmark-v1', database: name });
  }
  return db;
}

const read = async (name) =>
  JSON.parse(await readFile(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const fixtureId = (kind, i) => kind + i.toString(16).padStart(23, '0');
const repeat = (count, build) => Array.from({ length: count }, (_, i) => build(i));

function scaledRows(source, size) {
  let state = 42;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const donors = repeat(size.donors, (i) => {
    const row = source.donors[i % source.donors.length];
    const [lng, lat] = row.location?.coordinates ?? [];
    const { phone, ...fields } = row;
    void phone;
    return {
      ...fields,
      _id: fixtureId('a', i),
      userId: fixtureId('b', i),
      bloodGroup: i < 8 ? ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'][i] : row.bloodGroup,
      ...(row.location && {
        location: {
          type: 'Point',
          coordinates: [
            Math.min(180, Math.max(-180, lng + (random() - 0.5) * 0.004)),
            Math.min(90, Math.max(-90, lat + (random() - 0.5) * 0.004)),
          ],
        },
      }),
    };
  });
  const usersById = new Map(source.users.map((row) => [row._id, row]));
  const users = source.users
    .filter(({ role }) => role !== 'donor')
    .concat(
      donors.map((donor, i) => ({
        ...usersById.get(source.donors[i % source.donors.length].userId),
        _id: donor.userId,
        email: 'bench-' + i + '@example.test',
      })),
    );
  const bloodRequests = repeat(size.bloodRequests, (i) => ({
    ...source.bloodRequests[i % source.bloodRequests.length],
    _id: fixtureId('c', i),
  }));
  const donorResponses = repeat(size.donorResponses, (i) => {
    const slot = i % donors.length;
    const request = (slot + Math.floor(i / donors.length)) % bloodRequests.length;
    return {
      ...source.donorResponses[i % source.donorResponses.length],
      _id: fixtureId('d', i),
      donorId: donors[slot]._id,
      requestId: bloodRequests[request]._id,
    };
  });
  const notifications = repeat(size.notifications, (i) => ({
    ...source.notifications[i % source.notifications.length],
    _id: fixtureId('e', i),
    recipientUserId: donors[Math.floor(i / 25) % donors.length].userId,
    relatedRequestId: bloodRequests[i % bloodRequests.length]._id,
  }));
  return {
    ...source,
    users,
    donors,
    bloodRequests,
    donorResponses,
    notifications,
    donations: [],
    auditLogs: [],
  };
}

export async function loadDataset(db, sizes) {
  if (
    db !== mongoose.connection.db ||
    !(await db
      .collection('_bloodlinkPerformance')
      .findOne({ _id: 'benchmark-v1', database: db.databaseName }))
  ) {
    throw new Error('Database is not the connected benchmark database');
  }
  const source = Object.fromEntries(
    await Promise.all(
      projectModels.map(async (Model) => {
        const name = Model.collection.name;
        return [name, await read(name)];
      }),
    ),
  );
  const data = sizes ? scaledRows(source, sizes) : source;
  console.warn('Replacing benchmark fixture documents in ' + db.databaseName);
  for (const Model of projectModels) {
    const name = Model.collection.name;
    await db.collection(name).deleteMany({});
    const rows = data[name];
    for (let offset = 0; offset < rows.length; offset += 1000) {
      const documents = rows.slice(offset, offset + 1000).map((row) => {
        const fields = { ...row };
        delete fields.demoPassword;
        // Benchmark users cannot log in. Only their IDs and account status are queried.
        return Model.hydrate(fields).toObject({ transform: false });
      });
      await db.collection(name).insertMany(documents);
    }
  }
  const { createIndexes } = await import('../createIndexes.js');
  await createIndexes();
  return Object.fromEntries(Object.entries(data).map(([name, rows]) => [name, rows.length]));
}

if (import.meta.main) {
  try {
    const sizes = scaleOptions();
    const db = await connectBench();
    console.log(await loadDataset(db, sizes));
  } finally {
    await mongoose.disconnect();
  }
}
