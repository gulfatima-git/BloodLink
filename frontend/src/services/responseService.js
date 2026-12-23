import * as mock from '@/mocks/responseMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'

function presentResponse(item) {
  return {
    ...item,
    // The API returns no donor names. Show a short opaque reference instead.
    displayName: item.displayName || `Donor ···${String(item.donorId || '').slice(-6)}`,
    area: item.area || item.city || '',
    status: item.confirmed ? 'confirmed' : item.status,
  }
}

export async function listResponses(requestId, params) {
  if (isMockDataEnabled()) {
    const result = await mock.listResponses(requestId)
    if (params?.status !== 'accepted') return result
    const matches = (result.data || []).filter(({ status }) => status === 'accepted' || status === 'confirmed')
    const { page = 1, limit = 20 } = params
    return {
      ...result,
      data: matches.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total: matches.length, totalPages: Math.ceil(matches.length / limit) },
    }
  }
  const result = await unwrap(api.get(`/requests/${requestId}/responses`, { params }))
  return { ...result, data: (result.data || []).map(presentResponse) }
}

/** GET /responses/me (Member 3): the donor's own responses with a request summary. */
export async function listMyResponses(params = {}) {
  if (isMockDataEnabled()) return mock.listMyResponses(params)
  const query = {}
  for (const key of ['page', 'limit', 'status', 'sort']) if (params[key] != null) query[key] = params[key]
  const result = await unwrap(api.get('/responses/me', { params: query }))
  return { ...result, data: (result.data || []).map(presentResponse) }
}

export function submitResponse(requestId, status) {
  const payload = { status }
  if (isMockDataEnabled()) return mock.submitResponse(requestId, payload)
  return unwrap(api.post(`/requests/${requestId}/responses`, payload))
}
