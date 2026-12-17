import mongoose, { Schema } from 'mongoose';
import { BLOOD_GROUPS, CONTACT_PREFERENCES } from '../shared/constants.js';
import { PHONE_PATTERN } from '../shared/validation-rules.js';
import { pointSchema } from './geo-point.js';
import { modelOptions } from './schema-options.js';

const donorSchema = new Schema(
  {
    /** Owning user account, with one donor profile per account. */
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** Self-reported ABO/Rh group used for exact matching. */
    bloodGroup: { type: String, enum: BLOOD_GROUPS, required: true },
    /** Whether the donor currently accepts in-app requests. */
    availability: { type: Boolean, default: false, required: true },
    /** Explicit consent to use the donor's location for matching. */
    locationVisible: { type: Boolean, default: false, required: true },
    /** Optional area-level point, required when location sharing is enabled. */
    location: {
      type: pointSchema,
      required() {
        return this.locationVisible === true;
      },
    },
    /** City for display and filters. */
    city: { type: String, required: true, trim: true, maxlength: 120 },
    /** Private contact field; matching and response DTOs exclude it. */
    phone: {
      type: String,
      select: false,
      trim: true,
      maxlength: 32,
      match: [PHONE_PATTERN, 'Enter a phone number with 7 to 15 digits'],
    },
    /** Contact channel permitted by the current API contract. */
    contactPreference: {
      type: String,
      enum: CONTACT_PREFERENCES,
      default: 'inApp',
      required: true,
    },
    /** Instant of the last recorded location-consent decision. */
    consentUpdatedAt: { type: Date, default: Date.now, required: true },
    /** Optional instant of the most recent recorded donation. */
    lastDonationDate: { type: Date },
  },
  modelOptions('donors', ['phone', 'location']),
);

donorSchema.index({ userId: 1 }, { unique: true });
donorSchema.index({ location: '2dsphere' });
donorSchema.index(
  { bloodGroup: 1, availability: 1 },
  {
    name: 'matching_eligible_bloodGroup_availability',
    partialFilterExpression: { availability: true, locationVisible: true },
  },
);

export const Donor = mongoose.models.Donor ?? mongoose.model('Donor', donorSchema);
