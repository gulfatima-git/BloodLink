export const MAX_BLOOD_UNITS = 100;
export const EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
export const PHONE_PATTERN = /^\+?[0-9](?:[ -]?[0-9]){6,14}$/;

export const COORDINATE_BOUNDS = Object.freeze([
  Object.freeze({ minimum: -180, maximum: 180 }),
  Object.freeze({ minimum: -90, maximum: 90 }),
]);

export const AUDIT_SNAPSHOT_FIELDS = Object.freeze([
  'status',
  'accountStatus',
  'approvalStatus',
  'role',
  'bloodGroup',
  'units',
  'urgency',
  'availability',
  'locationVisible',
  'contactPreference',
  'hidden',
  'isRead',
  'expiresAt',
  'readAt',
  'fulfilledAt',
  'confirmedAt',
]);

export function isGeoPointPair(coordinates) {
  return (
    Array.isArray(coordinates) &&
    coordinates.length === COORDINATE_BOUNDS.length &&
    COORDINATE_BOUNDS.every(({ minimum, maximum }, index) => {
      const value = coordinates[index];
      return Number.isFinite(value) && value >= minimum && value <= maximum;
    })
  );
}
