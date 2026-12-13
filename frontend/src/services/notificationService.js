import * as mock from '@/mocks/notificationMock'
import { api, unwrap } from '@/services/api'
import { useMockData } from '@/utils/env'

export function listNotifications(params) {
  if (useMockData()) return mock.listNotifications(params)
  return unwrap(api.get('/notifications', { params }))
}

export function markNotificationRead(notificationId) {
  if (useMockData()) return mock.markNotificationRead(notificationId)
  return unwrap(api.patch(`/notifications/${notificationId}/read`))
}

export async function markAllNotificationsRead(notifications) {
  const unread = (notifications || []).filter((item) => !item.isRead)
  await Promise.all(unread.map((item) => markNotificationRead(item.id)))
  return { data: { updated: unread.length } }
}
