import * as mock from '@/mocks/adminMock'
import { api, unwrap } from '@/services/api'
import { apiError } from '@/utils/errors'
import { useMockData } from '@/utils/env'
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
  const result = useMockData() ? await mock.getAnalytics(range) : await unwrap(api.get('/admin/analytics', { params: range }))
  return { ...result, data: normalizeAnalytics(result.data) }
}

// PATCH /admin/hospitals/:id/approve (contract). note is optional and audit-only.
export const approveHospital = (id, note) =>
  useMockData() ? mock.approveHospital(id) : unwrap(api.patch(`/admin/hospitals/${id}/approve`, note ? { note } : {}))

// Loads up to 5 pages of 100 rows (limit 100 is the contract maximum).
async function fetchPages(path, params) {
  const data = []
  for (let page = 1; page <= 5; page += 1) {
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
export const listRequests = () => (useMockData() ? mock.listRequests() : listAllRequests())

// GET /admin/hospitals (contract): { id, name, city, approvalStatus }
export const listHospitals = async () => (useMockData() ? mock.listHospitals() : { data: await fetchPages('/admin/hospitals', {}), meta: null })

// Not in the contract yet (see docs/ADMIN_INTEGRATION_NOTES.md).
export const listUsers = () => (useMockData() ? mock.listUsers() : missing('The users list', 'GET /admin/users')())
export const setUserStatus = (id, status) =>
  useMockData() ? mock.setUserStatus(id, status) : missing('Suspending users', 'PATCH /admin/users/:id/status')()
export const setRequestHidden = (id, hidden) =>
  useMockData() ? mock.setRequestHidden(id, hidden) : missing('Hiding requests', 'PATCH /admin/requests/:id/visibility')()
export const listAuditLogs = () => (useMockData() ? mock.listAuditLogs() : missing('The audit log', 'GET /admin/audit-logs')())
