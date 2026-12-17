import { AuditLog, Hospital, User } from '../models/index.js';
import { conflict, notFound } from '../utils/app-error.js';

export function approveHospital(hospitalId, actorId, { note } = {}) {
  return Hospital.db.transaction(async (session) => {
    const hospital = await Hospital.findById(hospitalId).session(session);
    if (!hospital) throw notFound('Hospital not found');

    const auditRecord = {
      action: 'hospital.approved',
      entityType: 'hospital',
      entityId: hospital._id,
    };
    let approvedAt;
    if (hospital.approvalStatus === 'approved') {
      const prior = await AuditLog.findOne(auditRecord).sort({ timestamp: 1 }).session(session);
      approvedAt = prior?.timestamp ?? null;
    } else {
      if (hospital.approvalStatus !== 'pending') throw conflict('Hospital cannot be approved');
      approvedAt = new Date();
      hospital.approvalStatus = 'approved';
      await hospital.save({ session });
      await User.updateMany(
        { _id: { $in: hospital.staffUserIds }, role: 'hospital', accountStatus: 'pending' },
        { $set: { accountStatus: 'active' } },
        { session },
      );
      await AuditLog.create(
        [
          {
            ...auditRecord,
            actorId,
            ...(note && { note }),
            before: { approvalStatus: 'pending' },
            after: { approvalStatus: 'approved' },
            timestamp: approvedAt,
          },
        ],
        { session },
      );
    }

    return {
      id: String(hospital._id),
      name: hospital.name,
      approvalStatus: 'approved',
      approvedAt,
    };
  });
}
