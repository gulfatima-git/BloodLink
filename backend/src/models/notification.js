import mongoose, { Schema } from 'mongoose';
import { NOTIFICATION_TYPES } from '../shared/constants.js';
import { modelOptions } from './schema-options.js';

const notificationSchema = new Schema(
  {
    /** Only this user may list or mark this notification read. */
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** Workflow event rendered by the client. */
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    /** Short in-app message with no contact details. */
    message: { type: String, required: true, trim: true, maxlength: 300 },
    /** Optional request referenced by the event; serialized as requestId by the DTO mapper. */
    relatedRequestId: { type: Schema.Types.ObjectId, ref: 'BloodRequest' },
    /** Stored read flag. Mark-read updates this and readAt together. */
    isRead: { type: Boolean, default: false, required: true },
    /** First read instant, or null while unread. */
    readAt: {
      type: Date,
      default: null,
      required() {
        return this.isRead === true;
      },
      validate: {
        validator(value) {
          return value == null || this.isRead === true;
        },
        message: 'Unread notifications cannot have a read timestamp',
      },
    },
    /** Creation and last update instants are managed by Mongoose timestamps. */
  },
  modelOptions('notifications'),
);

notificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 });

export const Notification =
  mongoose.models.Notification ?? mongoose.model('Notification', notificationSchema);
