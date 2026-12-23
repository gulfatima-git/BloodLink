import { isBloodGroup } from '@/constants/bloodGroups'
import { ROLES } from '@/constants/roles'
import { effectiveRequestStatus } from '@/constants/requestStatus'
import { isUrgency } from '@/constants/urgency'
import {
  addStatus,
  donorByUserId,
  findPotentialMatches,
  hospitalForUser,
  notifyMatchingDonors,
  presentRequest,
  presentResponse,
  presentUser,
  pushNotification,
  requireUser,
  userById,
} from '@/mocks/helpers'
import { delay, ok } from '@/mocks/latency'
import { readDb, resetDb, updateDb } from '@/mocks/store'
import { apiError } from '@/utils/errors'
import { createId } from '@/utils/ids'
import { paginate } from '@/utils/pagination'
import { mockDigest, passwordMatches } from '@/utils/password'
import { isGeoPoint } from '@/utils/validators'
import { DEMO_ACCOUNTS } from '@/mocks/credentials'
import { clearSession } from '@/utils/session'

function assertRequestInput(input, publishing) {
  const errors = {}
  if (!isBloodGroup(input.bloodGroup)) errors.bloodGroup = 'Select a valid blood group.'
  const units = Number(input.units)
  if (!Number.isInteger(units) || units <= 0 || units > 20) errors.units = 'Units must be a whole number from 1 to 20.'
  if (!isUrgency(input.urgency)) errors.urgency = 'Select a valid urgency.'
  if (!input.city || !input.area) errors.area = 'City and area are required.'
  if (!isGeoPoint(input.location)) errors.location = 'Location must be a GeoJSON Point in [longitude, latitude] order.'
  if (!input.expiresAt || Number.isNaN(new Date(input.expiresAt).getTime())) {
    errors.expiresAt = 'A valid expiry is required.'
  } else if (publishing && new Date(input.expiresAt).getTime() <= Date.now()) {
    errors.expiresAt = 'Expiry must be in the future.'
  }
  if (input.notes && String(input.notes).length > 300) errors.notes = 'Note must be 300 characters or fewer.'
  if (Object.keys(errors).length) throw apiError(422, 'The request could not be saved.', errors)
  return { ...input, units }
}

function canHospitalPublish(hospital) {
  return hospital?.approvalStatus === 'approved'
}

function requestOrThrow(db, requestId) {
  const request = db.requests.find((item) => item.id === requestId)
  if (!request) throw apiError(404, 'That blood request was not found.')
  return request
}

function assertCanReadRequest(db, user, request) {
  if (user.role === ROLES.ADMIN) return
  if (user.role === ROLES.HOSPITAL) {
    if (request.hospitalId !== user.hospitalId) throw apiError(403, 'You can only open requests for your hospital.')
    return
  }
  if (user.role === ROLES.DONOR) {
    const donor = donorByUserId(db, user.id)
    const responded = db.responses.some((item) => item.requestId === request.id && item.donorId === donor?.id)
    const visibleStatus = effectiveRequestStatus(request)
    const sameGroup = donor && donor.bloodGroup === request.bloodGroup && visibleStatus !== 'draft'
    if (!sameGroup && !responded) throw apiError(403, 'This request is not available to your account.')
    return
  }
  throw apiError(403, 'You do not have permission to open this request.')
}

