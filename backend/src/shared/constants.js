export const ROLES = Object.freeze(['donor', 'hospital', 'admin']);
export const ACCOUNT_STATUSES = Object.freeze(['pending', 'active', 'suspended']);
export const HOSPITAL_APPROVAL_STATUSES = Object.freeze(['pending', 'approved', 'rejected', 'suspended']);
export const BLOOD_GROUPS = Object.freeze(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
export const CONTACT_PREFERENCES = Object.freeze(['inApp']);
export const REQUEST_URGENCIES = Object.freeze(['routine', 'urgent', 'critical']);
export const REQUEST_STATUSES = Object.freeze([
  'draft',
  'open',
  'matched',
  'fulfilled',
  'cancelled',
  'expired',
]);
export const RESPONSE_STATUSES = Object.freeze(['accepted', 'declined', 'withdrawn']);
export const NOTIFICATION_TYPES = Object.freeze([
  'requestMatched',
  'requestFulfilled',
  'requestCancelled',
  'requestExpired',
  'requestPublished',
  'donorResponded',
]);
export const AUDIT_ENTITY_MODELS = Object.freeze({
  user: 'User',
  donor: 'Donor',
  hospital: 'Hospital',
  bloodRequest: 'BloodRequest',
  donorResponse: 'DonorResponse',
  donation: 'Donation',
  notification: 'Notification',
});
export const AUDIT_ENTITY_TYPES = Object.freeze(Object.keys(AUDIT_ENTITY_MODELS));
