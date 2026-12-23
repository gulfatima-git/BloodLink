import { config } from '../config/env.js';
import {
  AuditLog,
  BloodRequest,
  Donation,
  Donor,
  DonorResponse,
  Hospital,
  User,
} from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/app-error.js';
import { pageMeta, toMongoSort } from '../validators/requests.js';
import { buildDonorProximityPipeline } from './matchingService.js';
import { createNotifications, isNotificationTypeSupported, NOTIFY } from './notificationService.js';
import {
  acceptedDonorUserIds,
  activeFilter,
  auditStatusChange,
  effectiveStatus,
  effectiveStatusFilter,
  historyEntry,
  isEffectivelyActive,
} from './requestLifecycle.js';

const NOT_FOUND = 'Blood request not found';

// ---------- DTOs ----------

async function hospitalNames(hospitalIds) {
  const unique = [...new Set(hospitalIds.map(String))];
  const hospitals = await Hospital.find({ _id: { $in: unique } })
    .select('name')
    .lean();
  return new Map(hospitals.map(({ _id, name }) => [String(_id), name]));
}

async function actorRoles(entries) {
  const ids = [
    ...new Set(
      entries
        .map(({ changedBy }) => changedBy)
        .filter(Boolean)
        .map(String),
    ),
  ];
  if (!ids.length) return new Map();
  const users = await User.find({ _id: { $in: ids } })
    .select('role')
    .lean();
  return new Map(users.map(({ _id, role }) => [String(_id), role]));
}