function filterRequests(db, user, params) {
  let rows = db.requests.map((request) => presentRequest(db, request, user))
  if (user.role === ROLES.HOSPITAL) {
    rows = rows.filter((request) => request.hospitalId === user.hospitalId)
  } else if (user.role === ROLES.DONOR) {
    const donor = donorByUserId(db, user.id)
    rows = rows.filter((request) => request.bloodGroup === donor?.bloodGroup && request.status !== 'draft')
  }
  if (params.bloodGroup) rows = rows.filter((request) => request.bloodGroup === params.bloodGroup)
  if (params.urgency) rows = rows.filter((request) => request.urgency === params.urgency)
  if (params.status) {
    const wanted = String(params.status)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    if (wanted.includes('active')) {
      rows = rows.filter((request) => request.status === 'open' || request.status === 'matched')
    } else if (wanted.length) {
      rows = rows.filter((request) => wanted.includes(request.status))
    }
  }
  if (params.q) {
    const needle = String(params.q).trim().toLowerCase()
    rows = rows.filter((request) =>
      [request.hospitalName, request.area, request.city, request.bloodGroup, request.notes, request.urgency, request.status]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }
  rows.sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
  return rows
}

export async function login({ email, password }) {
  await delay()
  const db = readDb()
  const user = db.users.find((item) => item.email.toLowerCase() === String(email || '').trim().toLowerCase())
  if (!user || !passwordMatches(password || '', user.passwordDigest)) {
    throw apiError(401, 'Email or password is incorrect.')
  }
  if (user.accountStatus === 'suspended') {
    throw apiError(403, 'This account is suspended. An administrator must restore it before you can sign in.')
  }
  return ok({ token: `mock.${user.id}`, user: presentUser(db, user) })
}

export async function register(payload) {
  await delay()
  const email = String(payload.email || '').trim().toLowerCase()
  let createdUserId = ''
  updateDb((db) => {
    if (db.users.some((item) => item.email.toLowerCase() === email)) {
      throw apiError(409, 'An account with this email already exists.')
    }
    const userId = createId()
    createdUserId = userId
    const createdAt = new Date().toISOString()
    if (payload.role === ROLES.DONOR) {
      db.users.push({
        id: userId,
        email,
        passwordDigest: mockDigest(payload.password),
        role: ROLES.DONOR,
        fullName: payload.fullName.trim(),
        phone: payload.phone,
        accountStatus: 'active',
        createdAt,
      })
      db.donors.push({
        id: createId(),
        userId,
        bloodGroup: payload.bloodGroup,
        availability: Boolean(payload.availability),
        locationVisible: Boolean(payload.locationVisible),
        city: payload.city,
        area: payload.area,
        location: payload.location,
        contactPreference: payload.contactPreference,
        consentUpdatedAt: createdAt,
      })
      pushNotification(db, {
        recipientUserId: userId,
        type: 'account_status',
        message: 'Your donor profile is ready. Turn on availability and location visibility when you want hospitals to discover you.',
        entityType: 'donor',
        entityId: userId,
      })
      return
    }
    if (payload.role === ROLES.HOSPITAL) {
      const hospitalId = createId()
      db.users.push({
        id: userId,
        email,
        passwordDigest: mockDigest(payload.password),
        role: ROLES.HOSPITAL,
        fullName: payload.fullName.trim(),
        phone: payload.phone,
        accountStatus: 'active',
        hospitalId,
        createdAt,
      })
      db.hospitals.push({
        id: hospitalId,
        staffUserIds: [userId],
        name: payload.hospitalName.trim(),
        phone: payload.phone,
        address: payload.address.trim(),
        city: payload.city,
        area: payload.area,
        location: payload.location,
        approvalStatus: 'pending',
        licenseNumber: payload.licenseNumber.trim(),
      })
      pushNotification(db, {
        recipientUserId: userId,
        type: 'account_status',
        message: `${payload.hospitalName.trim()} is waiting for administrator approval. You can save drafts, but you cannot publish an active request yet.`,
        entityType: 'hospital',
        entityId: hospitalId,
      })
      return
    }
    throw apiError(422, 'Choose a donor or hospital account.')
  })
  const db = readDb()
  const user = db.users.find((item) => item.id === createdUserId)
  return ok({ token: `mock.${user.id}`, user: presentUser(db, user) }, null, 'Account created.')
}

export async function getMe() {
  await delay(120)
  const db = readDb()
  const user = requireUser(db)
  return ok(presentUser(db, user))
}

export async function logout() {
  await delay(80)
  return ok({ loggedOut: true })
}

export async function getMyProfile() {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.DONOR])
  return ok(presentUser(db, user))
}

