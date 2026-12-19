// Mock data for the admin module (Member 4). Works on top of Member 2's mock store.
import { effectiveRequestStatus } from '@/constants/requestStatus'
import { ROLES } from '@/constants/roles'
import { requireUser, pushNotification, nowIso } from '@/mocks/helpers'
import { delay, ok } from '@/mocks/latency'
import { readDb, updateDb } from '@/mocks/store'
import { apiError } from '@/utils/errors'
import { createId } from '@/utils/ids'

const admin = (db) => requireUser(db, [ROLES.ADMIN])
function audit(db, actor, action, entityType, entityId) {
  db.auditLogs = db.auditLogs || []
  db.auditLogs.unshift({ id: createId(), actorName: actor.fullName, action, entityType, entityId, timestamp: nowIso() })
}
const count = (rows, key) => rows.reduce((a, r) => ({ ...a, [key(r)]: (a[key(r)] || 0) + 1 }), {})

// Returns the same shape as GET /admin/analytics in docs/API_CONTRACT.md.
export async function getAnalytics({ from, to } = {}) {
  await delay()
  const db = readDb()
  admin(db)
  const start = from ? new Date(from).getTime() : 0
  const end = to ? new Date(to).getTime() : Infinity
  const r = db.requests.filter((x) => {
    const t = new Date(x.createdAt).getTime()
    return t >= start && t < end
  })
  const firstMinutes = r
    .map((x) => {
      const times = db.responses.filter((s) => s.requestId === x.id).map((s) => new Date(s.respondedAt).getTime())
      return times.length ? (Math.min(...times) - new Date(x.createdAt).getTime()) / 60000 : null
    })
    .filter((m) => m !== null && m >= 0)
  const status = (x) => effectiveRequestStatus(x)
  const list = (key, name) => Object.entries(count(r, key)).map(([k, v]) => ({ [name]: k, count: v }))
  const months = {}
  r.forEach((x) => {
    const m = String(x.createdAt).slice(0, 7)
    months[m] = months[m] || { month: m, requests: 0, fulfilled: 0 }
    months[m].requests += 1
    if (x.status === 'fulfilled') months[m].fulfilled += 1
  })
  const fulfilled = r.filter((x) => x.status === 'fulfilled').length
  const withResponse = r.filter((x) => db.responses.some((s) => s.requestId === x.id && s.status === 'accepted')).length
  const published = r.filter((x) => x.status !== 'draft')
  const rate = (n) => (published.length ? n / published.length : null)
  const responses = db.responses.filter((x) => r.some((q) => q.id === x.requestId))
  return ok({
    from: from ?? null, to: to ?? null, city: null,
    summary: {
      totals: { requests: r.length, fulfilled, requestsWithAcceptedResponse: withResponse, published: published.length, responses: responses.length, requestsWithTimedResponse: firstMinutes.length },
      responseRate: rate(withResponse), fulfillmentRate: rate(fulfilled),
      avgResponsesPerRequest: published.length ? responses.length / published.length : null,
      avgFirstResponseMinutes: firstMinutes.length ? Math.round(firstMinutes.reduce((a, b) => a + b, 0) / firstMinutes.length) : null,
    },
    byBloodGroup: list((x) => x.bloodGroup, 'bloodGroup'),
    byCity: list((x) => x.city || 'Unknown', 'city'),
    byUrgency: list((x) => x.urgency, 'urgency'),
    byStatus: list(status, 'status'),
    monthlyTrend: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
  })
}

export async function listHospitals() {
  await delay()
  const db = readDb()
  admin(db)
  return ok(db.hospitals.map(({ id, name, city, area, approvalStatus, licenseNumber }) => ({ id, name, city, area, approvalStatus, licenseNumber })))
}

export async function approveHospital(id) {
  await delay()
  updateDb((db) => {
    const actor = admin(db)
    const h = db.hospitals.find((x) => x.id === id)
    if (!h) throw apiError(404, 'Hospital was not found.')
    h.approvalStatus = 'approved'
    h.staffUserIds.forEach((u) => pushNotification(db, { recipientUserId: u, type: 'account_status', message: `${h.name} is approved and may publish active blood requests.`, entityType: 'hospital', entityId: id }))
    audit(db, actor, 'Approved hospital', 'hospital', id)
  })
  return ok({ id, approvalStatus: 'approved' })
}

export async function rejectHospital(id) {
  await delay()
  updateDb((db) => {
    const actor = admin(db)
    const hospital = db.hospitals.find((x) => x.id === id)
    if (!hospital) throw apiError(404, 'Hospital was not found.')
    if (hospital.approvalStatus === 'rejected') return
    if (hospital.approvalStatus !== 'pending') throw apiError(409, 'Hospital cannot be rejected.')
    hospital.approvalStatus = 'rejected'
    for (const user of db.users) {
      if (hospital.staffUserIds.includes(user.id) && user.role === 'hospital' && user.accountStatus === 'pending') {
        user.accountStatus = 'suspended'
      }
    }
    audit(db, actor, 'Rejected hospital', 'hospital', id)
  })
  return ok({ id, approvalStatus: 'rejected' })
}

export async function listUsers() {
  await delay()
  const db = readDb()
  admin(db)
  return ok(db.users.map(({ id, fullName, email, role, accountStatus }) => ({ id, fullName, email, role, accountStatus })))
}

export async function setUserStatus(id, accountStatus) {
  await delay()
  updateDb((db) => {
    const actor = admin(db)
    const u = db.users.find((x) => x.id === id)
    if (!u) throw apiError(404, 'User was not found.')
    if (u.role === ROLES.ADMIN) throw apiError(403, 'Admin accounts cannot be changed here.')
    u.accountStatus = accountStatus
    audit(db, actor, accountStatus === 'suspended' ? 'Suspended account' : 'Reactivated account', 'user', id)
  })
  return ok({ id, accountStatus })
}

export async function listRequests() {
  await delay()
  const db = readDb()
  admin(db)
  return ok(db.requests.map((x) => ({
    id: x.id, hospitalName: db.hospitals.find((h) => h.id === x.hospitalId)?.name || 'Hospital',
    bloodGroup: x.bloodGroup, units: x.units, urgency: x.urgency, city: x.city,
    status: effectiveRequestStatus(x), hidden: !!x.hidden, createdAt: x.createdAt, location: x.location,
  })))
}

export async function setRequestHidden(id, hidden) {
  await delay()
  updateDb((db) => {
    const actor = admin(db)
    const x = db.requests.find((r) => r.id === id)
    if (!x) throw apiError(404, 'Request was not found.')
    x.hidden = hidden
    audit(db, actor, hidden ? 'Hid request' : 'Unhid request', 'bloodRequest', id)
  })
  return ok({ id, hidden })
}

export async function listAuditLogs() {
  await delay()
  const db = readDb()
  admin(db)
  return ok(db.auditLogs || [])
}
