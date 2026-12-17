import {
  ACCOUNT_STATUSES,
  AUDIT_ENTITY_TYPES,
  BLOOD_GROUPS,
  CONTACT_PREFERENCES,
  HOSPITAL_APPROVAL_STATUSES,
  NOTIFICATION_TYPES,
  REQUEST_STATUSES,
  REQUEST_URGENCIES,
  RESPONSE_STATUSES,
  ROLES,
} from '../shared/constants.js';
import {
  AUDIT_SNAPSHOT_FIELDS,
  COORDINATE_BOUNDS,
  EMAIL_PATTERN,
  MAX_BLOOD_UNITS,
  PHONE_PATTERN,
} from '../shared/validation-rules.js';

const objectId = { bsonType: 'objectId' };
const date = { bsonType: 'date' };
const boolean = { bsonType: 'bool' };
const nullableId = { bsonType: ['objectId', 'null'] };
const nullableDate = { bsonType: ['date', 'null'] };
const numericTypes = ['int', 'long', 'double', 'decimal'];
const text = (maxLength) => ({ bsonType: 'string', minLength: 1, maxLength });
const optionalText = (maxLength) => ({ bsonType: ['string', 'null'], maxLength });
const oneOf = (values) => ({ enum: values });
const email = { ...text(254), pattern: EMAIL_PATTERN.source };
const bloodGroup = oneOf(BLOOD_GROUPS);
const units = { bsonType: numericTypes, minimum: 1, maximum: MAX_BLOOD_UNITS, multipleOf: 1 };

function object(properties, required = Object.keys(properties)) {
  return {
    bsonType: 'object',
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  };
}

function document(properties, required) {
  return object(
    {
      _id: objectId,
      createdAt: date,
      updatedAt: date,
      __v: { bsonType: ['int', 'long'], minimum: 0 },
      ...properties,
    },
    ['_id', 'createdAt', 'updatedAt', ...required],
  );
}

const point = object({
  type: oneOf(['Point']),
  coordinates: {
    bsonType: 'array',
    minItems: 2,
    maxItems: 2,
    items: COORDINATE_BOUNDS.map((bounds) => ({ bsonType: numericTypes, ...bounds })),
  },
});
const statusChange = object(
  {
    from: oneOf([null, ...REQUEST_STATUSES]),
    to: oneOf(REQUEST_STATUSES),
    changedBy: nullableId,
    changedAt: date,
    note: optionalText(250),
  },
  ['to', 'changedAt'],
);
const snapshotValue = {
  bsonType: ['string', 'bool', 'null', 'date', ...numericTypes],
  maxLength: 2048,
};
const snapshot = {
  ...object(Object.fromEntries(AUDIT_SNAPSHOT_FIELDS.map((key) => [key, snapshotValue])), []),
  bsonType: ['object', 'null'],
};

export const collectionSchemas = {
  users: document(
    {
      email,
      passwordHash: { bsonType: 'string', minLength: 1 },
      role: oneOf(ROLES),
      accountStatus: oneOf(ACCOUNT_STATUSES),
      name: optionalText(120),
    },
    ['email', 'passwordHash', 'role', 'accountStatus'],
  ),
  donors: {
    ...document(
      {
        userId: objectId,
        bloodGroup,
        availability: boolean,
        locationVisible: boolean,
        location: { ...point, bsonType: ['object', 'null'] },
        city: text(120),
        phone: { ...optionalText(32), pattern: PHONE_PATTERN.source },
        contactPreference: oneOf(CONTACT_PREFERENCES),
        consentUpdatedAt: date,
        lastDonationDate: nullableDate,
      },
      [
        'userId',
        'bloodGroup',
        'availability',
        'locationVisible',
        'city',
        'contactPreference',
        'consentUpdatedAt',
      ],
    ),
    anyOf: [
      { properties: { locationVisible: oneOf([false]) } },
      { required: ['location'], properties: { location: { bsonType: 'object' } } },
    ],
  },
  hospitals: document(
    {
      staffUserIds: { bsonType: 'array', items: objectId },
      name: text(150),
      city: text(120),
      address: optionalText(250),
      location: point,
      approvalStatus: oneOf(HOSPITAL_APPROVAL_STATUSES),
      area: text(120),
      phone: { ...text(32), pattern: PHONE_PATTERN.source },
      licenseNumber: text(120),
      contactEmail: { ...email, bsonType: ['string', 'null'] },
    },
    ['staffUserIds', 'name', 'city', 'location', 'approvalStatus'],
  ),
  bloodRequests: document(
    {
      hospitalId: objectId,
      createdBy: objectId,
      bloodGroup,
      units,
      urgency: oneOf(REQUEST_URGENCIES),
      city: text(120),
      location: point,
      status: oneOf(REQUEST_STATUSES),
      expiresAt: date,
      statusHistory: { bsonType: 'array', items: statusChange },
      hidden: boolean,
    },
    [
      'hospitalId',
      'createdBy',
      'bloodGroup',
      'units',
      'urgency',
      'city',
      'location',
      'status',
      'expiresAt',
      'statusHistory',
      'hidden',
    ],
  ),
  donorResponses: document(
    { requestId: objectId, donorId: objectId, status: oneOf(RESPONSE_STATUSES), respondedAt: date },
    ['requestId', 'donorId', 'status', 'respondedAt'],
  ),
  donations: document(
    { donorId: objectId, requestId: objectId, units, confirmedAt: date, recordedBy: objectId },
    ['donorId', 'requestId', 'units', 'confirmedAt', 'recordedBy'],
  ),
  notifications: {
    ...document(
      {
        recipientUserId: objectId,
        type: oneOf(NOTIFICATION_TYPES),
        message: text(300),
        relatedRequestId: nullableId,
        isRead: boolean,
        readAt: nullableDate,
      },
      ['recipientUserId', 'type', 'message', 'isRead', 'readAt'],
    ),
    anyOf: [
      { properties: { isRead: oneOf([false]), readAt: { bsonType: 'null' } } },
      { properties: { isRead: oneOf([true]), readAt: date } },
    ],
  },
  auditLogs: document(
    {
      actorId: nullableId,
      action: { ...text(80), pattern: '^[a-z][a-z0-9._-]*$' },
      entityType: oneOf(AUDIT_ENTITY_TYPES),
      entityId: objectId,
      before: snapshot,
      after: snapshot,
      note: optionalText(250),
      timestamp: date,
    },
    ['action', 'entityType', 'entityId', 'timestamp'],
  ),
};