export async function updateMyProfile(payload) {
  await delay()
  const sessionUser = requireUser(readDb(), [ROLES.DONOR])
  updateDb((db) => {
    const user = requireUser(db, [ROLES.DONOR])
    const donor = donorByUserId(db, user.id)
    if (!donor) throw apiError(404, 'Donor profile was not found.')
    if (!isBloodGroup(payload.bloodGroup)) throw apiError(422, 'Select a valid blood group.', { bloodGroup: 'Select a valid blood group.' })
    if (!isGeoPoint(payload.location)) throw apiError(422, 'Location must be a GeoJSON Point.', { location: 'Choose an approximate location.' })
    user.fullName = payload.fullName.trim()
    user.phone = payload.phone
    const consentChanged =
      donor.availability !== Boolean(payload.availability) || donor.locationVisible !== Boolean(payload.locationVisible)
    donor.bloodGroup = payload.bloodGroup
    donor.availability = Boolean(payload.availability)
    donor.locationVisible = Boolean(payload.locationVisible)
    donor.city = payload.city
    donor.area = payload.area
    donor.location = payload.location
    donor.contactPreference = payload.contactPreference
    if (consentChanged) donor.consentUpdatedAt = new Date().toISOString()
    const stored = db.users.find((item) => item.id === user.id)
    stored.fullName = user.fullName
    stored.phone = user.phone
  })
  const db = readDb()
  return ok(presentUser(db, db.users.find((item) => item.id === sessionUser.id)), null, 'Profile saved.')
}

export async function getMyHospital() {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.HOSPITAL])
  return ok(presentUser(db, user))
}

export async function updateMyHospital(payload) {
  await delay()
  const sessionUser = requireUser(readDb(), [ROLES.HOSPITAL])
  updateDb((db) => {
    const user = requireUser(db, [ROLES.HOSPITAL])
    const hospital = hospitalForUser(db, user)
    if (!hospital) throw apiError(404, 'Hospital profile was not found.')
    if (!isGeoPoint(payload.location)) throw apiError(422, 'Location must be a GeoJSON Point.', { location: 'Choose an approximate location.' })
    const storedUser = db.users.find((item) => item.id === user.id)
    storedUser.fullName = payload.fullName.trim()
    storedUser.phone = payload.phone
    hospital.name = payload.hospitalName.trim()
    hospital.phone = payload.phone
    hospital.address = payload.address.trim()
    hospital.city = payload.city
    hospital.area = payload.area
    hospital.location = payload.location
    hospital.licenseNumber = payload.licenseNumber.trim()
  })
  const db = readDb()
  return ok(presentUser(db, db.users.find((item) => item.id === sessionUser.id)), null, 'Hospital profile saved.')
}

export async function listRequests(params = {}) {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.DONOR, ROLES.HOSPITAL, ROLES.ADMIN])
  const rows = filterRequests(db, user, params)
  const page = paginate(rows, params)
  return ok(page.data, page.meta)
}

export async function getRequest(requestId) {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.DONOR, ROLES.HOSPITAL, ROLES.ADMIN])
  const request = requestOrThrow(db, requestId)
  assertCanReadRequest(db, user, request)
  return ok(presentRequest(db, request, user))
}

export async function createRequest(payload) {
  await delay()
  const status = payload.status === 'open' ? 'open' : 'draft'
  const input = assertRequestInput(payload, status === 'open')
  let createdId = ''
  updateDb((db) => {
    const user = requireUser(db, [ROLES.HOSPITAL])
    const hospital = hospitalForUser(db, user)
    if (!hospital) throw apiError(404, 'Hospital profile was not found.')
    if (status === 'open' && !canHospitalPublish(hospital)) {
      throw apiError(403, 'An administrator must approve this hospital before it can publish an active request.')
    }
    const request = {
      id: createId(),
      hospitalId: hospital.id,
      bloodGroup: input.bloodGroup,
      units: input.units,
      urgency: input.urgency,
      city: input.city,
      area: input.area,
      location: input.location,
      notes: (input.notes || '').trim(),
      status,
      expiresAt: new Date(input.expiresAt).toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      statusHistory: [],
    }
    addStatus(request, status, status === 'open' ? 'Request published by the hospital.' : 'Saved as a draft.', 'hospital')
    db.requests.unshift(request)
    createdId = request.id
    if (status === 'open') notifyMatchingDonors(db, request)
  })
  const db = readDb()
  return ok(presentRequest(db, db.requests.find((item) => item.id === createdId)), null, status === 'open' ? 'Request published.' : 'Draft saved.')
}

