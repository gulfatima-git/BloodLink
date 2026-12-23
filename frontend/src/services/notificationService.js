import * as mock from '@/mocks/notificationMock'
import { api, unwrap } from '@/services/api'
import { isMockDataEnabled } from '@/utils/env'

function presentNotification(item) {
  return {
    ...item,
    isRead: item.readAt != null,
    entityId: item.entityId || item.requestId,
  }
}

export async function listNotifications(params = {}) {
  if (isMockDataEnabled()) {
    const mockParams = { ...params }
    if (params.unread != null) mockParams.unreadOnly = params.unread
    delete mockParams.unread
    return mock.listNotifications(mockParams)
  }
  const query = {}
  for (const key of ['page', 'limit', 'sort']) if (params[key] != null) query[key] = params[key]
  const unread = params.unread ?? params.unreadOnly
  if (unread != null) query.unread = unread
  const result = await unwrap(api.get('/notifications', { params: query }))
  return { ...result, data: (result.data || []).map(presentNotification) }
}

export function markNotificationRead(notificationId) {
  if (isMockDataEnabled()) return mock.markNotificationRead(notificationId)
  return unwrap(api.patch(`/notifications/${notificationId}/read`))
}

export async function markAllNotificationsRead(notifications) {
  const unread = (notifications || []).filter((item) => item.readAt == null && item.isRead !== true)
  await Promise.all(unread.map((item) => markNotificationRead(item.id)))
  return { data: { updated: unread.length } }
}
