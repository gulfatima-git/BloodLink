import { AuditLog, BloodRequest, Donor, DonorResponse, Hospital } from '../models/index.js';
import { canTransition } from '../utils/statusTransitions.js';
import { createNotifications, NOTIFY } from './notificationService.js';

export const ACTIVE_STATUSES = Object.freeze(['open', 'matched']);
export const TERMINAL_STATUSES = Object.freeze(['fulfilled', 'cancelled', 'expired']);

/**
 * Read-time expiry (FR-16). An open or matched request past expiresAt behaves as
 * expired even when no sweep has stored the transition yet.
 */
export function effectiveStatus(request, now = new Date()) {
  if (
    ACTIVE_STATUSES.includes(request.status) &&
    !(new Date(request.expiresAt).getTime() > now.getTime())
  ) {
    return 'expired';
  }
  return request.status;
}

export function isEffectivelyActive(request, now = new Date()) {
  return !request.hidden && ACTIVE_STATUSES.includes(effectiveStatus(request, now));
}

/** Mongo filter for requests that accept responses and can be matched right now. */
export function activeFilter(now = new Date()) {
  return { status: { $in: [...ACTIVE_STATUSES] }, expiresAt: { $gt: now } };
}

/** Mongo filter for one effective status, applying read-time expiry. */
export function effectiveStatusFilter(status, now = new Date()) {
  if (ACTIVE_STATUSES.includes(status)) return { status, expiresAt: { $gt: now } };
  if (status === 'expired') {
    return {
      $or: [
        { status: 'expired' },
        { status: { $in: [...ACTIVE_STATUSES] }, expiresAt: { $lte: now } },
      ],
    };
  }
  return { status };
}

/** Build a history entry, refusing transitions outside the shared state model. */
export function historyEntry(from, to, { actorId = null, note, at = new Date() } = {}) {
  if (from !== null && !canTransition(from, to)) {
    throw new Error(`Invalid request transition ${from} -> ${to}`);
  }
  return { from, to, changedBy: actorId, changedAt: at, ...(note ? { note } : {}) };
}

export function auditStatusChange(
  { actorId = null, requestId, from, to, note, at = new Date(), action },
  { session } = {},
) {
  return AuditLog.create(
    [
      {
        actorId,
        action: action ?? `request.${to}`,
        entityType: 'bloodRequest',
        entityId: requestId,
        ...(from ? { before: { status: from } } : {}),
        after: { status: to },
        ...(note ? { note } : {}),
        timestamp: at,
      },
    ],
    { session },
  );
}

export async function hospitalStaffUserIds(hospitalId, { session } = {}) {
  const hospital = await Hospital.findById(hospitalId)
    .select('staffUserIds')
    .session(session ?? null)
    .lean();
  return hospital?.staffUserIds ?? [];
}

/** Linked user IDs of donors whose current response to the request is accepted. */
export async function acceptedDonorUserIds(requestId, { session, excludeDonorIds = [] } = {}) {
  const excluded = new Set(excludeDonorIds.map(String));
  const responses = await DonorResponse.find({ requestId, status: 'accepted' })
    .select('donorId')
    .session(session ?? null)
    .lean();
  const donorIds = responses
    .map(({ donorId }) => donorId)
    .filter((id) => !excluded.has(String(id)));
  if (!donorIds.length) return [];
  const donors = await Donor.find({ _id: { $in: donorIds } })
    .select('userId')
    .session(session ?? null)
    .lean();
  return donors.map(({ userId }) => userId);
}

/**
 * Store the expired transition for one overdue request with history, audit and
 * notifications in one transaction. Returns false when it was no longer due.
 */
export async function expireRequest(requestId, { now = new Date() } = {}) {
  return BloodRequest.db.transaction(async (session) => {
    const request = await BloodRequest.findOne({
      _id: requestId,
      status: { $in: [...ACTIVE_STATUSES] },
      expiresAt: { $lte: now },
    })
      .select('status hospitalId bloodGroup')
      .session(session)
      .lean();
    if (!request) return false;
    const entry = historyEntry(request.status, 'expired', {
      at: now,
      note: 'Deadline passed before fulfillment',
    });
    const updated = await BloodRequest.updateOne(
      { _id: requestId, status: request.status },
      { $set: { status: 'expired' }, $push: { statusHistory: entry } },
      { session, runValidators: true },
    );
    if (updated.modifiedCount !== 1) return false;
    await auditStatusChange(
      { requestId, from: request.status, to: 'expired', at: now, note: entry.note },
      { session },
    );
    await createNotifications(
      {
        type: NOTIFY.requestExpired,
        requestId,
        recipientUserIds: await hospitalStaffUserIds(request.hospitalId, { session }),
        message: `Your ${request.bloodGroup} request expired before it was fulfilled.`,
      },
      { session },
    );
    await createNotifications(
      {
        type: NOTIFY.requestExpired,
        requestId,
        recipientUserIds: await acceptedDonorUserIds(requestId, { session }),
        message: `A ${request.bloodGroup} request you accepted has expired. No further action is needed.`,
      },
      { session },
    );
    return true;
  });
}

/** Expire up to `limit` overdue requests, oldest deadline first. */
export async function expireOverdueRequests({ now = new Date(), limit = 100 } = {}) {
  const due = await BloodRequest.find({
    status: { $in: [...ACTIVE_STATUSES] },
    expiresAt: { $lte: now },
  })
    .select('_id')
    .sort({ expiresAt: 1, _id: 1 })
    .limit(limit)
    .lean();
  let expired = 0;
  for (const { _id } of due) {
    if (await expireRequest(_id, { now })) expired += 1;
  }
  return { checked: due.length, expired };
}

// Vercel functions are short-lived, so the sweep piggybacks on reads instead of a timer.
const SWEEP_INTERVAL_MS = 60_000;
let lastSweepAt = 0;
let sweepInFlight = null;

/**
 * Run a bounded sweep at most once per interval per instance. Reads never fail
 * because of it: correctness comes from read-time expiry, the sweep only
 * persists the transition and its notifications.
 */
export async function maybeExpireOverdueRequests() {
  if (process.env.REQUEST_EXPIRY_SWEEP === 'off') return;
  if (sweepInFlight) return sweepInFlight;
  if (Date.now() - lastSweepAt < SWEEP_INTERVAL_MS) return;
  lastSweepAt = Date.now();
  sweepInFlight = expireOverdueRequests({ limit: 10 })
    .catch((error) => console.error('Request expiry sweep failed:', error.message))
    .finally(() => {
      sweepInFlight = null;
    });
  return sweepInFlight;
}

export function resetExpirySweepThrottle() {
  lastSweepAt = 0;
}
