import * as mock from '@/mocks/adminMock'
import { api, unwrap } from '@/services/api'
import { apiError } from '@/utils/errors'
import { isMockDataEnabled } from '@/utils/env'
import { normalizeAnalytics } from '@/utils/adminAnalytics'

// Screens whose endpoint is not in docs/API_CONTRACT.md show this message instead of guessing a URL.
const NA = 'Not available yet: '
export const isNotAvailable = (message) => typeof message === 'string' && message.startsWith(NA)
export const stripNotAvailable = (message) => message.slice(NA.length)
const missing = (screen, endpoint) => () => {
  throw apiError(501, `${NA}${screen} needs ${endpoint}, which is not in the API contract yet. Ask Member 1 to add it.`)
}

// GET /admin/analytics?from=&to= (contract). range = { from, to } as ISO strings.
export async function getAnalytics(range = {}) {
  const result = isMockDataEnabled() ? await mock.getAnalytics(range) : await unwrap(api.get('/admin/analytics', { params: range }))
  return { ...result, data: normalizeAnalytics(result.data) }
}

// PATCH /admin/hospitals/:id/approve (contract). note is optional and audit-only.
export const approveHospital = (id, note) =>
  isMockDataEnabled() ? mock.approveHospital(id) : unwrap(api.patch(`/admin/hospitals/${id}/approve`, note ? { note } : {}))

export const rejectHospital = (id, note) =>
  isMockDataEnabled() ? mock.rejectHospital(id) : unwrap(api.patch(`/admin/hospitals/${id}/reject`, note ? { note } : {}))

// Loads up to 5 pages of 100 rows (limit 100 is the contract maximum).
async function fetchPages(path, params, maxPages = 5) {
  const data = []
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await unwrap(api.get(path, { params: { ...params, page, limit: 100 } }))
    data.push(...result.data)
    if (page >= (result.meta?.totalPages ?? 1)) break
  }
  return data
}

// GET /requests?scope=all is admin-only in the contract.
async function listAllRequests() {
  const data = await fetchPages('/requests', { scope: 'all', sort: '-createdAt' })
  return { data: data.map((x) => ({ ...x, hidden: x.hidden ?? false })), meta: null }
}
export const listRequests = () => (isMockDataEnabled() ? mock.listRequests() : listAllRequests())

// GET /admin/hospitals (contract): { id, name, city, approvalStatus }
export const listHospitals = async () => (isMockDataEnabled() ? mock.listHospitals() : { data: await fetchPages('/admin/hospitals', {}), meta: null })

export const listUsers = async () =>
  isMockDataEnabled() ? mock.listUsers() : { data: await fetchPages('/admin/users', {}, Infinity), meta: null }
export const setUserStatus = (id, status) =>
  isMockDataEnabled() ? mock.setUserStatus(id, status) : unwrap(api.patch(`/admin/users/${id}/status`, { accountStatus: status }))
export const setRequestHidden = (id, hidden) =>
  isMockDataEnabled() ? mock.setRequestHidden(id, hidden) : unwrap(api.patch(`/admin/requests/${id}/visibility`, { hidden }))
export const listAuditLogs = async () =>
  isMockDataEnabled() ? mock.listAuditLogs() : { data: await fetchPages('/admin/audit-logs', {}, Infinity), meta: null }
