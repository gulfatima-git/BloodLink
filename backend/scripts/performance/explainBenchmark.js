import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';
import mongoose from 'mongoose';
import { BloodRequest, Donor, DonorResponse, Notification } from '../../src/models/index.js';
import { buildDonorProximityPipeline } from '../../src/services/matchingService.js';
import { createIndexes } from '../createIndexes.js';
import { connectBench, loadDataset, scaleOptions } from './scaleData.js';

const geoNote =
  '$geoNear requires 2dsphere. The unindexed $geoWithin baseline measures spatial candidates with the same donor filters and radius; it omits account lookup, distance computation, ordering and pagination. Geo timings and nReturned are not equivalent endpoint measurements.';

function planStats(explain) {
  const cursor =
    explain.stages?.map((stage) => stage.$cursor ?? stage.$geoNearCursor).find(Boolean) ?? explain;
  const winning = cursor.queryPlanner.winningPlan;
  const stages = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (typeof node.stage === 'string') stages.add(node.stage);
    for (const child of Object.values(node)) visit(child);
  }
  visit(winning.queryPlan ?? winning);
  const { executionTimeMillis, totalKeysExamined, totalDocsExamined, nReturned } =
    cursor.executionStats;
  const aggregateStages = explain.stages?.map((stage) =>
    Object.keys(stage).find((name) => name.startsWith('$')),
  );
  return {
    stages: [...stages],
    executionTimeMillis,
    cursorExecutionTimeMillis: executionTimeMillis,
    totalKeysExamined,
    totalDocsExamined,
    nReturned,
    aggregateStages,
    aggregateReturned: explain.stages?.at(-1)?.nReturned,
  };
}

const ejson = mongoose.mongo.BSON.EJSON;
const json = (value) => ejson.stringify(value, null, 2);

async function queryCases(db) {
  const { radiusEdge } = JSON.parse(
    await readFile(new URL('../data/fixtures.json', import.meta.url), 'utf8'),
  );
  const request =
    (await db
      .collection('bloodRequests')
      .findOne({ _id: new mongoose.Types.ObjectId(radiusEdge.requestId) })) ??
    (await db.collection('bloodRequests').findOne({}, { sort: { _id: 1 } }));
  const notification = await db.collection('notifications').findOne({}, { sort: { _id: 1 } });
  const response = await db.collection('donorResponses').findOne({}, { sort: { _id: 1 } });
  const { bloodGroup, status, urgency, location } = request;
  const radiusKm = radiusEdge.radiusKm;
  const donorFilter = { bloodGroup, availability: true, locationVisible: true };
  const pipeline = buildDonorProximityPipeline({
    location,
    bloodGroup,
    radiusKm,
    limit: 20,
    page: 1,
  });
  return [
    {
      name: 'donor-filter',
      Model: Donor,
      key: { bloodGroup: 1, availability: 1 },
      filter: donorFilter,
    },
    {
      name: 'request-filter',
      Model: BloodRequest,
      key: { bloodGroup: 1, status: 1, urgency: 1 },
      filter: { bloodGroup, status, urgency },
    },
    {
      name: 'notification-inbox',
      Model: Notification,
      key: { recipientUserId: 1, isRead: 1, createdAt: -1 },
      filter: { recipientUserId: notification.recipientUserId, isRead: notification.isRead },
      sort: { createdAt: -1 },
      limit: 20,
    },
    {
      name: 'donor-responses',
      Model: DonorResponse,
      key: { donorId: 1, respondedAt: -1 },
      filter: { donorId: response.donorId },
      sort: { respondedAt: -1 },
    },
    {
      name: 'active-requests',
      Model: BloodRequest,
      key: { createdAt: -1, _id: 1 },
      filter: { status: { $in: ['open', 'matched'] } },
      sort: { createdAt: -1, _id: 1 },
      limit: 20,
    },
    {
      name: 'geo',
      Model: Donor,
      key: { location: '2dsphere' },
      pipeline,
      filter: {
        ...pipeline[0].$geoNear.query,
        location: { $geoWithin: { $centerSphere: [location.coordinates, radiusKm / 6378.1] } },
      },
    },
  ];
}

