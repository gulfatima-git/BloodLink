import { AuditLog, Hospital, User } from '../models/index.js';
import { conflict, notFound } from '../utils/app-error.js';

export function approveHospital(hospitalId, actorId, options) {
  return decideHospital(hospitalId, actorId, 'approved', 'active', 'approvedAt', options);
}

export function rejectHospital(hospitalId, actorId, options) {
  return decideHospital(hospitalId, actorId, 'rejected', 'suspended', 'rejectedAt', options);
}

function decideHospital(hospitalId, actorId, status, staffStatus, timestampKey, { note } = {}) {
  return Hospital.db.transaction(async (session) => {
    const hospital = await Hospital.findById(hospitalId).session(session);
    if (!hospital) throw notFound('Hospital not found');

    const auditRecord = {
      action: 'hospital.' + status,
      entityType: 'hospital',
      entityId: hospital._id,
    };
    let decidedAt;
    if (hospital.approvalStatus === status) {
      const prior = await AuditLog.findOne(auditRecord).sort({ timestamp: 1 }).session(session);
      decidedAt = prior?.timestamp ?? null;
    } else {
      if (hospital.approvalStatus !== 'pending') throw conflict('Hospital cannot be ' + status);
      decidedAt = new Date();
      hospital.approvalStatus = status;
      await hospital.save({ session });
      await User.updateMany(
        { _id: { $in: hospital.staffUserIds }, role: 'hospital', accountStatus: 'pending' },
        { $set: { accountStatus: staffStatus } },
        { session },
      );
      await AuditLog.create(
        [
          {
            ...auditRecord,
            actorId,
            ...(note && { note }),
            before: { approvalStatus: 'pending' },
            after: { approvalStatus: status },
            timestamp: decidedAt,
          },
        ],
        { session },
      );
    }

    return {
      id: String(hospital._id),
      name: hospital.name,
      approvalStatus: status,
      [timestampKey]: decidedAt,
    };
  });
}
