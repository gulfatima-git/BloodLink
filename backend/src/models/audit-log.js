import { Buffer } from 'node:buffer';
import mongoose, { Schema } from 'mongoose';
import { AUDIT_ENTITY_MODELS, AUDIT_ENTITY_TYPES } from '../shared/constants.js';
import { AUDIT_SNAPSHOT_FIELDS } from '../shared/validation-rules.js';
import { modelOptions } from './schema-options.js';

const snapshotFields = new Set(AUDIT_SNAPSHOT_FIELDS);

const snapshotValidation = {
  validator(snapshot) {
    if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
    const isSafeValue = (value) =>
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      Number.isFinite(value) ||
      (value instanceof Date && Number.isFinite(value.getTime()));
    return (
      Object.entries(snapshot).every(
        ([key, value]) => snapshotFields.has(key) && isSafeValue(value),
      ) && Buffer.byteLength(JSON.stringify(snapshot)) <= 2048
    );
  },
  message: 'Snapshot must contain only supported workflow fields and be at most 2048 bytes',
};

const auditLogSchema = new Schema(
  {
    /** User performing the action; null indicates a system action. */
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    /** Short machine-readable action such as request.fulfilled. */
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      match: /^[a-z][a-z0-9._-]*$/,
    },
    /** Model category of the audited record. */
    entityType: { type: String, enum: AUDIT_ENTITY_TYPES, required: true },
    /** Identifier of the audited record, resolved through entityType. */
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref() {
        return AUDIT_ENTITY_MODELS[this.entityType];
      },
    },
    /** Bounded workflow snapshot before the event. Omit for creation. */
    before: { type: Schema.Types.Mixed, validate: snapshotValidation },
    /** Bounded workflow snapshot after the event. Omit for removal. */
    after: { type: Schema.Types.Mixed, validate: snapshotValidation },
    /** Optional internal reason, limited to synthetic workflow details. */
    note: { type: String, trim: true, maxlength: 250 },
    /** Audit event time, stored as a UTC instant. */
    timestamp: { type: Date, default: Date.now, required: true },
  },
  modelOptions('auditLogs'),
);

auditLogSchema.index({ entityType: 1, entityId: 1 });
auditLogSchema.index({ actorId: 1, timestamp: -1 });

export const AuditLog = mongoose.models.AuditLog ?? mongoose.model('AuditLog', auditLogSchema);
