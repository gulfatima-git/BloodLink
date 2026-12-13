import * as mock from '@/mocks/matchingMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

export function getMatches(requestId, radiusKm, params = {}) {
  if (useMockData()) return mock.getMatches(requestId, radiusKm, params)
  return unwrap(
    api.get(`/requests/${requestId}/matches`, {
      params: { radiusKm, ...params },
    }),
  )
}
