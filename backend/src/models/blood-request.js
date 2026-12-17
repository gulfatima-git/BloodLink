import mongoose, { Schema } from 'mongoose';
import { BLOOD_GROUPS, REQUEST_STATUSES, REQUEST_URGENCIES } from '../shared/constants.js';
import { MAX_BLOOD_UNITS } from '../shared/validation-rules.js';
import { pointSchema } from './geo-point.js';
import { modelOptions } from './schema-options.js';

const statusChangeSchema = new Schema(
  {
    /** Previous state, null for the creation event. */
    from: { type: String, enum: REQUEST_STATUSES, default: null },
    /** New state after the transition. */
    to: { type: String, enum: REQUEST_STATUSES, required: true },
    /** Acting user, or null for a system transition. */
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    /** Instant of the transition. */
    changedAt: { type: Date, required: true, default: Date.now },
    /** Short internal reason for the transition. */
    note: { type: String, trim: true, maxlength: 250 },
  },
  { _id: false, id: false },
);

const bloodRequestSchema = new Schema(
  {
    /** Hospital that owns and manages this request. */
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true },
    /** Staff user who created the request. */
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** Exact requested ABO/Rh group. */
    bloodGroup: { type: String, enum: BLOOD_GROUPS, required: true },
    /** Positive integer number of requested units. */
    units: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_BLOOD_UNITS,
      validate: { validator: Number.isSafeInteger, message: 'Units must be a whole number' },
    },
    /** Priority used for display and filtering. */
    urgency: { type: String, enum: REQUEST_URGENCIES, required: true },
    /** City filter used for browse and analytics. */
    city: { type: String, required: true, trim: true, maxlength: 120 },
    /** Hospital or collection-site point for this request. */
    location: { type: pointSchema, required: true },
    /** Stored workflow state; services also check expiresAt when reading. */
    status: { type: String, enum: REQUEST_STATUSES, default: 'draft', required: true },
    /** Instant after which a request stops accepting responses. */
    expiresAt: {
      type: Date,
      required: true,
      validate: {
        validator(value) {
          return !this.isNew || value.getTime() > Date.now();
        },
        message: 'Expiry must be in the future when creating a request',
      },
    },
    /** Recorded workflow transitions in chronological order. */
    statusHistory: { type: [statusChangeSchema], default: () => [] },
    /** Whether moderation hides the request from normal browsing. */
    hidden: { type: Boolean, default: false, required: true },
    /** Creation and last update instants are managed by Mongoose timestamps. */
  },
  modelOptions('bloodRequests'),
);

bloodRequestSchema.index({ hospitalId: 1, createdAt: -1 });
bloodRequestSchema.index({ bloodGroup: 1, status: 1, urgency: 1 });
bloodRequestSchema.index({ location: '2dsphere' });
bloodRequestSchema.index({ expiresAt: 1 });
bloodRequestSchema.index(
  { createdAt: -1, _id: 1 },
  {
    name: 'active_requests_createdAt_id',
    partialFilterExpression: { status: { $in: ['open', 'matched'] } },
  },
);

export const BloodRequest =
  mongoose.models.BloodRequest ?? mongoose.model('BloodRequest', bloodRequestSchema);
