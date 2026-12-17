import { createContext, useContext, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import * as notificationService from '@/services/notificationService'

const NotificationContext = createContext(null)
const POLL_MS = 45000

export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  async function refresh() {
    if (!user) {
      setItems([])
      setUnreadCount(0)
      return
    }
    const result = await notificationService.listNotifications({ limit: 8 })
    const unread = await notificationService.listNotifications({ unread: true, limit: 1 })
    setItems(result.data || [])
    setUnreadCount(unread.meta?.total ?? (result.data || []).filter((item) => !item.isRead).length)
  }

  useEffect(() => {
    let active = true
    async function load() {
      try {
        if (!user) return
        const result = await notificationService.listNotifications({ limit: 8 })
        const unread = await notificationService.listNotifications({ unread: true, limit: 1 })
        if (!active) return
        setItems(result.data || [])
        setUnreadCount(unread.meta?.total ?? (result.data || []).filter((item) => !item.isRead).length)
      } catch {
        if (active) {
          setItems([])
          setUnreadCount(0)
        }
      }
    }
    load()
    const timer = window.setInterval(load, POLL_MS)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [user?.id])

  async function markRead(id) {
    await notificationService.markNotificationRead(id)
    await refresh()
  }

  async function markAllRead() {
    await notificationService.markAllNotificationsRead(items)
    await refresh()
  }

  return (
    <NotificationContext.Provider value={{ items, unreadCount, refresh, markRead, markAllRead }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) throw new Error('useNotifications must be used inside NotificationProvider')
  return context
}
