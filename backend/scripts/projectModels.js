import {
  AuditLog,
  BloodRequest,
  Donation,
  Donor,
  DonorResponse,
  Hospital,
  Notification,
  User,
} from '../src/models/index.js';

// Parents precede children during seed. Reset traverses this list in reverse.
export const projectModels = Object.freeze([
  User,
  Donor,
  Hospital,
  BloodRequest,
  DonorResponse,
  Donation,
  Notification,
  AuditLog,
]);