async function benchmark(db, test, folder) {
  const { Model, name, key, filter, sort, limit, pipeline } = test;
  const collection = db.collection(Model.collection.name);
  const sameKey = (candidate) => JSON.stringify(candidate) === JSON.stringify(key);
  const declared = Model.schema.indexes().find(([candidate]) => sameKey(candidate));
  const index = (await collection.indexes()).find((index) => sameKey(index.key));
  if (
    !declared ||
    !index ||
    index.name === '_id_' ||
    (declared[1].name && declared[1].name !== index.name)
  ) {
    throw new Error('Cannot safely identify target for ' + name);
  }

  async function run(mode) {
    const records = [];
    for (let run = 0; run <= 7; run += 1) {
      const withGeo = pipeline && mode === 'with';
      let explain;
      if (withGeo) {
        explain = await collection.aggregate(pipeline).explain('executionStats');
      } else {
        const cursor = collection.find(filter);
        if (sort) cursor.sort(sort);
        if (limit) cursor.limit(limit);
        if (mode === 'with') cursor.hint(index.name);
        if (pipeline) cursor.hint({ $natural: 1 });
        explain = await cursor.explain('executionStats');
      }
      await writeFile(
        new URL(name + '-' + mode + '-' + (run || 'warmup') + '.json', folder),
        json(explain),
      );
      if (run) records.push(planStats(explain));
    }
    const ordered = [...records].sort((a, b) => a.executionTimeMillis - b.executionTimeMillis);
    return { median: ordered[3], runs: records };
  }

  let without;
  console.warn(
    'Dropping only ' + db.databaseName + '.' + collection.collectionName + ' index ' + index.name,
  );
  try {
    await collection.dropIndex(index.name);
    without = await run('without');
  } finally {
    await Model.createIndexes();
  }
  const withIndex = await run('with');
  if (pipeline && !withIndex.runs.every(({ stages }) => stages.includes('GEO_NEAR_2DSPHERE'))) {
    throw new Error('Expected GEO_NEAR_2DSPHERE in the indexed geo plan');
  }
  return { name, targetIndex: index.name, without, with: withIndex };
}

function summary(results) {
  const lines = [
    '# FR-15 / T-10 benchmark',
    '',
    geoNote,
    '',
    'Indexed find runs hint the target; unindexed runs let MongoDB choose among remaining indexes. Geo counts and keys/docs examined refer to the cursor stage. Geo timing uses the cursor executionTimeMillis. The aggregate stage estimate is available in the raw explains.',
    '',
    '| Query | Dataset | Plan without | Plan with | Docs before / after | Keys before / after | Returned before / after | Median ms before / after | Speedup |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const { size, counts, queries } of results) {
    for (const { name, without, with: withIndex } of queries) {
      const a = without.median;
      const b = withIndex.median;
      const speedup =
        name !== 'geo' && b.cursorExecutionTimeMillis > 0
          ? (a.cursorExecutionTimeMillis / b.cursorExecutionTimeMillis).toFixed(2) + '×'
          : '—';
      const collection = {
        'donor-filter': 'donors',
        'request-filter': 'bloodRequests',
        'notification-inbox': 'notifications',
        'donor-responses': 'donorResponses',
        'active-requests': 'bloodRequests',
        geo: 'donors',
      }[name];
      lines.push(
        '| ' +
          [
            name,
            size + ' (' + counts[collection] + ')',
            a.stages.join(' → '),
            b.stages.join(' → '),
            a.totalDocsExamined + ' / ' + b.totalDocsExamined,
            a.totalKeysExamined + ' / ' + b.totalKeysExamined,
            a.nReturned + ' / ' + b.nReturned,
            a.cursorExecutionTimeMillis + ' / ' + b.cursorExecutionTimeMillis,
            speedup,
          ].join(' | ') +
          ' |',
      );
    }
  }
  return lines.join('\n') + '\n';
}

try {
  const options = scaleOptions();
  const db = await connectBench();
  const output = new URL(
    './results/' + new Date().toISOString().replaceAll(':', '-') + '/',
    import.meta.url,
  );
  await mkdir(output, { recursive: true });
  const datasets = [];
  try {
    for (const [size, sizes] of [
      ['normal', undefined],
      ['scaled', options],
    ]) {
      const counts = await loadDataset(db, sizes);
      const folder = new URL(size + '/', output);
      await mkdir(folder);
      const cases = await queryCases(db);
      const shellCases = cases.map(({ Model, ...test }) => ({
        ...test,
        collection: Model.collection.name,
      }));
      await writeFile(
        new URL('compass-input.js', folder),
        'var benchInput = EJSON.parse(' +
          JSON.stringify(json({ database: db.databaseName, cases: shellCases })) +
          ');\n',
      );
      const queries = [];
      for (const test of cases) queries.push(await benchmark(db, test, folder));
      datasets.push({ size, counts, queries });
    }
  } finally {
    await createIndexes();
  }
  await writeFile(
    new URL('results.json', output),
    json({ database: db.databaseName, geoNote, datasets }),
  );
  await writeFile(new URL('summary.md', output), summary(datasets));
  console.log('Benchmark results: ' + fileURLToPath(output));
} finally {
  await mongoose.disconnect();
}
