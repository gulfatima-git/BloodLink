import * as mock from '@/mocks/requestMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'
import { effectiveRequestStatus } from '@/constants/requestStatus'

function listQuery(params = {}) {
  const query = {}
  if (params.scope) query.scope = params.scope
  if (params.page) query.page = params.page
  if (params.limit) query.limit = params.limit
  if (params.bloodGroup) query.bloodGroup = params.bloodGroup
  if (params.city) query.city = params.city
  if (params.urgency) query.urgency = params.urgency
  if (params.sort) query.sort = params.sort
  if (params.status && params.status !== 'active' && params.status !== 'all') query.status = params.status
  return query
}

function presentRequest(request) {
  if (!request) return request
  return {
    ...request,
    storedStatus: request.storedStatus || request.status,
    status: effectiveRequestStatus(request),
    area: request.area || '',
    notes: request.notes || '',
    myResponse: request.myResponse
      ? { ...request.myResponse, status: request.myResponse.confirmed ? 'confirmed' : request.myResponse.status }
      : request.myResponse ?? null,
  }
}

export async function listRequests(params = {}) {
  if (useMockData()) {
    const mockParams = { ...params }
    if (params.scope === 'open' && !params.status) mockParams.status = 'active'
    delete mockParams.scope
    delete mockParams.sort
    delete mockParams.q
    return mock.listRequests(mockParams)
  }
  const result = await unwrap(api.get('/requests', { params: listQuery(params) }))
  return { ...result, data: (result.data || []).map(presentRequest) }
}

export async function getRequest(requestId) {
  if (useMockData()) return mock.getRequest(requestId)
  const result = await unwrap(api.get(`/requests/${requestId}`))
  return { ...result, data: presentRequest(result.data) }
}

function openRequestBody(payload) {
  return {
    bloodGroup: payload.bloodGroup,
    units: payload.units,
    urgency: payload.urgency,
    city: payload.city,
    location: payload.location,
    expiresAt: payload.expiresAt,
  }
}

export async function createRequest(payload) {
  if (useMockData()) return mock.createRequest({ ...payload, status: 'open' })
  const result = await unwrap(api.post('/requests', openRequestBody(payload)))
  return { ...result, data: presentRequest(result.data) }
}

export async function updateRequest(requestId, payload) {
  if (useMockData()) return mock.updateRequest(requestId, payload)
  const body = {
    units: payload.units,
    urgency: payload.urgency,
    expiresAt: payload.expiresAt,
  }
  const result = await unwrap(api.patch(`/requests/${requestId}`, body))
  return { ...result, data: presentRequest(result.data) }
}

export function cancelRequest(requestId, note) {
  if (useMockData()) return mock.cancelRequest(requestId, note)
  const body = { status: 'cancelled' }
  const trimmed = typeof note === 'string' ? note.trim() : ''
  if (trimmed) body.note = trimmed
  return unwrap(api.patch(`/requests/${requestId}`, body)).then((result) => ({
    ...result,
    data: presentRequest(result.data),
  }))
}

export function publishRequest(requestId, payload) {
  if (useMockData()) return updateRequest(requestId, { ...payload, status: 'open' })
  return Promise.reject(new Error('The API creates open requests directly. Draft publish is not available.'))
}
