import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PaginationBar } from '@/components/common/PaginationBar'
import { ResponseBadge, StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { URGENCY_LEVELS } from '@/constants/urgency'
import { useLoad } from '@/hooks/useLoad'
import * as requestService from '@/services/requestService'
import { formatDateTime } from '@/utils/format'

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'open', label: 'Open' },
  { value: 'matched', label: 'Matched' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
]

export function DonorRequestsPage() {
  const [filters, setFilters] = useState({ q: '', status: 'active', urgency: 'all', page: 1 })
  const loader = useCallback(
    () =>
      requestService.listRequests({
        q: filters.q || undefined,
        status: filters.status,
        urgency: filters.urgency === 'all' ? undefined : filters.urgency,
        page: filters.page,
        limit: 6,
      }),
    [filters],
  )
  const state = useLoad(loader, [loader])

  function update(partial) {
    setFilters((current) => ({ ...current, page: 1, ...partial }))
  }

  return (
    <div>
      <PageHeader
        eyebrow="Donor"
        title="Blood requests"
        description="Only requests for your blood group are listed. Drafts from hospitals stay hidden."
      />
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_180px_180px]">
        <Input
          aria-label="Search requests"
          placeholder="Search hospital, area, or note"
          value={filters.q}
          onChange={(event) => update({ q: event.target.value })}
        />
        <Select value={filters.status} onValueChange={(value) => update({ status: value })}>
          <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUSES.map((item) => (
              <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.urgency} onValueChange={(value) => update({ urgency: value })}>
          <SelectTrigger aria-label="Filter by urgency"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All urgency</SelectItem>
            {URGENCY_LEVELS.map((item) => (
              <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {state.data?.length ? (
          <div className="space-y-3">
            {state.data.map((request) => (
              <Link key={request.id} to={`/donor/requests/${request.id}`} className="block rounded-lg border bg-card p-4 hover:bg-accent">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold">{request.bloodGroup}</span>
                  <StatusBadge status={request.status} />
                  <UrgencyBadge urgency={request.urgency} />
                  {request.myResponse ? <ResponseBadge status={request.myResponse.status} /> : null}
                </div>
                <p className="mt-2 text-sm">{request.hospitalName}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {request.area}, {request.city} · {request.units} units · expires {formatDateTime(request.expiresAt)}
                </p>
              </Link>
            ))}
            <PaginationBar meta={state.meta} onPage={(page) => setFilters((current) => ({ ...current, page }))} />
          </div>
        ) : (
          <EmptyState title="No requests in this view" description="Try another status filter, or check back after a hospital publishes a matching request." />
        )}
      </QueryState>
      </div>
  )
}
