import { predefinedDistanceKm } from '@/constants/areas'
import { ROLES, normalizeRole } from '@/constants/roles'
import { effectiveRequestStatus } from '@/constants/requestStatus'
import { apiError } from '@/utils/errors'
import { publicDonorName } from '@/utils/format'
import { createId } from '@/utils/ids'
import { getSession } from '@/utils/session'

export function nowIso() {
  return new Date().toISOString()
}

export function requireUser(db, allowedRoles) {
  const session = getSession()
  if (!session?.token) throw apiError(401, 'Sign in to continue.')
  const user = db.users.find((item) => item.id === session.userId)
  if (!user || session.token !== `mock.${user.id}`) {
    throw apiError(401, 'Your session is no longer valid. Sign in again.')
  }
  if (user.accountStatus === 'suspended') {
    throw apiError(403, 'This account is suspended and cannot continue.')
  }
  const role = normalizeRole(user.role)
  if (allowedRoles && !allowedRoles.includes(role)) {
    throw apiError(403, 'You do not have permission to do that.')
  }
  return { ...user, role }
}

export function donorByUserId(db, userId) {
  return db.donors.find((donor) => donor.userId === userId) || null
}

export function hospitalForUser(db, user) {
  if (!user?.hospitalId) return null
  return db.hospitals.find((hospital) => hospital.id === user.hospitalId) || null
}

export function userById(db, userId) {
  return db.users.find((user) => user.id === userId) || null
}

export function presentRequest(db, request, viewer) {
  const hospital = db.hospitals.find((item) => item.id === request.hospitalId)
  const responses = db.responses.filter((item) => item.requestId === request.id)
  const donation = db.donations.find((item) => item.requestId === request.id) || null
  let myResponse = null
  if (viewer && normalizeRole(viewer.role) === ROLES.DONOR) {
    const donor = donorByUserId(db, viewer.id)
    const response = responses.find((item) => item.donorId === donor?.id)
    myResponse = response
      ? { id: response.id, status: response.status, updatedAt: response.updatedAt }
      : null
  }
  return {
    id: request.id,
    hospitalId: request.hospitalId,
    hospitalName: hospital?.name || 'Hospital',
    hospitalApprovalStatus: hospital?.approvalStatus || 'pending',
    bloodGroup: request.bloodGroup,
    units: request.units,
    urgency: request.urgency,
    location: request.location,
    city: request.city,
    area: request.area,
    notes: request.notes || '',
    status: effectiveRequestStatus(request),
    storedStatus: request.status,
    expiresAt: request.expiresAt,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    statusHistory: request.statusHistory || [],
    responseCount: responses.length,
    acceptedCount: responses.filter((item) => item.status === 'accepted' || item.status === 'confirmed').length,
    donation: donation
      ? {
          id: donation.id,
          confirmedAt: donation.confirmedAt,
          recordedBy: donation.recordedBy,
          units: donation.units,
        }
      : null,
    myResponse,
  }
}

export function presentDonorProfile(donor) {
  if (!donor) return null
  return {
    id: donor.id,
    bloodGroup: donor.bloodGroup,
    availability: donor.availability,
    locationVisible: donor.locationVisible,
    city: donor.city,
    area: donor.area,
    location: donor.location,
    contactPreference: donor.contactPreference,
    consentUpdatedAt: donor.consentUpdatedAt,
  }
}

export function presentHospitalProfile(hospital) {
  if (!hospital) return null
  return {
    id: hospital.id,
    name: hospital.name,
    phone: hospital.phone,
    address: hospital.address,
    city: hospital.city,
    area: hospital.area,
    location: hospital.location,
    approvalStatus: hospital.approvalStatus,
    licenseNumber: hospital.licenseNumber,
  }
}

export function presentUser(db, user) {
  const role = normalizeRole(user.role)
  const base = {
    id: user.id,
    email: user.email,
    role,
    fullName: user.fullName,
    phone: user.phone || '',
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  }
  if (role === ROLES.DONOR) {
    return { ...base, donor: presentDonorProfile(donorByUserId(db, user.id)) }
  }
  if (role === ROLES.HOSPITAL) {
    return { ...base, hospital: presentHospitalProfile(hospitalForUser(db, user)) }
  }
  return base
}

export function safeMatch(db, donor, request, distanceKm) {
  const owner = userById(db, donor.userId)
  const response = db.responses.find((item) => item.requestId === request.id && item.donorId === donor.id)
  return {
    donorId: donor.id,
    displayName: publicDonorName(owner?.fullName),
    bloodGroup: donor.bloodGroup,
    city: donor.city,
    area: donor.locationVisible ? donor.area : 'Approximate area withheld',
    availability: true,
    distanceKm,
    responseStatus: response?.status || null,
    verificationLabel: 'Potential match — hospital or blood-bank verification is required',
  }
}

export function findPotentialMatches(db, request, radiusKm) {
  const status = effectiveRequestStatus(request)
  if (status === 'draft' || status === 'expired' || status === 'cancelled' || status === 'fulfilled') {
    return []
  }
  return db.donors
    .map((donor) => {
      if (donor.bloodGroup !== request.bloodGroup) return null
      if (!donor.availability || !donor.locationVisible) return null
      if (!donor.location?.coordinates) return null
      const owner = userById(db, donor.userId)
      if (!owner || owner.accountStatus === 'suspended') return null
      const distanceKm = predefinedDistanceKm(
        { city: donor.city, area: donor.area },
        { city: request.city, area: request.area },
      )
      if (distanceKm == null || distanceKm > radiusKm) return null
      return safeMatch(db, donor, request, distanceKm)
    })
    .filter(Boolean)
    .sort((left, right) => left.distanceKm - right.distanceKm)
}

export function pushNotification(db, payload) {
  db.notifications.unshift({
    id: createId(),
    isRead: false,
    createdAt: nowIso(),
    ...payload,
  })
}

export function addStatus(request, status, note, actorRole) {
  request.status = status
  request.updatedAt = nowIso()
  request.statusHistory = request.statusHistory || []
  request.statusHistory.push({
    status,
    at: request.updatedAt,
    actorRole,
    note: note || '',
  })
}

export function notifyMatchingDonors(db, request) {
  const matches = findPotentialMatches(db, request, 25)
  matches.forEach((match) => {
    const donor = db.donors.find((item) => item.id === match.donorId)
    if (!donor) return
    pushNotification(db, {
      recipientUserId: donor.userId,
      type: 'request_published',
      message: `A new ${request.bloodGroup} request is open in ${request.area}, ${request.city}. This is a potential request, not a medical instruction.`,
      entityType: 'bloodRequest',
      entityId: request.id,
    })
  })
}

export function presentResponse(db, response) {
  const donor = db.donors.find((item) => item.id === response.donorId)
  const owner = donor ? userById(db, donor.userId) : null
  const request = db.requests.find((item) => item.id === response.requestId)
  return {
    id: response.id,
    requestId: response.requestId,
    donorId: response.donorId,
    displayName: publicDonorName(owner?.fullName),
    bloodGroup: donor?.bloodGroup || request?.bloodGroup,
    city: donor?.city || '',
    area: donor?.locationVisible ? donor.area : 'Approximate area withheld',
    status: response.status,
    respondedAt: response.respondedAt,
    updatedAt: response.updatedAt,
    request: request ? presentRequest(db, request) : null,
  }
}
