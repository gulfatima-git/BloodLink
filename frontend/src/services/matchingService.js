import * as mock from '@/mocks/matchingMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'

export async function getMatches(requestId, radiusKm, params = {}) {
  if (isMockDataEnabled()) return mock.getMatches(requestId, radiusKm, params)
  const result = await unwrap(
    api.get(`/requests/${requestId}/matches`, {
      params: { radiusKm, ...params },
    }),
  )
  return {
    ...result,
    data: (result.data || []).map((item) => ({
      ...item,
      distanceKm: item.distanceKmApprox ?? item.distanceKm,
      displayName: item.displayName || `Donor ${item.donorId.slice(-6).toUpperCase()}`,
    })),
  }
}
