import { isObjectIdOrHexString } from 'mongoose';
import {
  AuditLog,
  BloodRequest,
  Donation,
  Donor,
  DonorResponse,
  Hospital,
  Notification,
  User,
} from '../models/index.js';
import { MAX_BLOOD_UNITS } from '../shared/validation-rules.js';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../utils/app-error.js';
import { assertExists } from '../utils/assertExists.js';
import { canTransition } from '../utils/statusTransitions.js';

function validateConfirmations(confirmations, note) {
  if (
    !Array.isArray(confirmations) ||
    !confirmations.length ||
    confirmations.length > MAX_BLOOD_UNITS
  ) {
    throw unprocessable('Provide at least one donor confirmation');
  }
  const donorIds = new Set();
  for (const entry of confirmations) {
    if (
      !isObjectIdOrHexString(entry?.donorId) ||
      !Number.isSafeInteger(entry.units) ||
      entry.units < 1 ||
      entry.units > MAX_BLOOD_UNITS
    ) {
      throw unprocessable('Each confirmation requires a donor ID and positive whole units');
    }
    const id = String(entry.donorId).toLowerCase();
    if (donorIds.has(id)) throw unprocessable('Duplicate donor confirmation');
    donorIds.add(id);
  }
  if (note !== undefined && (typeof note !== 'string' || note.length > 250)) {
    throw unprocessable('Note must be a string of at most 250 characters');
  }
  return [...donorIds];
}

async function loadOwnedRequest(requestId, actor, session) {
  const request = await BloodRequest.findById(requestId).session(session).lean();
  if (!request) throw notFound('Blood request not found');
  const account = await User.exists({
    _id: actor.id,
    role: 'hospital',
    accountStatus: 'active',
  }).session(session);
  const hospital = await Hospital.findOne({
    _id: request.hospitalId,
    staffUserIds: actor.id,
    approvalStatus: 'approved',
  })
    .select('_id')
    .session(session)
    .lean();
  // The ownership query also checks that the referenced hospital exists.
  if (!account || !hospital) throw forbidden();
  return request;
}

async function existingOutcome(request, session) {
  const donations = await Donation.find({ requestId: request._id })
    .sort({ _id: 1 })
    .session(session)
    .lean();
  return { request, donations, alreadyFulfilled: true };
}

function assertFulfillable(request, now) {
  if (request.status === 'expired' || request.expiresAt <= now) throw conflict('Request expired');
  if (!['open', 'matched'].includes(request.status)) throw conflict('Request cannot be fulfilled');
}

export async function fulfillRequest(requestId, { actor, confirmations, note, hooks } = {}) {
  if (actor?.role !== 'hospital' || !isObjectIdOrHexString(actor.id)) throw forbidden();
  if (!isObjectIdOrHexString(requestId)) throw badRequest('Invalid request ID');
  const donorIds = validateConfirmations(confirmations, note);
  const units = confirmations.reduce((total, entry) => total + entry.units, 0);

  async function afterStep(step) {
    await hooks?.afterStep?.(step);
    if (process.env.NODE_ENV !== 'production' && process.env.FAIL_AFTER_STEP === String(step)) {
      throw new Error('Injected fulfillment failure');
    }
  }

  let donationDuplicate;
  try {
    return await BloodRequest.db.transaction(async (session) => {
      donationDuplicate = undefined;
      const request = await loadOwnedRequest(requestId, actor, session);
      await afterStep(1);
      const replay =
        request.status === 'fulfilled' ? await existingOutcome(request, session) : null;
      await afterStep(2);
      if (replay) return replay;

      assertFulfillable(request, new Date());
      if (units > request.units) throw unprocessable('Confirmed units exceed requested units');
      await afterStep(3);

      const transitions =
        request.status === 'open' ? ['open', 'matched', 'fulfilled'] : ['matched', 'fulfilled'];
      const history = transitions.slice(1).map((to, index) => {
        const from = transitions[index];
        if (!canTransition(from, to)) throw conflict('Request cannot be fulfilled');
        return { from, to, changedBy: actor.id, note: note?.trim() };
      });
      await afterStep(4);

      const now = new Date();
      const updated = await BloodRequest.findOneAndUpdate(
        { _id: request._id, status: request.status, expiresAt: { $gt: now } },
        {
          $set: { status: 'fulfilled' },
          $push: {
            statusHistory: { $each: history.map((entry) => ({ ...entry, changedAt: now })) },
          },
        },
        { session, returnDocument: 'after', runValidators: true },
      ).lean();
      if (!updated) {
        const current = await loadOwnedRequest(requestId, actor, session);
        if (current.status === 'fulfilled') return existingOutcome(current, session);
        assertFulfillable(current, now);
        throw conflict('Request changed during fulfillment');
      }
      await afterStep(5);

      const recipients = [];
      for (const donorId of donorIds) {
        await assertExists(Donor, donorId, { session });
        const donor = await Donor.findById(donorId).select('userId').session(session).lean();
        const accepted = await DonorResponse.exists({
          requestId,
          donorId,
          status: 'accepted',
        }).session(session);
        if (!accepted) throw conflict('Request cannot be fulfilled with these confirmations');
        recipients.push(donor.userId);
      }
      await afterStep(6);

      let donations;
      try {
        donations = await Donation.insertMany(
          confirmations.map(({ donorId, units: confirmedUnits }) => ({
            donorId,
            requestId,
            units: confirmedUnits,
            confirmedAt: now,
            recordedBy: actor.id,
          })),
          { session },
        );
      } catch (error) {
        if (error.code === 11000) donationDuplicate = error;
        throw error;
      }
      await afterStep(7);

      await Notification.insertMany(
        recipients.map((recipientUserId) => ({
          recipientUserId,
          relatedRequestId: requestId,
          type: 'requestFulfilled',
          message: 'Your donation was recorded and the request was marked fulfilled.',
        })),
        { session },
      );
      await afterStep(8);

      await AuditLog.create(
        [
          {
            actorId: actor.id,
            action: 'request.fulfilled',
            entityType: 'bloodRequest',
            entityId: requestId,
            before: { status: request.status },
            after: { status: 'fulfilled' },
            timestamp: now,
          },
        ],
        { session },
      );
      await afterStep(9);
      return {
        request: updated,
        donations: donations.map((donation) => donation.toObject()),
        alreadyFulfilled: false,
      };
    });
  } catch (error) {
    if (error !== donationDuplicate) throw error;
    // E11000 aborts the write transaction. Only replay a committed fulfilled outcome.
    return BloodRequest.db.transaction(async (session) => {
      const request = await loadOwnedRequest(requestId, actor, session);
      if (request.status === 'fulfilled') return existingOutcome(request, session);
      throw conflict('Donation confirmations conflict with existing records');
    });
  }
}
