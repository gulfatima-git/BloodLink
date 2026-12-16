import * as mock from '@/mocks/donorMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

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
  if (useMockData()) return mock.getMyProfile()
  const result = await unwrap(api.get('/donors/me'))
  return { ...result, data: asDonorRecord(result.data) }
}

export function updateMyProfile(payload) {
  if (useMockData()) return mock.updateMyProfile(payload)
  const available = payload.availability === true || payload.availability === 'available'
  const body = {
    bloodGroup: payload.bloodGroup,
    city: payload.city,
    availability: available ? 'available' : 'unavailable',
    locationVisible: Boolean(payload.locationVisible),
    approximateLocation: payload.approximateLocation || payload.location || null,
    contactPreference: 'inApp',
  }
  return unwrap(api.patch('/donors/me', body)).then((result) => ({
    ...result,
    data: asDonorRecord(result.data),
  }))
}
