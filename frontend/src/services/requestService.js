import * as mock from '@/mocks/requestMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

export function listRequests(params) {
  if (useMockData()) return mock.listRequests(params)
  return unwrap(api.get('/requests', { params }))
}

export function getRequest(requestId) {
  if (useMockData()) return mock.getRequest(requestId)
  return unwrap(api.get(`/requests/${requestId}`))
}

export function createRequest(payload) {
  if (useMockData()) return mock.createRequest(payload)
  return unwrap(api.post('/requests', payload))
}

export function updateRequest(requestId, payload) {
  if (useMockData()) return mock.updateRequest(requestId, payload)
  return unwrap(api.patch(`/requests/${requestId}`, payload))
}

export function cancelRequest(requestId, note) {
  if (useMockData()) return mock.cancelRequest(requestId, note)
  return unwrap(api.patch(`/requests/${requestId}`, { status: 'cancelled', note }))
}

export function publishRequest(requestId, payload) {
  return updateRequest(requestId, { ...payload, status: 'open' })
}
