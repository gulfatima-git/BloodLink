import * as mock from '@/mocks/hospitalMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'

/** GET /hospitals/me is a provisional contract. The SRS table does not name this path yet. */
export function getMyHospital() {
  if (isMockDataEnabled()) return mock.getMyHospital()
  return unwrap(api.get('/hospitals/me'))
}

/** PATCH /hospitals/me is a provisional contract. */
export function updateMyHospital(payload) {
  if (isMockDataEnabled()) return mock.updateMyHospital(payload)
  return unwrap(api.patch('/hospitals/me', payload))
}
