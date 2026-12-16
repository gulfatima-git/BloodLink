import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardPlus, Droplet, HeartHandshake, ShieldAlert } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { ApprovalBadge, StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/context/AuthContext'
import { useLoad } from '@/hooks/useLoad'
import * as requestService from '@/services/requestService'
import { formatDateTime } from '@/utils/format'

const COUNT_STATUSES = ['draft', 'open', 'matched', 'fulfilled', 'cancelled', 'expired']

export function HospitalDashboardPage() {
  const { user } = useAuth()
  const approved = user?.hospital?.approvalStatus === 'approved'
  const loader = useCallback(async () => {
    const counts = await Promise.all(
      COUNT_STATUSES.map(async (status) => {
        const result = await requestService.listRequests({ scope: 'mine', status, limit: 1 })
        return [status, result.meta?.total || 0]
      }),
    )
    const recent = await requestService.listRequests({ scope: 'mine', limit: 5 })
    const countMap = Object.fromEntries(counts)
    return {
      data: {
        counts: countMap,
        recent: recent.data,
        total: Object.values(countMap).reduce((sum, value) => sum + value, 0),
      },
    }
  }, [])
  const state = useLoad(loader, [loader])

  return (
    <div>
      <PageHeader
        eyebrow="Hospital"
        title={user?.hospital?.name || 'Hospital dashboard'}
        description="Counts come from your request records. Publishing an active request needs an approved hospital."
        actions={
          <Button asChild>
            <Link to="/hospital/requests/new">{approved ? 'New request' : 'Save a draft'}</Link>
          </Button>
        }
      />
      {user?.hospital && user.hospital.approvalStatus !== 'approved' ? (
        <div className="mb-4 flex gap-3 rounded-lg border border-amber-700/30 bg-amber-500/10 p-4 text-sm" role="status">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">Approval pending</p>
            <p className="mt-1 text-muted-foreground">
              You can edit the hospital profile and save drafts. Active requests stay blocked until an administrator approves {user.hospital.name}.
            </p>
            <div className="mt-2">
              <ApprovalBadge status={user.hospital.approvalStatus} />
            </div>
          </div>
        </div>
      ) : null}
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {state.data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="All requests" value={state.data.total} hint="Including drafts and closed" icon={ClipboardPlus} />
              <StatCard label="Open" value={state.data.counts.open} hint="Published and not yet matched" icon={Droplet} />
              <StatCard label="Matched" value={state.data.counts.matched} hint="At least one donor accepted" icon={HeartHandshake} />
              <StatCard label="Fulfilled" value={state.data.counts.fulfilled} hint="Closed after verification" icon={ClipboardPlus} />
            </div>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent requests</CardTitle>
                <Button asChild variant="outline" size="sm">
                  <Link to="/hospital/requests">View all</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {state.data.recent.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No requests yet. Save a draft or, if approved, publish one.</p>
                ) : (
                  state.data.recent.map((request) => (
                    <Link key={request.id} to={`/hospital/requests/${request.id}`} className="block rounded-md border p-3 hover:bg-accent">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{request.bloodGroup}</span>
                        <StatusBadge status={request.status} />
                        <UrgencyBadge urgency={request.urgency} />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {request.area} · {request.units} units · {request.responseCount} responses · {formatDateTime(request.createdAt)}
                      </p>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </QueryState>
    </div>
  )
}