export async function updateRequest(requestId, payload) {
  await delay()
  updateDb((db) => {
    const user = requireUser(db, [ROLES.HOSPITAL, ROLES.ADMIN])
    const request = requestOrThrow(db, requestId)
    if (user.role === ROLES.HOSPITAL && request.hospitalId !== user.hospitalId) {
      throw apiError(403, 'You can only update your own requests.')
    }
    const current = effectiveRequestStatus(request)
    if (payload.status === 'cancelled') {
      cancelInside(db, user, request, payload.note)
      return
    }
    if (payload.status === 'open' && request.status === 'draft') {
      const hospital = db.hospitals.find((item) => item.id === request.hospitalId)
      if (!canHospitalPublish(hospital)) {
        throw apiError(403, 'An administrator must approve this hospital before it can publish an active request.')
      }
      const input = assertRequestInput({ ...request, ...payload, status: 'open' }, true)
      applyEditableFields(request, input, true)
      addStatus(request, 'open', 'Request published by the hospital.', 'hospital')
      notifyMatchingDonors(db, request)
      return
    }
    if (current !== 'draft' && current !== 'open') {
      throw apiError(422, 'Only draft and open requests can be edited.')
    }
    const input = assertRequestInput({ ...request, ...payload }, current === 'open' || payload.status === 'open')
    if (request.status === 'open' && input.bloodGroup !== request.bloodGroup) {
      throw apiError(422, 'Blood group cannot change after a request is published.', { bloodGroup: 'Blood group is locked after publishing.' })
    }
    applyEditableFields(request, input, request.status === 'draft')
    request.updatedAt = new Date().toISOString()
  })
  const db = readDb()
  return ok(presentRequest(db, db.requests.find((item) => item.id === requestId)), null, 'Request updated.')
}

function applyEditableFields(request, input, allowBloodGroup) {
  if (allowBloodGroup) request.bloodGroup = input.bloodGroup
  request.units = input.units
  request.urgency = input.urgency
  request.city = input.city
  request.area = input.area
  request.location = input.location
  request.notes = (input.notes || '').trim()
  request.expiresAt = new Date(input.expiresAt).toISOString()
}

function cancelInside(db, user, request, note) {
  const current = effectiveRequestStatus(request)
  if (current === 'fulfilled') throw apiError(422, 'A fulfilled request cannot be cancelled.')
  if (current === 'expired') throw apiError(422, 'An expired request cannot be cancelled.')
  if (current === 'cancelled') throw apiError(409, 'This request is already cancelled.')
  const reason = String(note || '').trim()
  if (reason.length < 3) throw apiError(422, 'Add a short reason for the cancellation.', { note: 'Enter a cancellation reason.' })
  addStatus(request, 'cancelled', reason, user.role === ROLES.ADMIN ? 'admin' : 'hospital')
  db.responses
    .filter((item) => item.requestId === request.id && (item.status === 'accepted' || item.status === 'confirmed'))
    .forEach((item) => {
      const donor = db.donors.find((row) => row.id === item.donorId)
      if (!donor) return
      pushNotification(db, {
        recipientUserId: donor.userId,
        type: 'request_cancelled',
        message: 'A request you responded to was cancelled by the hospital.',
        entityType: 'bloodRequest',
        entityId: request.id,
      })
    })
}

export async function cancelRequest(requestId, note) {
  return updateRequest(requestId, { status: 'cancelled', note })
}

