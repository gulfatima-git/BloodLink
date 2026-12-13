import * as mock from '@/mocks/responseMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

export function listResponses(requestId) {
  if (useMockData()) return mock.listResponses(requestId)
  return unwrap(api.get(`/requests/${requestId}/responses`))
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
