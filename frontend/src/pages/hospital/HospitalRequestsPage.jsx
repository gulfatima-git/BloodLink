import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PaginationBar } from '@/components/common/PaginationBar'
import { StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BLOOD_GROUPS } from '@/constants/bloodGroups'
import { URGENCY_LEVELS } from '@/constants/urgency'
import { useLoad } from '@/hooks/useLoad'
import * as requestService from '@/services/requestService'
import { formatDateTime } from '@/utils/format'

const STATUSES = [
  { value: 'all', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'open', label: 'Open' },
  { value: 'matched', label: 'Matched' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
]

export function HospitalRequestsPage() {
  const [filters, setFilters] = useState({ q: '', status: 'all', urgency: 'all', bloodGroup: 'all', page: 1 })
  const loader = useCallback(
    () =>
      requestService.listRequests({
        q: filters.q || undefined,
        status: filters.status === 'all' ? undefined : filters.status,
        urgency: filters.urgency === 'all' ? undefined : filters.urgency,
        bloodGroup: filters.bloodGroup === 'all' ? undefined : filters.bloodGroup,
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
        eyebrow="Hospital"
        title="Blood requests"
        description="Search and filter the requests owned by this hospital."
        actions={
          <Button asChild>
            <Link to="/hospital/requests/new">New request</Link>
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 md:grid-cols-4">
        <Input aria-label="Search requests" placeholder="Search area, group, or note" value={filters.q} onChange={(event) => update({ q: event.target.value })} />
        <Select value={filters.status} onValueChange={(value) => update({ status: value })}>
          <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUSES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.bloodGroup} onValueChange={(value) => update({ bloodGroup: value })}>
          <SelectTrigger aria-label="Filter by blood group"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All groups</SelectItem>
            {BLOOD_GROUPS.map((group) => <SelectItem key={group} value={group}>{group}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.urgency} onValueChange={(value) => update({ urgency: value })}>
          <SelectTrigger aria-label="Filter by urgency"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All urgency</SelectItem>
            {URGENCY_LEVELS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {state.data?.length ? (
          <>
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Group</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Urgency</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Units</TableHead>
                    <TableHead>Responses</TableHead>
                    <TableHead>Expires</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.data.map((request) => (
                    <TableRow key={request.id}>
                      <TableCell>
                        <Link className="font-semibold text-primary" to={`/hospital/requests/${request.id}`}>{request.bloodGroup}</Link>
                      </TableCell>
                      <TableCell><StatusBadge status={request.status} /></TableCell>
                      <TableCell><UrgencyBadge urgency={request.urgency} /></TableCell>
                      <TableCell>{request.area}</TableCell>
                      <TableCell>{request.units}</TableCell>
                      <TableCell>{request.responseCount}</TableCell>
                      <TableCell>{formatDateTime(request.expiresAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <PaginationBar meta={state.meta} onPage={(page) => setFilters((current) => ({ ...current, page }))} />
          </>
        ) : (
          <EmptyState title="No requests match these filters" description="Clear a filter or create a draft." />
        )}
      </QueryState>
    </div>
  )
}
