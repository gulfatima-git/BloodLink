import mongoose, { Schema } from 'mongoose';
import { HOSPITAL_APPROVAL_STATUSES } from '../shared/constants.js';
import { EMAIL_PATTERN, PHONE_PATTERN } from '../shared/validation-rules.js';
import { pointSchema } from './geo-point.js';
import { modelOptions } from './schema-options.js';

const hospitalSchema = new Schema(
  {
    /** User accounts authorized to act for this hospital. */
    staffUserIds: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    /** Hospital display name. */
    name: { type: String, required: true, trim: true, maxlength: 150 },
    /** City for browse and analytics filters. */
    city: { type: String, required: true, trim: true, maxlength: 120 },
    /** Optional neighbourhood and facility registration details. */
    area: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 32, match: PHONE_PATTERN },
    licenseNumber: { type: String, trim: true, maxlength: 120 },
    /** Optional collection-site street address. */
    address: { type: String, trim: true, maxlength: 250 },
    /** Public hospital or collection-site point. */
    location: { type: pointSchema, required: true },
    /** Administrative approval state. */
    approvalStatus: {
      type: String,
      enum: HOSPITAL_APPROVAL_STATUSES,
      default: 'pending',
      required: true,
    },
    /** Optional facility contact address. */
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [EMAIL_PATTERN, 'Enter a valid email address'],
    },
  },
  modelOptions('hospitals'),
);

hospitalSchema.index({ location: '2dsphere' });
hospitalSchema.index({ approvalStatus: 1 });

export const Hospital = mongoose.models.Hospital ?? mongoose.model('Hospital', hospitalSchema);
