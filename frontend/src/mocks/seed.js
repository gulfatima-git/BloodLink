import { locationForArea } from '@/constants/areas'
import { DEMO_ACCOUNTS } from '@/mocks/credentials'
import { mockDigest } from '@/utils/password'

const IDS = {
  sara: '64f0aa000000000000000001',
  ahmed: '64f0aa000000000000000002',
  fatima: '64f0aa000000000000000003',
  hassan: '64f0aa000000000000000004',
  aisha: '64f0aa000000000000000005',
  bilal: '64f0aa000000000000000006',
  zainab: '64f0aa000000000000000007',
  omar: '64f0aa000000000000000008',
  hira: '64f0aa000000000000000009',
  sana: '64f0aa00000000000000000a',
  imran: '64f0aa00000000000000000b',
  nida: '64f0aa00000000000000000c',
  hina: '64f0aa000000000000000011',
  pending: '64f0aa000000000000000012',
  admin: '64f0aa000000000000000013',
  lnh: '64f0bb0000000000000000a1',
  creek: '64f0bb0000000000000000a2',
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

function point(city, area) {
  return locationForArea(city, area)
}

function donorUser(id, email, fullName, phone, accountStatus = 'active') {
  return {
    id,
    email,
    passwordDigest: mockDigest(passwordFor(email)),
    role: 'donor',
    fullName,
    phone,
    accountStatus,
    createdAt: daysFromNow(-120),
  }
}

function passwordFor(email) {
  const demo = DEMO_ACCOUNTS.find((account) => account.email === email)
  if (demo) return demo.password
  return 'Donor@123'
}

function donorProfile(id, userId, bloodGroup, area, extras = {}) {
  return {
    id,
    userId,
    bloodGroup,
    availability: extras.availability ?? true,
    locationVisible: extras.locationVisible ?? true,
    city: 'Karachi',
    area,
    location: point('Karachi', area),
    contactPreference: extras.contactPreference || 'in_app',
    consentUpdatedAt: daysFromNow(-12),
  }
}

function history(entries) {
  return entries.map((entry) => ({
    status: entry.status,
    at: daysFromNow(entry.days),
    actorRole: entry.actorRole,
    note: entry.note,
  }))
}

export function createSeed() {
  const users = [
    donorUser(IDS.sara, 'donor@bloodlink.demo', 'Sara Khan', '03011110001'),
    donorUser(IDS.ahmed, 'ahmed.raza@example.test', 'Ahmed Raza', '03011110002'),
    donorUser(IDS.fatima, 'fatima.noor@example.test', 'Fatima Noor', '03011110003'),
    donorUser(IDS.hassan, 'hassan.ali@example.test', 'Hassan Ali', '03011110004'),
    donorUser(IDS.aisha, 'aisha.malik@example.test', 'Aisha Malik', '03011110005'),
    donorUser(IDS.bilal, 'bilal.sheikh@example.test', 'Bilal Sheikh', '03011110006'),
    donorUser(IDS.zainab, 'zainab.iqbal@example.test', 'Zainab Iqbal', '03011110007'),
    donorUser(IDS.omar, 'omar.farooq@example.test', 'Omar Farooq', '03011110008'),
    donorUser(IDS.hira, 'hira.siddiqui@example.test', 'Hira Siddiqui', '03011110009'),
    donorUser(IDS.sana, 'sana.javed@example.test', 'Sana Javed', '03011110010'),
    donorUser(IDS.imran, 'imran.qazi@example.test', 'Imran Qazi', '03011110011'),
    donorUser(IDS.nida, 'suspended@bloodlink.demo', 'Nida Farooq', '03011110012', 'suspended'),
    {
      id: IDS.hina,
      email: 'hospital@bloodlink.demo',
      passwordDigest: mockDigest('Hospital@123'),
      role: 'hospital',
      fullName: 'Dr. Hina Qureshi',
      phone: '03007654321',
      accountStatus: 'active',
      hospitalId: IDS.lnh,
      createdAt: daysFromNow(-200),
    },
    {
      id: IDS.pending,
      email: 'pending@bloodlink.demo',
      passwordDigest: mockDigest('Pending@123'),
      role: 'hospital',
      fullName: 'Omar Sheikh',
      phone: '03009887766',
      accountStatus: 'active',
      hospitalId: IDS.creek,
      createdAt: daysFromNow(-4),
    },
    {
      id: IDS.admin,
      email: 'admin@bloodlink.demo',
      passwordDigest: mockDigest('Admin@123'),
      role: 'admin',
      fullName: 'Admin Desk',
      phone: '03005550000',
      accountStatus: 'active',
      createdAt: daysFromNow(-220),
    },
  ]

  const donors = [
    donorProfile('64f0cc000000000000000001', IDS.sara, 'O+', 'Clifton', { contactPreference: 'in_app' }),
    donorProfile('64f0cc000000000000000002', IDS.ahmed, 'B+', 'Gulshan-e-Iqbal', { contactPreference: 'phone' }),
    donorProfile('64f0cc000000000000000003', IDS.fatima, 'A+', 'Saddar'),
    donorProfile('64f0cc000000000000000004', IDS.hassan, 'O-', 'North Nazimabad', { availability: false }),
    donorProfile('64f0cc000000000000000005', IDS.aisha, 'AB+', 'DHA Phase 6', { locationVisible: false }),
    donorProfile('64f0cc000000000000000006', IDS.bilal, 'B-', 'Korangi'),
    donorProfile('64f0cc000000000000000007', IDS.zainab, 'A-', 'PECHS'),
    donorProfile('64f0cc000000000000000008', IDS.omar, 'AB-', 'Malir'),
    donorProfile('64f0cc000000000000000009', IDS.hira, 'O+', 'DHA Phase 6'),
    donorProfile('64f0cc00000000000000000a', IDS.sana, 'O-', 'Saddar'),
    donorProfile('64f0cc00000000000000000b', IDS.imran, 'B-', 'PECHS'),
    donorProfile('64f0cc00000000000000000c', IDS.nida, 'A+', 'Landhi', { availability: false, locationVisible: false }),
  ]

  const hospitals = [
    {
      id: IDS.lnh,
      staffUserIds: [IDS.hina],
      name: 'Liaquat National Hospital',
      phone: '03007654321',
      address: 'National Stadium Road, Karachi',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      approvalStatus: 'approved',
      licenseNumber: 'SHC-KHI-1042',
    },
    {
      id: IDS.creek,
      staffUserIds: [IDS.pending],
      name: 'Creek Care Hospital',
      phone: '03009887766',
      address: 'Korangi Creek Road, Karachi',
      city: 'Karachi',
      area: 'Korangi',
      location: point('Karachi', 'Korangi'),
      approvalStatus: 'pending',
      licenseNumber: 'SHC-KHI-2281',
    },
  ]

  const requests = [
    {
      id: '64f0dd000000000000000001',
      hospitalId: IDS.lnh,
      bloodGroup: 'O+',
      units: 3,
      urgency: 'urgent',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Synthetic emergency-ward request. No patient identifier is stored.',
      status: 'open',
      expiresAt: daysFromNow(2),
      createdAt: daysFromNow(-1),
      updatedAt: daysFromNow(-1),
      statusHistory: history([
        { status: 'open', days: -1, actorRole: 'hospital', note: 'Request published by the hospital.' },
      ]),
    },
    {
      id: '64f0dd000000000000000002',
      hospitalId: IDS.lnh,
      bloodGroup: 'B+',
      units: 2,
      urgency: 'critical',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Synthetic critical request awaiting hospital verification of the donor response.',
      status: 'matched',
      expiresAt: daysFromNow(1),
      createdAt: daysFromNow(-2),
      updatedAt: daysFromNow(-1),
      statusHistory: history([
        { status: 'open', days: -2, actorRole: 'hospital', note: 'Request published by the hospital.' },
        { status: 'matched', days: -1, actorRole: 'system', note: 'A donor accepted. This is not a medical clearance.' },
      ]),
    },
    {
      id: '64f0dd000000000000000003',
      hospitalId: IDS.lnh,
      bloodGroup: 'A+',
      units: 2,
      urgency: 'urgent',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Closed after the hospital recorded an externally verified donation.',
      status: 'fulfilled',
      expiresAt: daysFromNow(3),
      createdAt: daysFromNow(-12),
      updatedAt: daysFromNow(-8),
      statusHistory: history([
        { status: 'open', days: -12, actorRole: 'hospital', note: 'Request published by the hospital.' },
        { status: 'matched', days: -11, actorRole: 'system', note: 'A donor accepted.' },
        { status: 'fulfilled', days: -8, actorRole: 'hospital', note: 'Hospital recorded fulfillment after external verification.' },
      ]),
    },
    {
      id: '64f0dd000000000000000004',
      hospitalId: IDS.lnh,
      bloodGroup: 'AB+',
      units: 1,
      urgency: 'routine',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Cancelled by the hospital before fulfillment.',
      status: 'cancelled',
      expiresAt: daysFromNow(4),
      createdAt: daysFromNow(-6),
      updatedAt: daysFromNow(-5),
      statusHistory: history([
        { status: 'open', days: -6, actorRole: 'hospital', note: 'Request published by the hospital.' },
        { status: 'cancelled', days: -5, actorRole: 'hospital', note: 'The ward no longer needs this request.' },
      ]),
    },
    {
      id: '64f0dd000000000000000005',
      hospitalId: IDS.lnh,
      bloodGroup: 'O-',
      units: 2,
      urgency: 'urgent',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Stored as open, but the deadline has passed. Discovery must treat it as expired.',
      status: 'open',
      expiresAt: daysFromNow(-2),
      createdAt: daysFromNow(-5),
      updatedAt: daysFromNow(-5),
      statusHistory: history([
        { status: 'open', days: -5, actorRole: 'hospital', note: 'Request published by the hospital.' },
      ]),
    },
    {
      id: '64f0dd000000000000000006',
      hospitalId: IDS.lnh,
      bloodGroup: 'A-',
      units: 1,
      urgency: 'routine',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Draft only. Donors cannot see this request.',
      status: 'draft',
      expiresAt: daysFromNow(4),
      createdAt: daysFromNow(-0.4),
      updatedAt: daysFromNow(-0.4),
      statusHistory: history([
        { status: 'draft', days: -0.4, actorRole: 'hospital', note: 'Saved as a draft.' },
      ]),
    },
    {
      id: '64f0dd000000000000000007',
      hospitalId: IDS.lnh,
      bloodGroup: 'B-',
      units: 2,
      urgency: 'routine',
      city: 'Karachi',
      area: 'Korangi',
      location: point('Karachi', 'Korangi'),
      notes: 'Synthetic community-camp request in Korangi.',
      status: 'open',
      expiresAt: daysFromNow(6),
      createdAt: daysFromNow(-3),
      updatedAt: daysFromNow(-2),
      statusHistory: history([
        { status: 'open', days: -3, actorRole: 'hospital', note: 'Request published by the hospital.' },
      ]),
    },
    {
      id: '64f0dd000000000000000008',
      hospitalId: IDS.lnh,
      bloodGroup: 'AB+',
      units: 1,
      urgency: 'urgent',
      city: 'Karachi',
      area: 'Liaquatabad',
      location: point('Karachi', 'Liaquatabad'),
      notes: 'Open request used to show an empty match list when consent or availability excludes donors.',
      status: 'open',
      expiresAt: daysFromNow(3),
      createdAt: daysFromNow(-1),
      updatedAt: daysFromNow(-1),
      statusHistory: history([
        { status: 'open', days: -1, actorRole: 'hospital', note: 'Request published by the hospital.' },
      ]),
    },
    {
      id: '64f0dd000000000000000009',
      hospitalId: IDS.lnh,
      bloodGroup: 'O+',
      units: 1,
      urgency: 'routine',
      city: 'Karachi',
      area: 'Clifton',
      location: point('Karachi', 'Clifton'),
      notes: 'Earlier fulfilled request kept for donation history.',
      status: 'fulfilled',
      expiresAt: daysFromNow(-10),
      createdAt: daysFromNow(-21),
      updatedAt: daysFromNow(-18),
      statusHistory: history([
        { status: 'open', days: -21, actorRole: 'hospital', note: 'Request published by the hospital.' },
        { status: 'matched', days: -20, actorRole: 'system', note: 'A donor accepted.' },
        { status: 'fulfilled', days: -18, actorRole: 'hospital', note: 'Hospital recorded fulfillment after external verification.' },
      ]),
    },
    {
      id: '64f0dd00000000000000000a',
      hospitalId: IDS.creek,
      bloodGroup: 'B+',
      units: 1,
      urgency: 'urgent',
      city: 'Karachi',
      area: 'Korangi',
      location: point('Karachi', 'Korangi'),
      notes: 'Draft from a hospital that is still waiting for approval.',
      status: 'draft',
      expiresAt: daysFromNow(5),
      createdAt: daysFromNow(-1),
      updatedAt: daysFromNow(-1),
      statusHistory: history([
        { status: 'draft', days: -1, actorRole: 'hospital', note: 'Saved as a draft. Publishing is blocked until approval.' },
      ]),
    },
  ]

  const responses = [
    {
      id: '64f0ee000000000000000001',
      requestId: '64f0dd000000000000000002',
      donorId: '64f0cc000000000000000002',
      status: 'accepted',
      respondedAt: daysFromNow(-1),
      updatedAt: daysFromNow(-1),
    },
    {
      id: '64f0ee000000000000000002',
      requestId: '64f0dd000000000000000003',
      donorId: '64f0cc000000000000000003',
      status: 'confirmed',
      respondedAt: daysFromNow(-11),
      updatedAt: daysFromNow(-8),
    },
    {
      id: '64f0ee000000000000000003',
      requestId: '64f0dd000000000000000007',
      donorId: '64f0cc00000000000000000b',
      status: 'declined',
      respondedAt: daysFromNow(-2),
      updatedAt: daysFromNow(-2),
    },
    {
      id: '64f0ee000000000000000004',
      requestId: '64f0dd000000000000000009',
      donorId: '64f0cc000000000000000001',
      status: 'confirmed',
      respondedAt: daysFromNow(-20),
      updatedAt: daysFromNow(-18),
    },
  ]

  const donations = [
    {
      id: '64f0ff000000000000000001',
      donorId: '64f0cc000000000000000003',
      requestId: '64f0dd000000000000000003',
      units: 2,
      bloodGroup: 'A+',
      confirmedAt: daysFromNow(-8),
      recordedBy: 'Dr. Hina Qureshi',
    },
    {
      id: '64f0ff000000000000000002',
      donorId: '64f0cc000000000000000001',
      requestId: '64f0dd000000000000000009',
      units: 1,
      bloodGroup: 'O+',
      confirmedAt: daysFromNow(-18),
      recordedBy: 'Dr. Hina Qureshi',
    },
  ]

  const notifications = [
    {
      id: '64f0ab000000000000000001',
      recipientUserId: IDS.sara,
      type: 'request_published',
      message: 'A new O+ request is open in Liaquatabad, Karachi. This is a potential request, not a medical instruction.',
      entityType: 'bloodRequest',
      entityId: '64f0dd000000000000000001',
      isRead: false,
      createdAt: daysFromNow(-1),
    },
    {
      id: '64f0ab000000000000000002',
      recipientUserId: IDS.sara,
      type: 'request_closed',
      message: 'Liaquat National Hospital recorded a confirmed donation for an earlier O+ request. This is not a medical certificate.',
      entityType: 'donation',
      entityId: '64f0ff000000000000000002',
      isRead: true,
      createdAt: daysFromNow(-18),
    },
    {
      id: '64f0ab000000000000000003',
      recipientUserId: IDS.hina,
      type: 'donor_response',
      message: 'Ahmed R. accepted the B+ request. Review the response and verify eligibility outside BloodLink before fulfillment.',
      entityType: 'bloodRequest',
      entityId: '64f0dd000000000000000002',
      isRead: false,
      createdAt: daysFromNow(-1),
    },
    {
      id: '64f0ab000000000000000004',
      recipientUserId: IDS.hina,
      type: 'request_closed',
      message: 'The A+ request was marked fulfilled after external verification.',
      entityType: 'bloodRequest',
      entityId: '64f0dd000000000000000003',
      isRead: true,
      createdAt: daysFromNow(-8),
    },
    {
      id: '64f0ab000000000000000005',
      recipientUserId: IDS.pending,
      type: 'account_status',
      message: 'Creek Care Hospital is waiting for administrator approval. You can edit the profile and save drafts, but you cannot publish an active request yet.',
      entityType: 'hospital',
      entityId: IDS.creek,
      isRead: false,
      createdAt: daysFromNow(-4),
    },
    {
      id: '64f0ab000000000000000006',
      recipientUserId: IDS.admin,
      type: 'account_status',
      message: 'Creek Care Hospital is waiting for approval.',
      entityType: 'hospital',
      entityId: IDS.creek,
      isRead: false,
      createdAt: daysFromNow(-4),
    },
    {
      id: '64f0ab000000000000000007',
      recipientUserId: IDS.imran,
      type: 'request_published',
      message: 'A new B- request is open in Korangi, Karachi.',
      entityType: 'bloodRequest',
      entityId: '64f0dd000000000000000007',
      isRead: true,
      createdAt: daysFromNow(-3),
    },
  ]

  return {
    version: 1,
    users,
    donors,
    hospitals,
    requests,
    responses,
    donations,
    notifications,
  }
}
