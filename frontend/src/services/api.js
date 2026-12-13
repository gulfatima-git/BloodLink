import axios from 'axios'
import { apiBaseUrl } from '@/utils/env'
import { clearSession, getSession } from '@/utils/session'

export const api = axios.create({
  baseURL: apiBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
})

api.interceptors.request.use((config) => {
  const session = getSession()
  if (session?.token) {
    config.headers.Authorization = `Bearer ${session.token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || ''
    const isCredentialPost = url.includes('/auth/login') || url.includes('/auth/register')
    if (error.response?.status === 401 && !isCredentialPost) {
      clearSession()
      window.dispatchEvent(new CustomEvent('bloodlink:unauthorized'))
    }
    return Promise.reject(error)
  },
)

export async function unwrap(promise) {
  const response = await promise
  const body = response.data
  if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data')) {
    return {
      data: body.data,
      meta: body.meta ?? null,
      message: body.message ?? null,
    }
  }
  return { data: body, meta: null, message: null }
}
