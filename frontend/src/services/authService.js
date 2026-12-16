import * as mock from '@/mocks/authMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'
import { clearSession, getSession, setSession } from '@/utils/session'
import { apiError } from '@/utils/errors'

function storeAuth(result) {
  // API contract: data.accessToken. The older mock used data.token.
  const token = result.data?.accessToken ?? result.data?.token
  const raw = result.data?.user
  if (!token || !raw?.id) {
    throw apiError(500, 'The auth response did not include a token and user. Confirm the contract with Member 1.')
  }
  // The contract user has no display name, so fall back to email for the UI.
  const user = { ...raw, fullName: raw.fullName ?? raw.name ?? raw.email }
  setSession({ token, userId: user.id, role: user.role, user })
  return { ...result, data: { ...result.data, user } }
}

export async function login(payload) {
  const result = useMockData()
    ? await mock.login(payload)
    : await unwrap(api.post('/auth/login', { email: payload.email, password: payload.password }))
  return storeAuth(result)
}

export async function register(payload) {
  const result = useMockData()
    ? await mock.register(payload)
    : await unwrap(api.post('/auth/register', payload))
  return storeAuth(result)
}

export async function getMe() {
  if (useMockData()) return mock.getMe()
  try {
    return await unwrap(api.get('/auth/me'))
  } catch (error) {
    // /auth/me is not in the contract: restore the user saved at login.
    const saved = getSession()?.user
    if (error?.response?.status === 404 && saved) return { data: saved, meta: null, message: null }
    throw error
  }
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
