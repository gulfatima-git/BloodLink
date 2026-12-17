import mongoose, { Schema } from 'mongoose';
import { RESPONSE_STATUSES } from '../shared/constants.js';
import { modelOptions } from './schema-options.js';

const donorResponseSchema = new Schema(
  {
    /** Request the donor responded to. */
    requestId: { type: Schema.Types.ObjectId, ref: 'BloodRequest', required: true },
    /** Donor profile that owns this response. */
    donorId: { type: Schema.Types.ObjectId, ref: 'Donor', required: true },
    /** Most recent donor decision. */
    status: { type: String, enum: RESPONSE_STATUSES, required: true },
    /** Instant when the first response was recorded. */
    respondedAt: { type: Date, default: Date.now, required: true },
    /** The creation and latest modification instants are managed by Mongoose timestamps. */
  },
  modelOptions('donorResponses'),
);

donorResponseSchema.index({ requestId: 1, donorId: 1 }, { unique: true });
donorResponseSchema.index({ donorId: 1, respondedAt: -1 });

export const DonorResponse =
  mongoose.models.DonorResponse ?? mongoose.model('DonorResponse', donorResponseSchema);
