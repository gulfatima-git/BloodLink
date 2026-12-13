import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PaginationBar } from '@/components/common/PaginationBar'
import { ResponseBadge, StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLoad } from '@/hooks/useLoad'
import * as responseService from '@/services/responseService'
import { formatDateTime } from '@/utils/format'

export function DonorResponsesPage() {
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const loader = useCallback(
    () => responseService.listMyResponses({ status: status === 'all' ? undefined : status, page, limit: 6 }),
    [status, page],
  )
  const state = useLoad(loader, [loader])

  return (
    <div>
      <PageHeader
        eyebrow="Donor"
        title="My responses"
        description="One response is kept per request. Accepting again after a withdrawal updates that same record."
      />
      <div className="mb-4 max-w-xs">
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
        >
          <SelectTrigger aria-label="Filter responses"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="accepted">Accepted</SelectItem>
            <SelectItem value="declined">Declined</SelectItem>
            <SelectItem value="withdrawn">Withdrawn</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {state.data?.length ? (
          <>
            <div className="overflow-hidden rounded-lg border bg-card">
              {state.data.map((response) => (
                <Link key={response.id} to={`/donor/requests/${response.requestId}`} className="flex flex-col gap-2 border-b p-4 last:border-b-0 hover:bg-accent sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{response.request?.hospitalName} · {response.bloodGroup}</p>
                    <p className="text-sm text-muted-foreground">{response.request?.area} · updated {formatDateTime(response.updatedAt)}</p>
                  </div>
                  <div className="flex gap-2">
                    <ResponseBadge status={response.status} />
                    {response.request ? <StatusBadge status={response.request.status} /> : null}
                  </div>
                </Link>
              ))}
            </div>
            <PaginationBar meta={state.meta} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="No responses yet" description="Open an active request and accept or decline it." />
        )}
      </QueryState>
    </div>
  )
}
