import mongoose, { Schema } from 'mongoose';
import { MAX_BLOOD_UNITS } from '../shared/validation-rules.js';
import { modelOptions } from './schema-options.js';

const donationSchema = new Schema(
  {
    /** Donor profile associated with the confirmed donation. */
    donorId: { type: Schema.Types.ObjectId, ref: 'Donor', required: true },
    /** Request fulfilled by this confirmation. */
    requestId: { type: Schema.Types.ObjectId, ref: 'BloodRequest', required: true },
    /** Confirmed contribution toward the request, in whole units. */
    units: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_BLOOD_UNITS,
      validate: { validator: Number.isSafeInteger, message: 'Units must be a whole number' },
    },
    /** Instant recorded by the fulfillment transaction. */
    confirmedAt: { type: Date, default: Date.now, required: true },
    /** Staff user who recorded the confirmation. */
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  modelOptions('donations'),
);

donationSchema.index({ requestId: 1, donorId: 1 }, { unique: true });
donationSchema.index({ donorId: 1, confirmedAt: -1 });
donationSchema.index({ requestId: 1 });

export const Donation = mongoose.models.Donation ?? mongoose.model('Donation', donationSchema);
