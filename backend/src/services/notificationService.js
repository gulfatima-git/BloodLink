import { Notification } from '../models/index.js';
import { NOTIFICATION_TYPES } from '../shared/constants.js';
import { notFound } from '../utils/app-error.js';
import { pageMeta, toMongoSort } from '../validators/requests.js';

/**
 * Workflow events mapped to notification types.
 * requestPublished and donorResponded are not in the shared NOTIFICATION_TYPES
 * enum yet. Those events are skipped until Member 1 adds the values and the
 * collection validator is reapplied. No other code change is needed then.
 */
export const NOTIFY = Object.freeze({
  requestPublished: 'requestPublished',
  donorAccepted: 'requestMatched',
  donorResponded: 'donorResponded',
  requestFulfilled: 'requestFulfilled',
  requestCancelled: 'requestCancelled',
  requestExpired: 'requestExpired',
});

export function isNotificationTypeSupported(type) {
  return NOTIFICATION_TYPES.includes(type);
}

/**
 * Persist one notification per distinct recipient. Pass the workflow session so
 * notifications commit or roll back with the event that caused them.
 */
export async function createNotifications(
  { type, message, requestId, recipientUserIds },
  { session } = {},
) {
  if (!isNotificationTypeSupported(type)) return [];
  const recipients = [...new Set((recipientUserIds ?? []).filter(Boolean).map(String))];
  if (!recipients.length) return [];
  return Notification.insertMany(
    recipients.map((recipientUserId) => ({
      recipientUserId,
      type,
      message,
      relatedRequestId: requestId,
      isRead: false,
      readAt: null,
    })),
    { session },
  );
}

export function toNotificationDTO(notification) {
  return {
    id: String(notification._id),
    type: notification.type,
    requestId: notification.relatedRequestId ? String(notification.relatedRequestId) : null,
    message: notification.message,
    createdAt: notification.createdAt,
    readAt: notification.readAt ?? null,
  };
}

/** Recipient-scoped page. meta.unreadCount lets a poller refresh the badge in one call. */
export async function listNotifications(userId, { page, limit, unread, sort }) {
  const scope = { recipientUserId: userId };
  const filter = unread === undefined ? scope : { ...scope, isRead: !unread };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort(toMongoSort(sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...scope, isRead: false }),
  ]);
  return {
    data: items.map(toNotificationDTO),
    meta: { ...pageMeta(page, limit, total), unreadCount },
  };
}

/** Idempotent: a repeat call returns the first readAt. Other users' IDs return 404. */
export async function markNotificationRead(userId, notificationId) {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientUserId: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } },
    // The model's readAt validators read `this.isRead`, which is the Query during
    // update validation, so they would always fail. Both fields are set together
    // here, and the collection $jsonSchema enforces the pairing in MongoDB.
    { returnDocument: 'after', runValidators: false },
  ).lean();
  if (updated) return toNotificationDTO(updated);
  const existing = await Notification.findOne({
    _id: notificationId,
    recipientUserId: userId,
  }).lean();
  if (!existing) throw notFound('Notification not found');
  return toNotificationDTO(existing);
}

export async function loadNotificationRecipientId(req) {
  const existing = await Notification.findById(req.params.id).select('recipientUserId').lean();
  return existing?.recipientUserId ?? null;
}
