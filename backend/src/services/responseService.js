import {
  AuditLog,
  BloodRequest,
  Donation,
  Donor,
  DonorResponse,
  Hospital,
} from '../models/index.js';
import { conflict, notFound } from '../utils/app-error.js';
import { pageMeta, toMongoSort } from '../validators/requests.js';
import { createNotifications, NOTIFY } from './notificationService.js';
import {
  acceptedDonorUserIds,
  auditStatusChange,
  effectiveStatus,
  historyEntry,
  hospitalStaffUserIds,
  isEffectivelyActive,
} from './requestLifecycle.js';

const CLOSED = 'Request is closed for responses';

/** Safe response DTO: no names, phone numbers, emails or coordinates. */
function toResponseDTO(response, extra = {}) {
  return {
    id: String(response._id),
    requestId: String(response.requestId),
    donorId: String(response.donorId),
    status: response.status,
    respondedAt: response.respondedAt,
    updatedAt: response.updatedAt,
    ...extra,
  };
}

const outcomeMessage = {
  accepted: (group) =>
    `A potential donor accepted your ${group} request. Verify compatibility and eligibility before any donation.`,
  declined: (group) => `A potential donor declined your ${group} request.`,
  withdrawn: (group) => `A potential donor withdrew their acceptance of your ${group} request.`,
};

/**
 * Create or update the caller's single response to a request (FR-08).
 * The unique { requestId, donorId } index plus a transactional upsert keeps one
 * row under repeated or concurrent clicks. Identical retries return 200 with no
 * side effects. The first acceptance moves an open request to matched.
 */
export async function submitResponse({ caller, requestId, status }) {
  const now = new Date();
  const donor = await Donor.findOne({ userId: caller.id }).select('_id bloodGroup').lean();
  if (!donor) throw notFound('Donor profile not found');

  const outcome = await DonorResponse.db.transaction(async (session) => {
    const request = await BloodRequest.findById(requestId)
      .select('status expiresAt hidden hospitalId bloodGroup')
      .session(session)
      .lean();
    // Hidden and draft requests are invisible to donors.
    if (!request || request.hidden || request.status === 'draft') {
      throw notFound('Blood request not found');
    }

    const existing = await DonorResponse.findOne({ requestId, donorId: donor._id })
      .session(session)
      .lean();
    if (existing?.status === status) return { response: existing, created: false, changed: false };

    if (!isEffectivelyActive(request, now)) throw conflict(CLOSED);
    if (request.bloodGroup !== donor.bloodGroup) {
      throw conflict('Request blood group does not match your profile');
    }
    if (status === 'withdrawn' && existing?.status !== 'accepted') {
      throw conflict('Only an accepted response can be withdrawn');
    }

    const result = await DonorResponse.findOneAndUpdate(
      { requestId, donorId: donor._id },
      { $set: { status }, $setOnInsert: { respondedAt: now } },
      {
        session,
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
        includeResultMetadata: true,
      },
    ).lean();
    const response = result.value;
    const created = !result.lastErrorObject?.updatedExisting;

    if (status === 'accepted' && request.status === 'open') {
      const entry = historyEntry('open', 'matched', {
        actorId: caller.id,
        at: now,
        note: 'First donor acceptance',
      });
      const moved = await BloodRequest.updateOne(
        { _id: requestId, status: 'open', expiresAt: { $gt: now } },
        { $set: { status: 'matched' }, $push: { statusHistory: entry } },
        { session, runValidators: true },
      );
      if (moved.modifiedCount === 1) {
        await auditStatusChange(
          { actorId: caller.id, requestId, from: 'open', to: 'matched', at: now, note: entry.note },
          { session },
        );
      }
    }

    await AuditLog.create(
      [
        {
          actorId: caller.id,
          action: `response.${status}`,
          entityType: 'donorResponse',
          entityId: response._id,
          ...(existing ? { before: { status: existing.status } } : {}),
          after: { status },
          timestamp: now,
        },
      ],
      { session },
    );

    await createNotifications(
      {
        type: status === 'accepted' ? NOTIFY.donorAccepted : NOTIFY.donorResponded,
        requestId,
        recipientUserIds: await hospitalStaffUserIds(request.hospitalId, { session }),
        message: outcomeMessage[status](request.bloodGroup),
      },
      { session },
    );
    return { response, created, changed: true };
  });

  return { data: toResponseDTO(outcome.response), created: outcome.created };
}

