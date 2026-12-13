import * as mock from '@/mocks/donationMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

/** GET /donations/me is provisional. The SRS does not list a donation-history path. */
export function listMyDonations(params) {
  if (useMockData()) return mock.listMyDonations(params)
  return unwrap(api.get('/donations/me', { params }))
}

export function fulfillRequest(requestId, payload) {
  if (useMockData()) return mock.fulfillRequest(requestId, payload)
  return unwrap(api.post(`/requests/${requestId}/fulfill`, payload))
}
