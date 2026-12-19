import * as mock from '@/mocks/authMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'
import { clearSession, setSession } from '@/utils/session'
import { apiError } from '@/utils/errors'

function storeAuth(result) {
  const token = result.data?.accessToken || result.data?.token
  const user = result.data?.user
  if (!token || !user?.id) {
    throw apiError(500, 'The auth response did not include a token and user. Confirm the contract with Member 1.')
  }
  setSession({ token, userId: user.id, role: user.role })
  return result
}

export async function login(payload) {
  const result = useMockData()
    ? await mock.login(payload)
    : await unwrap(api.post('/auth/login', { email: payload.email, password: payload.password }))
  return storeAuth(result)
}

function registrationBody(payload) {
  if (payload.role === 'hospital') {
    return {
      email: payload.email,
      password: payload.password,
      fullName: payload.fullName,
      role: 'hospital',
      hospitalProfile: {
        name: payload.hospitalName,
        city: payload.city,
        location: payload.location,
      },
    }
  }
  return {
    email: payload.email,
    password: payload.password,
    fullName: payload.fullName,
    role: 'donor',
    donorProfile: {
      bloodGroup: payload.bloodGroup,
      city: payload.city,
    },
  }
}

export async function register(payload) {
  if (useMockData()) return storeAuth(await mock.register(payload))
  return unwrap(api.post('/auth/register', registrationBody(payload)))
}

export async function getMe() {
  if (useMockData()) return mock.getMe()
  return unwrap(api.get('/auth/me'))
}

export async function logout() {
  try {
    if (useMockData()) await mock.logout()
    else await unwrap(api.post('/auth/logout'))
  } catch (error) {
    clearSession()
    if (error?.response?.status === 404) return { data: { loggedOut: true } }
    throw error
  }
  clearSession()
  return { data: { loggedOut: true } }
}

export function getDemoAccounts() {
  if (!useMockData()) return []
  return mock.getDemoAccounts()
}

export async function resetDemoData() {
  if (!useMockData()) {
    throw apiError(400, 'Demo data reset is available only while VITE_USE_MOCK_DATA=true.')
  }
  return mock.resetDemoData()
}
