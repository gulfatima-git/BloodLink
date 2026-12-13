import mongoose, { Schema } from 'mongoose';
import { ACCOUNT_STATUSES, ROLES } from '../shared/constants.js';
import { EMAIL_PATTERN } from '../shared/validation-rules.js';
import { modelOptions } from './schema-options.js';

const userSchema = new Schema(
  {
    /** Canonical sign-in email. */
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [EMAIL_PATTERN, 'Enter a valid email address'],
    },
    /** Server-generated password hash, omitted from normal queries and JSON. */
    passwordHash: { type: String, required: true, select: false },
    /** Application role used by authorization guards. */
    role: { type: String, enum: ROLES, required: true },
    /** Account access state. Account creation services set active or pending as appropriate. */
    accountStatus: { type: String, enum: ACCOUNT_STATUSES, default: 'pending', required: true },
    /** Optional display name, since registration does not require it. */
    name: { type: String, trim: true, maxlength: 120 },
    /** Account creation and last update instants are managed by Mongoose timestamps. */
  },
  modelOptions('users'),
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, accountStatus: 1 });

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
