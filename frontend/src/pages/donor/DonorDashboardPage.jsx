import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Bell, Droplet, HeartHandshake, History } from 'lucide-react'
import { toast } from 'sonner'
import { Disclaimer } from '@/components/common/Disclaimer'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { ResponseBadge, StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { useAuth } from '@/context/AuthContext'
import { useLoad } from '@/hooks/useLoad'
import * as donationService from '@/services/donationService'
import * as donorService from '@/services/donorService'
import * as notificationService from '@/services/notificationService'
import * as requestService from '@/services/requestService'
import * as responseService from '@/services/responseService'
import { getErrorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/format'

export function DonorDashboardPage() {
  const { user, setUser } = useAuth()
  const loader = useCallback(async () => {
    const [profile, requests, responses, donations, notifications] = await Promise.all([
      donorService.getMyProfile(),
      requestService.listRequests({ status: 'active', limit: 5 }),
      responseService.listMyResponses({ limit: 1 }),
      donationService.listMyDonations({ limit: 1 }),
      notificationService.listNotifications({ limit: 4 }),
    ])
    return {
      data: {
        profile: profile.data,
        requests: requests.data,
        requestTotal: requests.meta?.total || 0,
        responseTotal: responses.meta?.total || 0,
        donationTotal: donations.meta?.total || 0,
        notifications: notifications.data,
        unread: notifications.meta?.unreadCount || 0,
      },
    }
  }, [])
  const state = useLoad(loader, [loader])
  const profile = state.data?.profile

  async function toggleAvailability(checked) {
    if (!profile?.donor) return
    try {
      const result = await donorService.updateMyProfile({
        fullName: profile.fullName,
        phone: profile.phone,
        bloodGroup: profile.donor.bloodGroup,
        city: profile.donor.city,
        area: profile.donor.area,
        location: profile.donor.location,
        contactPreference: profile.donor.contactPreference,
        availability: checked,
        locationVisible: profile.donor.locationVisible,
      })
      setUser(result.data)
      toast.success(checked ? 'You are marked available' : 'You are marked unavailable')
      state.reload()
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Donor"
        title={`Hello, ${user?.fullName?.split(' ')[0] || 'there'}`}
        description="Requests below match your blood group. Accepting one does not mean you are medically cleared to donate."
        actions={
          <Button asChild variant="outline">
            <Link to="/donor/profile">Edit profile</Link>
          </Button>
        }
      />
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {profile ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Active requests" value={state.data.requestTotal} hint="Open or matched for your group" icon={Droplet} />
              <StatCard label="Responses" value={state.data.responseTotal} hint="Accept, decline, withdraw, or confirmed" icon={HeartHandshake} />
              <StatCard label="Confirmed donations" value={state.data.donationTotal} hint="Recorded by a hospital" icon={History} />
              <StatCard label="Unread notifications" value={state.data.unread} hint="Refreshes from your inbox" icon={Bell} />
            </div>
            <Card>
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">Availability</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Blood group {profile.donor.bloodGroup}. Location visibility is {profile.donor.locationVisible ? 'on' : 'off'}. Hospitals only discover you when both availability and location consent are on.
                  </p>
                </div>
                <Switch checked={Boolean(profile.donor.availability)} onCheckedChange={toggleAvailability} aria-label="Toggle availability" />
              </CardContent>
            </Card>
            <Disclaimer />
            <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
              <Card>
                <CardHeader>
                  <CardTitle>Relevant requests</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {state.data.requests.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No active requests for your blood group.</p>
                  ) : (
                    state.data.requests.map((request) => (
                      <Link key={request.id} to={`/donor/requests/${request.id}`} className="block rounded-md border p-3 hover:bg-accent">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{request.bloodGroup}</span>
                          <StatusBadge status={request.status} />
                          <UrgencyBadge urgency={request.urgency} />
                          {request.myResponse ? <ResponseBadge status={request.myResponse.status} /> : null}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {request.hospitalName} · {request.area} · {request.units} units · expires {formatDateTime(request.expiresAt)}
                        </p>
                      </Link>
                    ))
                  )}
                  <Button asChild variant="link" className="px-0">
                    <Link to="/donor/requests">View all requests</Link>
                  </Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Recent notifications</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {state.data.notifications.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nothing new.</p>
                  ) : (
                    state.data.notifications.map((item) => (
                      <p key={item.id} className={item.isRead ? 'text-sm text-muted-foreground' : 'text-sm font-medium'}>
                        {item.message}
                      </p>
                    ))
                  )}
                  <Button asChild variant="link" className="px-0">
                    <Link to="/donor/notifications">Open inbox</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : null}
      </QueryState>
    </div>
  )
}
