import * as mock from '@/mocks/donorMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'

function asDonorRecord(data) {
  const donor = data?.donor || data || {}
  const available = donor.availability === true || donor.availability === 'available'
  return {
    email: data?.email || '',
    fullName: data?.fullName || '',
    phone: data?.phone || '',
    donor: {
      ...donor,
      availability: available,
      location: donor.approximateLocation || donor.location || null,
      contactPreference: donor.contactPreference === 'inApp' ? 'in_app' : donor.contactPreference || 'in_app',
    },
  }
}

export async function getMyProfile() {
  if (isMockDataEnabled()) return mock.getMyProfile()
  const result = await unwrap(api.get('/donors/me'))
  return { ...result, data: asDonorRecord(result.data) }
}

export function updateMyProfile(payload) {
  if (isMockDataEnabled()) return mock.updateMyProfile(payload)
  const available = payload.availability === true || payload.availability === 'available'
  const body = {
    ...(payload.fullName?.trim() && { fullName: payload.fullName }),
    bloodGroup: payload.bloodGroup,
    city: payload.city,
    availability: payload.availability === undefined ? undefined : available ? 'available' : 'unavailable',
    locationVisible: payload.locationVisible,
    approximateLocation: payload.approximateLocation !== undefined ? payload.approximateLocation : payload.location,
    contactPreference: payload.contactPreference === undefined ? undefined : 'inApp',
  }
  return unwrap(api.patch('/donors/me', body)).then((result) => ({
    ...result,
    data: asDonorRecord(result.data),
  }))
}
