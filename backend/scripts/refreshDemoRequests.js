import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { config } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { AuditLog, BloodRequest, Donation, DonorResponse, Hospital } from '../src/models/index.js';

const DAY = 86_400_000;
const note = 'Synthetic demo refresh. Deadline reset to 20–40 days after refresh.';
const idOf = (value) => String(value);

try {
  if (config.DB_NAME !== 'bloodlink_dev' || config.NODE_ENV === 'production') {
    throw new Error('This script is for bloodlink_dev synthetic data only');
  }

  const [fixtures, seededRequests] = await Promise.all(
    ['fixtures', 'bloodRequests'].map(async (file) =>
      JSON.parse(await readFile(new URL(`./data/${file}.json`, import.meta.url), 'utf8')),
    ),
  );
  const reserved = new Set([
    fixtures.expiresSoonRequestId,
    fixtures.zeroMatchesRequestId,
    fixtures.radiusEdge.requestId,
  ]);
  const seededIds = seededRequests.map(({ _id }) => _id).filter((id) => !reserved.has(id));
  const now = new Date();
  const connection = await connectDatabase({ autoIndex: false });
  const summary = await connection.transaction(async (session) => {
    const alreadyRefreshed = await AuditLog.exists({ action: 'request.demo_refreshed' }).session(
      session,
    );
    if (alreadyRefreshed) return null;

    const eligible = await BloodRequest.find({
      _id: { $in: seededIds },
      hidden: false,
      expiresAt: { $lte: now },
      status: { $in: ['open', 'matched', 'expired'] },
    })
      .sort({ _id: 1 })
      .session(session)
      .lean();
    if (!eligible.length) return { eligible: 0, refreshed: 0 };

    const ids = eligible.map(({ _id }) => _id);
    const approved = await Hospital.find({
      _id: { $in: eligible.map(({ hospitalId }) => hospitalId) },
      approvalStatus: 'approved',
    })
      .select('_id')
      .session(session)
      .lean();
    const approvedIds = new Set(approved.map(({ _id }) => idOf(_id)));
    const donated = new Set(
      (await Donation.distinct('requestId', { requestId: { $in: ids } }).session(session)).map(
        idOf,
      ),
    );
    const accepted = new Set(
      (
        await DonorResponse.distinct('requestId', {
          requestId: { $in: ids },
          status: 'accepted',
        }).session(session)
      ).map(idOf),
    );
    const candidates = eligible.filter(
      (row) => approvedIds.has(idOf(row.hospitalId)) && !donated.has(idOf(row._id)),
    );
    const selected = candidates
      .filter(({ statusHistory }) => !statusHistory.some((event) => event.note === note))
      .slice(0, Math.floor(candidates.length * 0.8));
    if (!selected.length) return { eligible: candidates.length, refreshed: 0 };

    const changes = selected.map((request, index) => ({
      request,
      status: accepted.has(idOf(request._id)) ? 'matched' : 'open',
      expiresAt: new Date(now.getTime() + (20 + (index % 21)) * DAY),
    }));
    await BloodRequest.bulkWrite(
      changes.map(({ request, status, expiresAt }) => ({
        updateOne: {
          filter: { _id: request._id },
          update: {
            $set: { status, expiresAt },
            $push: {
              statusHistory: {
                from: request.status,
                to: status,
                changedBy: null,
                changedAt: now,
                note,
              },
            },
          },
        },
      })),
      { session },
    );
    await AuditLog.insertMany(
      changes.map(({ request, status, expiresAt }) => ({
        actorId: null,
        entityType: 'bloodRequest',
        entityId: request._id,
        action: 'request.demo_refreshed',
        before: { status: request.status, expiresAt: request.expiresAt },
        after: { status, expiresAt },
        timestamp: now,
      })),
      { session },
    );

    return { eligible: candidates.length, refreshed: changes.length };
  });
  if (summary)
    console.log(
      `Refreshed ${summary.refreshed} of ${summary.eligible} eligible seed requests in bloodlink_dev.`,
    );
  else console.log('This demo refresh already ran in bloodlink_dev.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
