import * as mock from '@/mocks/adminMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

/**
 * Member 4 should call these from admin pages.
 * Do not build the admin dashboard in the donor/hospital module.
 */
export function getAnalytics(params) {
  if (useMockData()) return mock.getAnalytics(params)
  return unwrap(api.get('/admin/analytics', { params }))
}

export function approveHospital(hospitalId) {
  if (useMockData()) return mock.approveHospital(hospitalId)
  return unwrap(api.patch(`/admin/hospitals/${hospitalId}/approve`))
}
