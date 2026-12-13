import * as mock from '@/mocks/donorMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

export function getMyProfile() {
  if (useMockData()) return mock.getMyProfile()
  return unwrap(api.get('/donors/me'))
}

export function updateMyProfile(payload) {
  if (useMockData()) return mock.updateMyProfile(payload)
  return unwrap(api.patch('/donors/me', payload))
}