export async function getMatches(requestId, radiusKm = 15, params = {}) {
  await delay()
  const radius = Number(radiusKm)
  if (!Number.isFinite(radius) || radius <= 0 || radius > 100) {
    throw apiError(400, 'radiusKm must be a number greater than 0 and at most 100.')
  }
  const db = readDb()
  const user = requireUser(db, [ROLES.HOSPITAL, ROLES.ADMIN])
  const request = requestOrThrow(db, requestId)
  if (user.role === ROLES.HOSPITAL && request.hospitalId !== user.hospitalId) {
    throw apiError(403, 'You can only discover donors for your own requests.')
  }
  if (!request.location?.coordinates) throw apiError(422, 'This request has no location, so discovery cannot run.')
  const status = effectiveRequestStatus(request)
  const matches = findPotentialMatches(db, request, radius)
  const page = paginate(matches, { page: params.page || 1, limit: params.limit || 10 })
  const counts = new Map()
  if (user.role === ROLES.ADMIN) {
    for (const match of matches) {
      const fromKm = Math.min(Math.floor(match.distanceKm / 5), Math.ceil(radius / 5) - 1) * 5
      counts.set(fromKm, (counts.get(fromKm) ?? 0) + 1)
    }
  }
  return ok(page.data, {
    ...page.meta,
    ...(user.role === ROLES.ADMIN && {
      distanceBands: [...counts].sort(([a], [b]) => a - b).map(([fromKm, count]) => ({ fromKm, toKm: Math.min(fromKm + 5, radius), count })),
    }),
    radiusKm: radius,
    requestStatus: status,
    disclaimer: 'Potential matches only. BloodLink does not medically approve a donor.',
  })
}

export async function listResponses(requestId) {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.HOSPITAL, ROLES.ADMIN])
  const request = requestOrThrow(db, requestId)
  if (user.role === ROLES.HOSPITAL && request.hospitalId !== user.hospitalId) {
    throw apiError(403, 'You can only review responses for your own requests.')
  }
  const rows = db.responses
    .filter((item) => item.requestId === requestId)
    .map((item) => presentResponse(db, item))
    .sort((left, right) => new Date(right.respondedAt) - new Date(left.respondedAt))
  return ok(rows)
}

export async function listMyResponses(params = {}) {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.DONOR])
  const donor = donorByUserId(db, user.id)
  let rows = db.responses.filter((item) => item.donorId === donor?.id).map((item) => presentResponse(db, item))
  if (params.status) rows = rows.filter((item) => item.status === params.status)
  rows.sort((left, right) => new Date(right.updatedAt) - new Date(left.updatedAt))
  const page = paginate(rows, params)
  return ok(page.data, page.meta)
}

export async function submitResponse(requestId, payload) {
  await delay()
  const nextStatus = payload?.status
  if (!['accepted', 'declined', 'withdrawn'].includes(nextStatus)) {
    throw apiError(422, 'Response status must be accepted, declined, or withdrawn.')
  }
  updateDb((db) => {
    const user = requireUser(db, [ROLES.DONOR])
    const donor = donorByUserId(db, user.id)
    const request = requestOrThrow(db, requestId)
    if (!donor || donor.bloodGroup !== request.bloodGroup) {
      throw apiError(422, 'You can only respond to requests for your blood group.')
    }
    const status = effectiveRequestStatus(request)
    if (status === 'draft') throw apiError(403, 'This request is not open for responses.')
    if (status === 'fulfilled' || status === 'cancelled' || status === 'expired') {
      throw apiError(422, `You cannot respond because this request is ${status}.`)
    }
    const existing = db.responses.find((item) => item.requestId === request.id && item.donorId === donor.id)
    if (existing && existing.status === nextStatus) {
      throw apiError(409, 'You already have this response on the request.')
    }
    if (existing?.status === 'confirmed') {
      throw apiError(422, 'A confirmed donation response cannot be changed here.')
    }
    if (nextStatus === 'withdrawn' && existing?.status !== 'accepted') {
      throw apiError(422, 'You can withdraw only an accepted response.')
    }
    if (nextStatus === 'declined' && existing?.status === 'accepted') {
      throw apiError(422, 'Withdraw the accepted response before declining.')
    }
    const timestamp = new Date().toISOString()
    if (!existing) {
      db.responses.push({
        id: createId(),
        requestId: request.id,
        donorId: donor.id,
        status: nextStatus,
        respondedAt: timestamp,
        updatedAt: timestamp,
      })
    } else {
      existing.status = nextStatus
      existing.updatedAt = timestamp
    }
    const accepted = db.responses.filter(
      (item) => item.requestId === request.id && (item.status === 'accepted' || item.status === 'confirmed'),
    )
    if (nextStatus === 'accepted' && request.status === 'open') {
      addStatus(request, 'matched', 'A donor accepted. This is not a medical clearance.', 'system')
    }
    if (request.status === 'matched' && accepted.length === 0) {
      addStatus(request, 'open', 'The accepted response was withdrawn. The request is open again.', 'system')
    }
    const hospital = db.hospitals.find((item) => item.id === request.hospitalId)
    const staffId = hospital?.staffUserIds?.[0]
    if (staffId) {
      pushNotification(db, {
        recipientUserId: staffId,
        type: 'donor_response',
        message: `A potential donor ${nextStatus} the ${request.bloodGroup} request in ${request.area}. Verify eligibility before any donation.`,
        entityType: 'bloodRequest',
        entityId: request.id,
      })
    }
    pushNotification(db, {
      recipientUserId: user.id,
      type: 'response_outcome',
      message:
        nextStatus === 'accepted'
          ? 'Your acceptance was recorded. The hospital still has to verify eligibility outside BloodLink.'
          : nextStatus === 'withdrawn'
            ? 'Your acceptance was withdrawn.'
            : 'Your decline was recorded.',
      entityType: 'bloodRequest',
      entityId: request.id,
    })
  })
  const db = readDb()
  const user = requireUser(db, [ROLES.DONOR])
  const donor = donorByUserId(db, user.id)
  const response = db.responses.find((item) => item.requestId === requestId && item.donorId === donor.id)
  return ok(presentResponse(db, response), null, 'Response saved.')
}

