import * as mock from '@/mocks/donationMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'

/** GET /donations/me (Member 3): owner-scoped, paginated, newest first. */
export function listMyDonations(params) {
  if (isMockDataEnabled()) return mock.listMyDonations(params)
  return unwrap(api.get('/donations/me', { params }))
}

export async function fulfillRequest(requestId, payload) {
  if (isMockDataEnabled()) return mock.fulfillRequest(requestId, payload)
  // POST /requests/:id/fulfill identifies donors by donor profile ID (API contract).
  const body = {
    confirmations: payload.confirmations || [{ donorId: payload.donorId, units: payload.units }],
  }
  const note = typeof payload.note === 'string' ? payload.note.trim() : ''
  if (note) body.note = note
  const result = await unwrap(api.post(`/requests/${requestId}/fulfill`, body))
  return { ...result, data: result.data?.request || result.data }
}
