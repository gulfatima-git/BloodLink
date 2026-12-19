import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Disclaimer } from '@/components/common/Disclaimer'
import { PageHeader } from '@/components/common/PageHeader'
import { ResponseBadge, StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/context/AuthContext'
import { useNotifications } from '@/context/NotificationContext'
import { useLoad } from '@/hooks/useLoad'
import { usePolling } from '@/hooks/usePolling'
import * as donationService from '@/services/donationService'
import * as matchingService from '@/services/matchingService'
import * as requestService from '@/services/requestService'
import * as responseService from '@/services/responseService'
import { getErrorMessage } from '@/utils/errors'
import { formatCoordinates, formatDateTime, formatDistanceKm } from '@/utils/format'

const RADII = ['5', '10', '15', '25', '50']

export function HospitalRequestDetailPage() {
  const { requestId } = useParams()
  const { user } = useAuth()
  const inbox = useNotifications()
  const [radius, setRadius] = useState('15')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelNote, setCancelNote] = useState('')
  const [fulfillOpen, setFulfillOpen] = useState(false)
  const [fulfillNote, setFulfillNote] = useState('')
  const [selectedResponse, setSelectedResponse] = useState('')
  const [fulfillUnits, setFulfillUnits] = useState('1')
  const [pending, setPending] = useState('')

  const requestState = useLoad(useCallback(() => requestService.getRequest(requestId), [requestId]), [requestId])
  const matchState = useLoad(
    useCallback(() => matchingService.getMatches(requestId, Number(radius)), [requestId, radius]),
    [requestId, radius],
  )
  const responseState = useLoad(useCallback(() => responseService.listResponses(requestId), [requestId]), [requestId])
  const request = requestState.data
  const editable = request && (request.status === 'draft' || request.status === 'open')
  const cancellable = request && (request.status === 'draft' || request.status === 'open' || request.status === 'matched')
  const accepted = (responseState.data || []).filter((item) => item.status === 'accepted')
  const approved = user?.hospital?.approvalStatus === 'approved'
  const live = request && (request.status === 'open' || request.status === 'matched')
  const unitsValue = Number(fulfillUnits)
  const unitsValid = Number.isInteger(unitsValue) && unitsValue >= 1 && unitsValue <= (request?.units || 0)

  // Near-real-time updates on Vercel: poll the request and responses while the request is live.
  usePolling(
    async () => {
      await Promise.all([requestState.refresh(), responseState.refresh()])
    },
    15000,
    Boolean(live),
  )

  async function publish() {
    setPending('publish')
    try {
      await requestService.publishRequest(requestId, {
        bloodGroup: request.bloodGroup,
        units: request.units,
        urgency: request.urgency,
        city: request.city,
        area: request.area,
        location: request.location,
        notes: request.notes,
        expiresAt: request.expiresAt,
      })
      toast.success('Request published')
      await requestState.reload()
      await matchState.reload()
      await inbox.refresh()
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setPending('')
    }
  }

  async function cancel() {
    setPending('cancel')
    try {
      await requestService.cancelRequest(requestId, cancelNote)
      toast.success('Request cancelled')
      setCancelOpen(false)
      await requestState.reload()
      await inbox.refresh()
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setPending('')
    }
  }

  async function fulfill() {
    if (!unitsValid) {
      toast.error(`Enter a whole number of units from 1 to ${request.units}.`)
      return
    }
    setPending('fulfill')
    try {
      const response = accepted.find((item) => item.id === selectedResponse)
      if (!response) throw new Error('Choose an accepted response')
      await donationService.fulfillRequest(requestId, {
        donorId: response.donorId,
        units: unitsValue,
        note: fulfillNote,
      })
      toast.success('Fulfillment recorded after your confirmation')
      setFulfillOpen(false)
      await requestState.reload()
      await responseState.reload()
      await matchState.reload()
      await inbox.refresh()
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setPending('')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Hospital"
        title={request ? `${request.bloodGroup} · ${request.area}` : 'Request'}
        description="Donor rows are potential matches. They are not a medical approval."
        actions={
          <Button asChild variant="outline">
            <Link to="/hospital/requests">All requests</Link>
          </Button>
        }
      />
      <QueryState status={requestState.status} error={requestState.error} onRetry={requestState.reload}>
        {request ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={request.status} />
              <UrgencyBadge urgency={request.urgency} />
              {editable ? (
                <Button asChild size="sm" variant="outline">
                  <Link to={`/hospital/requests/${request.id}/edit`}>Edit</Link>
                </Button>
              ) : null}
              {request.status === 'draft' ? (
                <Button size="sm" disabled={!approved || pending !== ''} onClick={publish}>
                  {pending === 'publish' ? 'Publishing…' : 'Publish'}
                </Button>
              ) : null}
              {cancellable ? (
                <Button size="sm" variant="destructive" onClick={() => setCancelOpen(true)}>Cancel request</Button>
              ) : null}
              {accepted.length > 0 && (request.status === 'open' || request.status === 'matched') ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setSelectedResponse(accepted[0].id)
                    setFulfillUnits(String(request.units))
                    setFulfillOpen(true)
                  }}
                >
                  Record fulfillment
                </Button>
              ) : null}
            </div>
            {request.storedStatus !== request.status ? (
              <p className="text-sm text-muted-foreground">
                Stored status is {request.storedStatus}. It is treated as {request.status} because the deadline has passed.
              </p>
            ) : null}
            <Tabs defaultValue="details">
              <TabsList>
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="matches">Potential donors</TabsTrigger>
                <TabsTrigger value="responses">Responses</TabsTrigger>
                <TabsTrigger value="history">Status history</TabsTrigger>
              </TabsList>
              <TabsContent value="details">
                <Card>
                  <CardContent className="grid gap-3 p-5 text-sm sm:grid-cols-2">
                    <p>Hospital: {request.hospitalName}</p>
                    <p>Units: {request.units}</p>
                    <p>Area: {request.area}, {request.city}</p>
                    <p>Expires: {formatDateTime(request.expiresAt)}</p>
                    <p className="sm:col-span-2">Location {formatCoordinates(request.location)} (longitude, latitude)</p>
                    <p className="sm:col-span-2 text-muted-foreground">{request.notes || 'No note.'}</p>
                    {(request.donations || []).map((donation) => (
                      <p key={donation.id} className="sm:col-span-2">
                        Confirmed {donation.units} unit(s) from donor ···{donation.donorId.slice(-6)} on {formatDateTime(donation.confirmedAt)}.
                      </p>
                    ))}
                  </CardContent>
                </Card>
              </TabsContent>
              <TabsContent value="matches" className="space-y-3">
                <Disclaimer />
                <div className="max-w-xs">
                  <Select value={radius} onValueChange={setRadius}>
                    <SelectTrigger aria-label="Search radius"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {RADII.map((value) => <SelectItem key={value} value={value}>{value} km</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <QueryState status={matchState.status} error={matchState.error} onRetry={matchState.reload} loadingLabel="Looking up potential donors">
                  {matchState.data?.length ? (
                    <div className="space-y-3">
                      {matchState.data.map((match) => {
                        const response = responseState.data?.find((item) => item.donorId === match.donorId)
                        const responseStatus = response?.status ?? match.responseStatus
                        return (
                          <Card key={match.donorId}>
                            <CardContent className="p-4 text-sm">
                              <details>
                                <summary className="cursor-pointer rounded focus-visible:outline focus-visible:outline-2">
                                  <span className="font-semibold">{match.displayName}</span>
                                  <span className="ml-2 text-muted-foreground">
                                    {match.bloodGroup} · {match.city} · {formatDistanceKm(match.distanceKm)}
                                  </span>
                                </summary>
                                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                                  <div><dt className="text-muted-foreground">Blood group</dt><dd>{match.bloodGroup}</dd></div>
                                  <div><dt className="text-muted-foreground">City</dt><dd>{match.city}</dd></div>
                                  {match.area ? <div><dt className="text-muted-foreground">Area</dt><dd>{match.area}</dd></div> : null}
                                  <div><dt className="text-muted-foreground">Approximate distance</dt><dd>{formatDistanceKm(match.distanceKm)}</dd></div>
                                  <div><dt className="text-muted-foreground">Availability</dt><dd>{match.availability === false ? 'Unavailable' : 'Available'}</dd></div>
                                  {responseStatus ? <div><dt className="text-muted-foreground">Response for this request</dt><dd><ResponseBadge status={responseStatus} /></dd></div> : null}
                                </dl>
                              </details>
                            </CardContent>
                          </Card>
                        )
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      title="No potential donors in this radius"
                      description="Donors who are unavailable, have not shared location, are outside the radius, or do not match the blood group are excluded. Expired requests are excluded even if cleanup has not run."
                    />
                  )}
                </QueryState>
              </TabsContent>
              <TabsContent value="responses">
                <QueryState status={responseState.status} error={responseState.error} onRetry={responseState.reload}>
                  {responseState.data?.length ? (
                    <div className="space-y-3">
                      {responseState.data.map((response) => (
                        <Card key={response.id}>
                          <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-medium">{response.displayName}</p>
                              <p className="text-sm text-muted-foreground">
                                {response.bloodGroup} · {response.area} · {formatDateTime(response.respondedAt)}
                              </p>
                            </div>
                            <ResponseBadge status={response.status} />
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <EmptyState title="No donor responses yet" description="Accept and decline actions from donors will show here without their phone numbers." />
                  )}
                </QueryState>
              </TabsContent>
              <TabsContent value="history">
                <Card>
                  <CardHeader><CardTitle>Audit trail</CardTitle></CardHeader>
                  <CardContent>
                    <ol className="space-y-4">
                      {(request.statusHistory || []).map((entry, index) => (
                        <li key={`${entry.at}-${index}`} className="border-l-2 border-primary/40 pl-3">
                          <StatusBadge status={entry.status} />
                          <p className="mt-1 text-sm">{entry.note}</p>
                          <p className="text-xs text-muted-foreground">{formatDateTime(entry.at)} · {entry.actorRole}</p>
                        </li>
                      ))}
                    </ol>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        ) : null}
      </QueryState>
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this request?"
        description="Open and matched requests can be cancelled. Expired and fulfilled requests cannot."
        confirmLabel="Cancel request"
        destructive
        pending={pending === 'cancel'}
        onConfirm={cancel}
      >
        <Textarea className="mt-4" maxLength={250} value={cancelNote} onChange={(event) => setCancelNote(event.target.value)} placeholder="Reason for cancellation" aria-label="Cancellation reason" />
      </ConfirmDialog>
      <ConfirmDialog
        open={fulfillOpen}
        onOpenChange={setFulfillOpen}
        title="Record fulfillment?"
        description="Confirm only after the hospital or blood bank has verified the donor outside BloodLink. This closes the request."
        confirmLabel="Record fulfillment"
        pending={pending === 'fulfill'}
        onConfirm={fulfill}
      >
        <div className="mt-4 space-y-3">
          <Select value={selectedResponse || undefined} onValueChange={setSelectedResponse}>
            <SelectTrigger aria-label="Accepted response"><SelectValue placeholder="Choose an accepted response" /></SelectTrigger>
            <SelectContent>
              {accepted.map((response) => (
                <SelectItem key={response.id} value={response.id}>{response.displayName}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="block text-sm font-medium" htmlFor="fulfill-units">
            Confirmed units (1–{request?.units})
          </label>
          <Input
            id="fulfill-units"
            type="number"
            min={1}
            max={request?.units}
            step={1}
            value={fulfillUnits}
            onChange={(event) => setFulfillUnits(event.target.value)}
            aria-invalid={!unitsValid}
          />
          {!unitsValid ? <p className="text-xs text-destructive">Enter a whole number from 1 to {request?.units}.</p> : null}
          <Textarea value={fulfillNote} maxLength={250} onChange={(event) => setFulfillNote(event.target.value)} placeholder="Verification note (optional, max 250 characters)" aria-label="Fulfillment note" />
        </div>
      </ConfirmDialog>
    </div>
  )
}