export async function listMyDonations(params = {}) {
  await delay()
  const db = readDb()
  const user = requireUser(db, [ROLES.DONOR])
  const donor = donorByUserId(db, user.id)
  const rows = db.donations
    .filter((item) => item.donorId === donor?.id)
    .map((item) => {
      const request = db.requests.find((row) => row.id === item.requestId)
      const hospital = request ? db.hospitals.find((row) => row.id === request.hospitalId) : null
      return {
        id: item.id,
        requestId: item.requestId,
        bloodGroup: item.bloodGroup,
        units: item.units,
        confirmedAt: item.confirmedAt,
        recordedBy: item.recordedBy,
        hospitalName: hospital?.name || 'Hospital',
        area: request?.area || '',
        city: request?.city || '',
        note: 'Recorded by the hospital after external verification. This is not a medical certificate.',
      }
    })
    .sort((left, right) => new Date(right.confirmedAt) - new Date(left.confirmedAt))
  const page = paginate(rows, params)
  return ok(page.data, page.meta)
}

export async function fulfillRequest(requestId, payload) {
  await delay()
  updateDb((db) => {
    const user = requireUser(db, [ROLES.HOSPITAL])
    const request = requestOrThrow(db, requestId)
    if (request.hospitalId !== user.hospitalId) throw apiError(403, 'You can only fulfill your own requests.')
    const status = effectiveRequestStatus(request)
    if (status === 'expired') throw apiError(422, 'An expired request cannot be fulfilled.')
    if (status === 'cancelled' || status === 'draft') throw apiError(422, 'This request cannot be fulfilled from its current status.')
    if (status === 'fulfilled' || db.donations.some((item) => item.requestId === request.id)) {
      throw apiError(409, 'This request is already fulfilled.')
    }
    const response = db.responses.find((item) => item.id === payload.responseId && item.requestId === request.id)
    if (!response || response.status !== 'accepted') {
      throw apiError(422, 'Choose an accepted donor response before recording fulfillment.')
    }
    const donor = db.donors.find((item) => item.id === response.donorId)
    const note = String(payload.note || '').trim() || 'Hospital recorded fulfillment after external verification.'
    response.status = 'confirmed'
    response.updatedAt = new Date().toISOString()
    db.donations.push({
      id: createId(),
      donorId: response.donorId,
      requestId: request.id,
      units: request.units,
      bloodGroup: request.bloodGroup,
      confirmedAt: new Date().toISOString(),
      recordedBy: user.fullName,
    })
    addStatus(request, 'fulfilled', note, 'hospital')
    if (donor) {
      pushNotification(db, {
        recipientUserId: donor.userId,
        type: 'request_closed',
        message: `${userById(db, user.id)?.fullName || 'The hospital'} recorded a confirmed donation. This is not a medical certificate, and BloodLink did not approve clinical eligibility.`,
        entityType: 'bloodRequest',
        entityId: request.id,
      })
    }
    db.responses
      .filter((item) => item.requestId === request.id && item.id !== response.id && item.status === 'accepted')
      .forEach((item) => {
        const other = db.donors.find((row) => row.id === item.donorId)
        if (!other) return
        pushNotification(db, {
          recipientUserId: other.userId,
          type: 'request_closed',
          message: 'This request was fulfilled with another potential donor after hospital verification.',
          entityType: 'bloodRequest',
          entityId: request.id,
        })
      })
  })
  const db = readDb()
  return ok(presentRequest(db, db.requests.find((item) => item.id === requestId)), null, 'Fulfillment recorded.')
}

