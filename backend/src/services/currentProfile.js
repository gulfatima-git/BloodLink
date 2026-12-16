import { Donor, Hospital, User } from '../models/index.js';
import { forbidden, notFound, unauthorized } from '../utils/app-error.js';
import { toOwnerDonorDTO } from '../utils/serializers.js';

function profileDTO(user, { donor, hospital } = {}) {
  const base = {
    id: String(user._id),
    email: user.email,
    fullName: user.name ?? '',
    role: user.role,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
    phone: donor?.phone ?? hospital?.phone ?? '',
  };
  if (user.role === 'donor') {
    const owner = donor ? toOwnerDonorDTO(donor) : null;
    return {
      ...base,
      donor: owner && {
        ...owner,
        availability: donor.availability,
        location: owner.approximateLocation,
      },
    };
  }
  if (user.role === 'hospital') {
    return {
      ...base,
      hospital: hospital && {
        id: String(hospital._id),
        name: hospital.name,
        city: hospital.city,
        address: hospital.address ?? '',
        area: hospital.area ?? '',
        phone: hospital.phone ?? '',
        licenseNumber: hospital.licenseNumber ?? '',
        location: { type: hospital.location.type, coordinates: hospital.location.coordinates },
        approvalStatus: hospital.approvalStatus,
      },
    };
  }
  return base;
}

async function readUser(actor, session) {
  const user = await User.findById(actor.id)
    .select('name email role accountStatus createdAt')
    .session(session ?? null);
  if (!user) throw unauthorized('Account no longer exists');
  if (user.role !== actor.role || user.accountStatus === 'suspended') throw forbidden();
  return user;
}

export async function getCurrentProfile(actor, { requireHospital = false } = {}) {
  const user = await readUser(actor);
  if (user.role === 'hospital') {
    const hospital = await Hospital.findOne({ staffUserIds: actor.id }).lean();
    if (!hospital && requireHospital) throw notFound('Hospital profile not found');
    return profileDTO(user, { hospital });
  }
  if (user.role === 'donor') {
    const donor = await Donor.findOne({ userId: actor.id }).select('+phone').lean();
    return profileDTO(user, { donor });
  }
  return profileDTO(user);
}

export function updateHospitalProfile(actor, { fullName, hospitalName, ...fields }) {
  return Hospital.db.transaction(async (session) => {
    const user = await readUser(actor, session);
    const hospital = await Hospital.findOne({ staffUserIds: actor.id }).session(session);
    if (!hospital) throw notFound('Hospital profile not found');
    hospital.set(fields);
    if (hospitalName !== undefined) hospital.name = hospitalName;
    await hospital.save({ session });
    if (fullName !== undefined) {
      user.name = fullName;
      await user.save({ session });
    }
    return profileDTO(user, { hospital });
  });
}
