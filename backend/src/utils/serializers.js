import { approximateLocation } from './geo.js';

function donorFields(donor) {
  return {
    id: String(donor._id),
    bloodGroup: donor.bloodGroup,
    city: donor.city,
    availability: donor.availability ? 'available' : 'unavailable',
    locationVisible: donor.locationVisible,
    contactPreference: donor.contactPreference,
    consentUpdatedAt: donor.consentUpdatedAt,
    updatedAt: donor.updatedAt,
  };
}

export function toOwnerDonorDTO(donor) {
  return {
    ...donorFields(donor),
    phone: donor.phone ?? null,
    approximateLocation: donor.location ? approximateLocation(donor.location) : null,
  };
}

export function toAdminDonorDTO(donor) {
  return donorFields(donor);
}

export function toPublicDonorSummary(donor) {
  return {
    donorId: String(donor._id),
    bloodGroup: donor.bloodGroup,
    city: donor.city,
    ...(donor.locationVisible && donor.location
      ? { approximateLocation: approximateLocation(donor.location) }
      : {}),
  };
}