export async function listNotifications(params = {}) {
  await delay(160)
  const db = readDb()
  const user = requireUser(db)
  let rows = db.notifications.filter((item) => item.recipientUserId === user.id)
  if (params.unreadOnly === true || params.unreadOnly === 'true') rows = rows.filter((item) => !item.isRead)
  rows = rows
    .map((item) => ({
      id: item.id,
      type: item.type,
      message: item.message,
      isRead: item.isRead,
      createdAt: item.createdAt,
      entityType: item.entityType,
      entityId: item.entityId,
    }))
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
  const page = paginate(rows, { page: params.page || 1, limit: params.limit || 8 })
  const unreadCount = db.notifications.filter((item) => item.recipientUserId === user.id && !item.isRead).length
  return ok(page.data, { ...page.meta, unreadCount })
}

export async function markNotificationRead(notificationId) {
  await delay(120)
  updateDb((db) => {
    const user = requireUser(db)
    const notification = db.notifications.find((item) => item.id === notificationId)
    if (!notification || notification.recipientUserId !== user.id) {
      throw apiError(404, 'Notification was not found.')
    }
    notification.isRead = true
  })
  return ok({ id: notificationId, isRead: true })
}

export async function getAnalytics() {
  await delay()
  const db = readDb()
  requireUser(db, [ROLES.ADMIN])
  const byStatus = {}
  const byGroup = {}
  db.requests.forEach((request) => {
    const status = effectiveRequestStatus(request)
    byStatus[status] = (byStatus[status] || 0) + 1
    byGroup[request.bloodGroup] = (byGroup[request.bloodGroup] || 0) + 1
  })
  const fulfilled = db.requests.filter((request) => request.status === 'fulfilled').length
  return ok({
    requestsByStatus: byStatus,
    requestsByBloodGroup: byGroup,
    fulfillmentCount: fulfilled,
    responseCount: db.responses.length,
    contractNote: 'Provisional analytics shape for Member 4. Member 1 owns the aggregation response.',
  })
}

export async function approveHospital(hospitalId) {
  await delay()
  updateDb((db) => {
    requireUser(db, [ROLES.ADMIN])
    const hospital = db.hospitals.find((item) => item.id === hospitalId)
    if (!hospital) throw apiError(404, 'Hospital was not found.')
    hospital.approvalStatus = 'approved'
    hospital.staffUserIds.forEach((userId) => {
      pushNotification(db, {
        recipientUserId: userId,
        type: 'account_status',
        message: `${hospital.name} is approved and may publish active blood requests.`,
        entityType: 'hospital',
        entityId: hospital.id,
      })
    })
  })
  return ok({ id: hospitalId, approvalStatus: 'approved' })
}

export function getDemoAccounts() {
  return DEMO_ACCOUNTS.map(({ label, role, email, password }) => ({ label, role, email, password }))
}

export async function resetDemoData() {
  await delay(100)
  resetDb()
  clearSession()
  return ok({ reset: true })
}
