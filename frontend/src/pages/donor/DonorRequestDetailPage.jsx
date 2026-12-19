import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Disclaimer } from '@/components/common/Disclaimer'
import { PageHeader } from '@/components/common/PageHeader'
import { ResponseBadge, StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { predefinedDistanceKm } from '@/constants/areas'
import { useAuth } from '@/context/AuthContext'
import { useNotifications } from '@/context/NotificationContext'
import { useLoad } from '@/hooks/useLoad'
import { usePolling } from '@/hooks/usePolling'
import * as requestService from '@/services/requestService'
import * as responseService from '@/services/responseService'
import { getErrorMessage } from '@/utils/errors'
import { formatCoordinates, formatDateTime, formatDistanceKm } from '@/utils/format'

export function DonorRequestDetailPage() {
  const { requestId } = useParams()
  const { user } = useAuth()
  const { refresh } = useNotifications()
  const [pending, setPending] = useState('')
  const loader = useCallback(() => requestService.getRequest(requestId), [requestId])
  const state = useLoad(loader, [loader])
  const request = state.data
  const distance = user?.donor
    ? predefinedDistanceKm(
        { city: user.donor.city, area: user.donor.area },
        { city: request?.city, area: request?.area },
      )
    : null
  const status = request?.myResponse?.status
  const actionable = request && (request.status === 'open' || request.status === 'matched')

  // Pick up cancellation, expiry or fulfillment without a manual refresh.
  usePolling(state.refresh, 20000, Boolean(actionable))

  async function respond(nextStatus) {
    setPending(nextStatus)
    try {
      await responseService.submitResponse(requestId, nextStatus)
      toast.success(
        nextStatus === 'accepted'
          ? 'Acceptance recorded. The hospital must still verify eligibility.'
          : nextStatus === 'withdrawn'
            ? 'Response withdrawn'
            : 'Decline recorded',
      )
      await state.reload()
      await refresh()
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setPending('')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Donor"
        title={request ? `${request.bloodGroup} request` : 'Request'}
        description="Respond inside BloodLink. Do not expect the hospital to receive your phone number from this screen."
        actions={
          <Button asChild variant="outline">
            <Link to="/donor/requests">Back to requests</Link>
          </Button>
        }
      />
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {request ? (
          <div className="space-y-4">
            <Disclaimer />
            <Card>
              <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge status={request.status} />
                    <UrgencyBadge urgency={request.urgency} />
                    <ResponseBadge status={status} />
                  </div>
                  <p className="text-lg font-semibold">{request.hospitalName}</p>
                  <p className="text-sm text-muted-foreground">{request.area}, {request.city}</p>
                  <p className="text-sm">Units needed: {request.units}</p>
                  <p className="text-sm">Expires {formatDateTime(request.expiresAt)}</p>
                  <p className="text-sm text-muted-foreground">Approximate distance: {formatDistanceKm(distance)}</p>
                </div>
                <div>
                  <p className="text-sm font-medium">Request note</p>
                  <p className="mt-1 text-sm text-muted-foreground">{request.notes || 'No note was added.'}</p>
                  <p className="mt-3 text-xs text-muted-foreground">Request location {formatCoordinates(request.location)}. Your exact coordinates are not shared on this page with the hospital.</p>
                </div>
              </CardContent>
            </Card>
            <div className="flex flex-wrap gap-2">
              <Button disabled={!actionable || pending !== '' || status === 'accepted' || status === 'confirmed'} onClick={() => respond('accepted')}>
                {pending === 'accepted' ? 'Saving…' : 'Accept'}
              </Button>
              <Button variant="outline" disabled={!actionable || pending !== '' || status === 'declined' || status === 'accepted' || status === 'confirmed'} onClick={() => respond('declined')}>
                Decline
              </Button>
              <Button variant="secondary" disabled={status !== 'accepted' || pending !== ''} onClick={() => respond('withdrawn')}>
                Withdraw acceptance
              </Button>
            </div>
            {!actionable ? (
              <p className="text-sm text-muted-foreground">Responses are closed because this request is {request.status}.</p>
            ) : null}
          </div>
        ) : null}
      </QueryState>
    </div>
  )
}