/** Public request summary. Location is the hospital or collection site, never a donor. */
function baseDTO(request, hospitalName, now) {
  const status = effectiveStatus(request, now);
  return {
    id: String(request._id),
    hospitalId: String(request.hospitalId),
    hospitalName: hospitalName ?? null,
    bloodGroup: request.bloodGroup,
    units: request.units,
    urgency: request.urgency,
    city: request.city,
    location: request.location,
    status,
    ...(status !== request.status ? { storedStatus: request.status } : {}),
    expiresAt: request.expiresAt,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

async function responseCounts(requestIds) {
  const rows = await DonorResponse.aggregate([
    { $match: { requestId: { $in: requestIds } } },
    {
      $group: {
        _id: '$requestId',
        responseCount: { $sum: 1 },
        acceptedCount: { $sum: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map(({ _id, ...counts }) => [String(_id), counts]));
}

async function myResponses(donorId, requestIds) {
  if (!donorId) return new Map();
  const [responses, donations] = await Promise.all([
    DonorResponse.find({ donorId, requestId: { $in: requestIds } })
      .select('requestId status updatedAt')
      .lean(),
    Donation.find({ donorId, requestId: { $in: requestIds } })
      .select('requestId')
      .lean(),
  ]);
  const confirmed = new Set(donations.map(({ requestId }) => String(requestId)));
  return new Map(
    responses.map(({ _id, requestId, status, updatedAt }) => [
      String(requestId),
      { id: String(_id), status, updatedAt, confirmed: confirmed.has(String(requestId)) },
    ]),
  );
}

/** Owner and admin view: adds moderation flag, counts, status history and donations. */
async function managerDetail(request, dto) {
  const [roles, counts, donations] = await Promise.all([
    actorRoles(request.statusHistory ?? []),
    responseCounts([request._id]),
    Donation.find({ requestId: request._id }).sort({ confirmedAt: 1, _id: 1 }).lean(),
  ]);
  return {
    ...dto,
    hidden: request.hidden,
    responseCount: counts.get(String(request._id))?.responseCount ?? 0,
    acceptedCount: counts.get(String(request._id))?.acceptedCount ?? 0,
    statusHistory: (request.statusHistory ?? []).map((entry) => ({
      from: entry.from ?? null,
      status: entry.to,
      at: entry.changedAt,
      changedBy: entry.changedBy ? String(entry.changedBy) : null,
      actorRole: entry.changedBy ? (roles.get(String(entry.changedBy)) ?? 'unknown') : 'system',
      note: entry.note ?? '',
    })),
    donations: donations.map((donation) => ({
      id: String(donation._id),
      donorId: String(donation.donorId),
      units: donation.units,
      confirmedAt: donation.confirmedAt,
      recordedBy: String(donation.recordedBy),
    })),
  };
}

export async function toManagerRequestDTO(request, now = new Date()) {
  const names = await hospitalNames([request.hospitalId]);
  return managerDetail(request, baseDTO(request, names.get(String(request.hospitalId)), now));
}

// ---------- access helpers ----------

export async function findApprovedHospitalFor(userId) {
  return Hospital.findOne({ staffUserIds: userId, approvalStatus: 'approved' })
    .select('_id')
    .lean();
}

export async function findDonorFor(userId) {
  return Donor.findOne({ userId }).select('_id bloodGroup').lean();
}

/** Owner loader for requireOwnerOrAdmin. Malformed IDs return 400. */
export async function loadRequestHospitalId(req) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw badRequest('Invalid identifier');
  const request = await BloodRequest.findById(req.params.id).select('hospitalId').lean();
  return request?.hospitalId ?? null;
}

// ---------- create ----------

export async function createRequest({ caller, hospitalId, body, status = 'open' }) {
  const now = new Date();
  const created = await BloodRequest.db.transaction(async (session) => {
    const [request] = await BloodRequest.create(
      [
        {
          ...body,
          hospitalId,
          createdBy: caller.id,
          status,
          hidden: false,
          statusHistory: [
            historyEntry(null, status, { actorId: caller.id, at: now }),
          ],
        },
      ],
      { session },
    );
    await auditStatusChange(
      {
        actorId: caller.id,
        requestId: request._id,
        from: null,
        to: status,
        at: now,
        action: 'request.created',
      },
      { session },
    );
    return request.toObject();
  });
  if (status === 'open') await sendPublishNotifications(created);
  return toManagerRequestDTO(created, now);
}

export async function publishDraft({ caller, requestId }) {
  const now = new Date();
  const request = await BloodRequest.db.transaction(async (session) => {
    const updated = await BloodRequest.findOneAndUpdate(
      { _id: requestId, status: 'draft', hidden: false, expiresAt: { $gt: now } },
      {
        $set: { status: 'open' },
        $push: { statusHistory: historyEntry('draft', 'open', { actorId: caller.id, at: now }) },
      },
      { session, returnDocument: 'after', runValidators: true },
    ).lean();
    if (!updated) throw conflict('Only visible drafts with a future deadline can be published');
    await auditStatusChange({
      actorId: caller.id, requestId, from: 'draft', to: 'open', at: now,
    }, { session });
    return updated;
  });
  await sendPublishNotifications(request);
  return toManagerRequestDTO(request, now);
}

function sendPublishNotifications(request) {
  return notifyPotentialDonors(request).catch((error) =>
    console.error('Request publish notifications failed:', error.message),
  );
}

/**
 * FR-11 "request published". Notifies nearby eligible donors from the shared
 * matching pipeline.
 */
async function notifyPotentialDonors(request) {
  if (!isNotificationTypeSupported(NOTIFY.requestPublished)) return;
  // Reuse the $geoNear, active-account lookup and eligibility stages; drop the paging stages.
  const candidates = await Donor.aggregate([
    ...buildDonorProximityPipeline({
      location: request.location,
      bloodGroup: request.bloodGroup,
      radiusKm: config.DEFAULT_SEARCH_RADIUS_KM,
      page: 1,
      limit: 100,
    }).slice(0, -2),
    { $limit: 100 },
    { $project: { userId: 1 } },
  ]);
  await createNotifications({
    type: NOTIFY.requestPublished,
    requestId: request._id,
    recipientUserIds: candidates.map(({ userId }) => userId),
    message: `A new ${request.bloodGroup} request is open in ${request.city}. Open BloodLink to respond.`,
  });
}

// ---------- list ----------

export async function listRequests({ caller, query }) {
  const now = new Date();
  const { page, limit, scope, bloodGroup, city, urgency, status, sort } = query;
  const clauses = [];
  let donor = null;
  let managerView = false;

  const pendingHospital = caller.role === 'hospital' && caller.accountStatus === 'pending';
  if (pendingHospital && scope !== 'mine') throw forbidden('Hospital approval required');

  if (scope === 'open') {
    clauses.push({ hidden: false }, activeFilter(now));
    if (caller.role === 'donor') {
      // Relevant requests for a donor follow the exact blood-group policy.
      donor = await findDonorFor(caller.id);
      if (!donor) throw notFound('Donor profile not found');
      clauses.push({ bloodGroup: donor.bloodGroup });
    }
  } else if (scope === 'mine') {
    if (caller.role !== 'hospital') throw forbidden();
    const hospital = pendingHospital
      ? await Hospital.findOne({ staffUserIds: caller.id, approvalStatus: 'pending' }).select('_id').lean()
      : await findApprovedHospitalFor(caller.id);
    if (!hospital) throw forbidden('Hospital approval required');
    clauses.push({ hospitalId: hospital._id });
    if (pendingHospital) clauses.push({ status: 'draft' });
    managerView = true;
  } else {
    if (caller.role !== 'admin') throw forbidden('Admin access required');
    managerView = true;
  }

  if (bloodGroup) clauses.push({ bloodGroup });
  if (city) clauses.push({ city });
  if (urgency) clauses.push({ urgency });
  if (status) clauses.push(effectiveStatusFilter(status, now));

  const filter = { $and: clauses.length ? clauses : [{}] };
  const [requests, total] = await Promise.all([
    BloodRequest.find(filter)
      .select('-statusHistory')
      .sort(toMongoSort(sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    BloodRequest.countDocuments(filter),
  ]);
  const ids = requests.map(({ _id }) => _id);
  const [names, counts, mine] = await Promise.all([
    hospitalNames(requests.map(({ hospitalId }) => hospitalId)),
    managerView ? responseCounts(ids) : new Map(),
    myResponses(donor?._id, ids),
  ]);
  const data = requests.map((request) => {
    const dto = baseDTO(request, names.get(String(request.hospitalId)), now);
    if (managerView) {
      const count = counts.get(String(request._id));
      return {
        ...dto,
        hidden: request.hidden,
        responseCount: count?.responseCount ?? 0,
        acceptedCount: count?.acceptedCount ?? 0,
      };
    }
    return donor ? { ...dto, myResponse: mine.get(String(request._id)) ?? null } : dto;
  });
  return { data, meta: pageMeta(page, limit, total) };
}

// ---------- read one ----------

/**
 * Admins see any request. Hospital staff see their approved hospital's
 * requests. Donors see visible published requests that are active or that they
 * already responded to; everything else is 404 so existence is not revealed.
 */
export async function getRequest({ caller, requestId }) {
  const now = new Date();
  const request = await BloodRequest.findById(requestId).lean();
  if (!request) throw notFound(NOT_FOUND);

  if (caller.role === 'admin') return toManagerRequestDTO(request, now);

  if (caller.role === 'hospital') {
    if (caller.accountStatus === 'pending' && request.status !== 'draft') throw notFound(NOT_FOUND);
    const hospital = await Hospital.exists({
      _id: request.hospitalId,
      staffUserIds: caller.id,
      approvalStatus: caller.accountStatus === 'pending' ? 'pending' : 'approved',
    });
    if (!hospital) throw notFound(NOT_FOUND);
    return toManagerRequestDTO(request, now);
  }

  const donor = await findDonorFor(caller.id);
  if (!donor || request.hidden || request.status === 'draft') throw notFound(NOT_FOUND);
  const mine = await myResponses(donor._id, [request._id]);
  const myResponse = mine.get(String(request._id)) ?? null;
  if (
    !myResponse &&
    !(isEffectivelyActive(request, now) && request.bloodGroup === donor.bloodGroup)
  ) {
    throw notFound(NOT_FOUND);
  }
  const names = await hospitalNames([request.hospitalId]);
  return { ...baseDTO(request, names.get(String(request.hospitalId)), now), myResponse };
}

// ---------- update / cancel ----------

const NOT_UPDATABLE = 'Request cannot be updated in its current state';

export async function updateRequest({ caller, requestId, body }) {
  const draftOnly = caller.role === 'hospital' && caller.accountStatus === 'pending';
  if (body.status === 'cancelled') {
    if (draftOnly) throw forbidden('Hospital approval required');
    return cancelRequest({ caller, requestId, note: body.note });
  }
  const now = new Date();
  const updated = await BloodRequest.db.transaction(async (session) => {
    const before = await BloodRequest.findById(requestId).select('units urgency expiresAt status').session(session).lean();
    if (!before) throw notFound(NOT_FOUND);
    if (before.status !== 'draft' && (draftOnly || before.status !== 'open' || before.expiresAt <= now)) {
      throw conflict(NOT_UPDATABLE);
    }
    const result = await BloodRequest.findOneAndUpdate(
      { _id: requestId, status: before.status },
      { $set: body },
      { session, returnDocument: 'after', runValidators: true },
    ).lean();
    if (!result) throw conflict(NOT_UPDATABLE);
    await AuditLog.create(
      [
        {
          actorId: caller.id,
          action: 'request.updated',
          entityType: 'bloodRequest',
          entityId: requestId,
          before: pick(before, Object.keys(body)),
          after: pick(result, Object.keys(body)),
          timestamp: now,
        },
      ],
      { session },
    );
    return result;
  });
  return toManagerRequestDTO(updated, now);
}

function pick(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source[key] ?? null]));
}

export async function cancelRequest({ caller, requestId, note }) {
  const now = new Date();
  const updated = await BloodRequest.db.transaction(async (session) => {
    const current = await BloodRequest.findById(requestId)
      .select('status expiresAt bloodGroup hidden')
      .session(session)
      .lean();
    if (!current) throw notFound(NOT_FOUND);
    if (
      effectiveStatus(current, now) === 'expired' ||
      !['open', 'matched'].includes(current.status)
    ) {
      throw conflict(NOT_UPDATABLE);
    }
    const entry = historyEntry(current.status, 'cancelled', {
      actorId: caller.id,
      at: now,
      note: note || undefined,
    });
    const result = await BloodRequest.findOneAndUpdate(
      { _id: requestId, status: current.status, expiresAt: { $gt: now } },
      { $set: { status: 'cancelled' }, $push: { statusHistory: entry } },
      { session, returnDocument: 'after', runValidators: true },
    ).lean();
    if (!result) throw conflict(NOT_UPDATABLE);
    await auditStatusChange(
      {
        actorId: caller.id,
        requestId,
        from: current.status,
        to: 'cancelled',
        at: now,
        note: entry.note,
      },
      { session },
    );
    await createNotifications(
      {
        type: NOTIFY.requestCancelled,
        requestId,
        recipientUserIds: await acceptedDonorUserIds(requestId, { session }),
        message: `A ${current.bloodGroup} request you accepted was cancelled by the hospital. No further action is needed.`,
      },
      { session },
    );
    return result;
  });
  return toManagerRequestDTO(updated, now);
}

export function setRequestVisibility({ actorId, requestId, hidden }) {
  return BloodRequest.db.transaction(async (session) => {
    const request = await BloodRequest.findById(requestId).session(session);
    if (!request) throw notFound(NOT_FOUND);
    const previous = request.hidden === true;
    if (previous !== hidden) {
      request.hidden = hidden;
      await request.save({ session });
      await AuditLog.create(
        [
          {
            actorId,
            action: hidden ? 'request.hidden' : 'request.unhidden',
            entityType: 'bloodRequest',
            entityId: request._id,
            before: { hidden: previous },
            after: { hidden },
          },
        ],
        { session },
      );
    }

    return { id: String(request._id), hidden };
  });
}