/** Hospital review list (owner only, enforced by the route guard). */
export async function listResponsesForRequest({ requestId, query }) {
  const { page, limit, status, sort } = query;
  const filter = { requestId, ...(status ? { status } : {}) };
  const [responses, total] = await Promise.all([
    DonorResponse.find(filter)
      .sort(toMongoSort(sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DonorResponse.countDocuments(filter),
  ]);
  const donorIds = responses.map(({ donorId }) => donorId);
  const [donors, donations] = await Promise.all([
    Donor.find({ _id: { $in: donorIds } })
      .select('bloodGroup city')
      .lean(),
    Donation.find({ requestId, donorId: { $in: donorIds } })
      .select('donorId units')
      .lean(),
  ]);
  const donorById = new Map(donors.map((donor) => [String(donor._id), donor]));
  const donationByDonor = new Map(donations.map((item) => [String(item.donorId), item]));
  const data = responses.map((response) => {
    const donor = donorById.get(String(response.donorId));
    const donation = donationByDonor.get(String(response.donorId));
    return toResponseDTO(response, {
      bloodGroup: donor?.bloodGroup ?? null,
      city: donor?.city ?? null,
      confirmed: Boolean(donation),
      ...(donation ? { confirmedUnits: donation.units } : {}),
    });
  });
  return { data, meta: pageMeta(page, limit, total) };
}

async function requireDonor(userId) {
  const donor = await Donor.findOne({ userId }).select('_id').lean();
  if (!donor) throw notFound('Donor profile not found');
  return donor;
}

async function requestSummaries(requestIds, now) {
  const requests = await BloodRequest.find({ _id: { $in: requestIds } })
    .select('hospitalId bloodGroup units urgency city status expiresAt')
    .lean();
  const hospitals = await Hospital.find({
    _id: { $in: [...new Set(requests.map(({ hospitalId }) => String(hospitalId)))] },
  })
    .select('name')
    .lean();
  const names = new Map(hospitals.map(({ _id, name }) => [String(_id), name]));
  return new Map(
    requests.map((request) => [
      String(request._id),
      {
        id: String(request._id),
        hospitalName: names.get(String(request.hospitalId)) ?? null,
        bloodGroup: request.bloodGroup,
        units: request.units,
        urgency: request.urgency,
        city: request.city,
        status: effectiveStatus(request, now),
        expiresAt: request.expiresAt,
      },
    ]),
  );
}

/** GET /responses/me: the donor's own responses with a request summary. */
export async function listMyResponses({ caller, query }) {
  const now = new Date();
  const { page, limit, status, sort } = query;
  const donor = await requireDonor(caller.id);
  const donated = await Donation.find({ donorId: donor._id }).select('requestId').lean();
  const confirmedIds = donated.map(({ requestId }) => requestId);
  const filter = { donorId: donor._id };
  if (status === 'confirmed') filter.requestId = { $in: confirmedIds };
  else if (status) filter.status = status;

  const [responses, total] = await Promise.all([
    DonorResponse.find(filter)
      .sort(toMongoSort(sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DonorResponse.countDocuments(filter),
  ]);
  const summaries = await requestSummaries(
    responses.map(({ requestId }) => requestId),
    now,
  );
  const confirmed = new Set(confirmedIds.map(String));
  const data = responses.map((response) => {
    const request = summaries.get(String(response.requestId)) ?? null;
    return toResponseDTO(response, {
      bloodGroup: request?.bloodGroup ?? null,
      confirmed: confirmed.has(String(response.requestId)),
      request,
    });
  });
  return { data, meta: pageMeta(page, limit, total) };
}

/** GET /donations/me: confirmed donations recorded by hospitals for this donor. */
export async function listMyDonations({ caller, query }) {
  const now = new Date();
  const { page, limit, sort } = query;
  const donor = await requireDonor(caller.id);
  const filter = { donorId: donor._id };
  const [donations, total] = await Promise.all([
    Donation.find(filter)
      .sort(toMongoSort(sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Donation.countDocuments(filter),
  ]);
  const summaries = await requestSummaries(
    donations.map(({ requestId }) => requestId),
    now,
  );
  const data = donations.map((donation) => {
    const request = summaries.get(String(donation.requestId));
    return {
      id: String(donation._id),
      requestId: String(donation.requestId),
      units: donation.units,
      confirmedAt: donation.confirmedAt,
      bloodGroup: request?.bloodGroup ?? null,
      hospitalName: request?.hospitalName ?? null,
      city: request?.city ?? null,
    };
  });
  return { data, meta: pageMeta(page, limit, total) };
}

/**
 * After a new fulfillment commits, tell accepted donors who were not confirmed
 * that the request closed. Confirmed donors are notified inside the transaction.
 */
export async function notifyUnconfirmedDonors(requestId, confirmedDonorIds, bloodGroup) {
  await createNotifications({
    type: NOTIFY.requestFulfilled,
    requestId,
    recipientUserIds: await acceptedDonorUserIds(requestId, { excludeDonorIds: confirmedDonorIds }),
    message: `A ${bloodGroup} request you accepted has been fulfilled. No further action is needed.`,
  });
}
