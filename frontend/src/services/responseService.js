import * as mock from '@/mocks/responseMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

function presentResponse(item) {
  return {
    ...item,
    displayName: item.displayName || item.donorId,
  }
}

export async function listResponses(requestId) {
  if (useMockData()) return mock.listResponses(requestId)
  const result = await unwrap(api.get(`/requests/${requestId}/responses`))
  return { ...result, data: (result.data || []).map(presentResponse) }
}

/** GET /responses/me is provisional. The SRS lists responses only under a request id. */
export function listMyResponses(params) {
  if (useMockData()) return mock.listMyResponses(params)
  return unwrap(api.get('/responses/me', { params }))
}

export function submitResponse(requestId, status) {
  const payload = { status }
  if (useMockData()) return mock.submitResponse(requestId, payload)
  return unwrap(api.post(`/requests/${requestId}/responses`, payload))
}
