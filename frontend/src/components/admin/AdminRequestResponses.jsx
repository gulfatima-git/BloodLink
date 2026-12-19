import { useState } from 'react'
import { PaginationBar } from '@/components/common/PaginationBar'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLoad } from '@/hooks/useLoad'
import { listResponses } from '@/services/responseService'
import { formatDateTime } from '@/utils/format'

export function AdminRequestResponses({ request, onClose }) {
  const [page, setPage] = useState(1)
  const { status, data, meta, error, reload } = useLoad(
    () => listResponses(request.id, { status: 'accepted', page, limit: 20 }),
    [request.id, page],
  )

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Accepted responses</DialogTitle>
          <DialogDescription>{request.hospitalName || 'Hospital request'} · {request.bloodGroup}</DialogDescription>
        </DialogHeader>
        <QueryState status={status} error={error} onRetry={reload}>
          {data?.length ? (
            <ul className="space-y-2">
              {data.map((response) => (
                <li key={response.id} className="rounded-md border p-3 text-sm">
                  <p className="font-medium">Donor {String(response.donorId).slice(-6).toUpperCase()} · {response.bloodGroup ?? 'Group unavailable'}</p>
                  <p>Accepted · {formatDateTime(response.respondedAt)}</p>
                  <p className="text-muted-foreground">
                    {response.confirmed || response.status === 'confirmed' ? 'Donation recorded' : 'Awaiting donation confirmation'}
                  </p>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No accepted responses" />}
          {meta ? <PaginationBar meta={meta} onPage={setPage} /> : null}
        </QueryState>
      </DialogContent>
    </Dialog>
  )
}
