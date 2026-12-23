import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { usePolling } from '@/hooks/usePolling'
import * as notificationService from '@/services/notificationService'

const NotificationContext = createContext(null)
// Controlled polling (WBS Role 3 step 17). Pauses while the tab is hidden.
const POLL_MS = 20000

export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const inboxUserId = user?.accountStatus === 'active' && user.role !== 'admin' ? user.id : null
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  const load = useCallback(async () => {
    if (!inboxUserId) {
      setItems([])
      setUnreadCount(0)
      return
    }
    const result = await notificationService.listNotifications({ limit: 8 })
    const data = result.data || []
    setItems(data)
    // The API returns meta.unreadCount with every page, so one call refreshes the badge.
    if (Number.isInteger(result.meta?.unreadCount)) {
      setUnreadCount(result.meta.unreadCount)
    } else {
      const unread = await notificationService.listNotifications({ unread: true, limit: 1 })
      setUnreadCount(unread.meta?.total ?? data.filter((item) => !item.isRead).length)
    }
  }, [inboxUserId])

  const poll = useCallback(async () => {
    try {
      await load()
    } catch {
      // Keep the last inbox on screen; the next poll retries.
    }
  }, [load])

  useEffect(() => {
    poll()
  }, [poll])

  usePolling(poll, POLL_MS, Boolean(inboxUserId))

  async function markRead(id) {
    await notificationService.markNotificationRead(id)
    await load()
  }

  async function markAllRead() {
    await notificationService.markAllNotificationsRead(items)
    await load()
  }

  return (
    <NotificationContext.Provider value={{ items, unreadCount, refresh: load, markRead, markAllRead }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) throw new Error('useNotifications must be used inside NotificationProvider')
  return context
}
