import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/common/PageHeader'
import { PaginationBar } from '@/components/common/PaginationBar'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useNotifications } from '@/context/NotificationContext'
import { useLoad } from '@/hooks/useLoad'
import * as notificationService from '@/services/notificationService'
import { getErrorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/format'

export function NotificationsPage() {
  const inbox = useNotifications()
  const [page, setPage] = useState(1)
  const loader = useCallback(() => notificationService.listNotifications({ page, limit: 8 }), [page])
  const state = useLoad(loader, [loader])

  async function markOne(id) {
    try {
      await notificationService.markNotificationRead(id)
      await state.reload()
      await inbox.refresh()
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  async function markVisible() {
    try {
      await notificationService.markAllNotificationsRead(state.data || [])
      toast.success('Visible notifications marked read')
      await state.reload()
      await inbox.refresh()
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Messages stay in the app. This inbox refreshes on a short poll until a realtime channel is agreed."
        actions={
          <Button variant="outline" onClick={markVisible} disabled={!state.data?.some((item) => !item.isRead)}>
            Mark visible as read
          </Button>
        }
      />
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {state.data?.length ? (
          <>
            <div className="space-y-3">
              {state.data.map((item) => (
                <article key={item.id} className="rounded-lg border bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.isRead ? 'secondary' : 'default'}>{item.isRead ? 'Read' : 'Unread'}</Badge>
                    <span className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-sm">{item.message}</p>
                  {!item.isRead ? (
                    <Button className="mt-3" size="sm" variant="outline" onClick={() => markOne(item.id)}>
                      Mark read
                    </Button>
                  ) : null}
                </article>
              ))}
            </div>
            <PaginationBar meta={state.meta} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="No notifications" description="Request updates for your account will show up here." />
        )}
      </QueryState>
    </div>
  )
}
