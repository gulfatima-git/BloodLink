import * as mock from '@/mocks/authMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'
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
  if (isMockDataEnabled()) return storeAuth(await mock.login(payload))
  const result = storeAuth(await unwrap(api.post('/auth/login', { email: payload.email, password: payload.password })))
  try {
    const profile = await getMe()
    return { ...result, data: { ...result.data, user: profile.data } }
  } catch (error) {
    clearSession()
    throw error
  }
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
  if (isMockDataEnabled()) return storeAuth(await mock.register(payload))
  return unwrap(api.post('/auth/register', registrationBody(payload)))
}

export async function getMe() {
  if (isMockDataEnabled()) return mock.getMe()
  return unwrap(api.get('/auth/me'))
}

export async function logout() {
  try {
    if (isMockDataEnabled()) await mock.logout()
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
  if (!isMockDataEnabled()) return []
  return mock.getDemoAccounts()
}

export async function resetDemoData() {
  if (!isMockDataEnabled()) {
    throw apiError(400, 'Demo data reset is available only while VITE_USE_MOCK_DATA=true.')
  }
  return mock.resetDemoData()
}
