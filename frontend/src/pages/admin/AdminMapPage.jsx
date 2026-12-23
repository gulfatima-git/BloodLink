import { useState } from 'react'
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import { latLng } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CLINICAL_DISCLAIMER } from '@/components/common/Disclaimer'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useLoad } from '@/hooks/useLoad'
import { getMatches } from '@/services/matchingService'
import { listRequests } from '@/services/adminService'

// GeoJSON is [lng, lat]; Leaflet wants [lat, lng].
const toLatLng = (p) => [p.coordinates[1], p.coordinates[0]]
const RADII = [5, 10, 15, 25, 50]

export function AdminMapPage() {
  const reqs = useLoad(listRequests, [])
  const [requestId, setRequestId] = useState('')
  const [radius, setRadius] = useState(10)
  const active = (reqs.data || []).filter((r) => !r.hidden && ['open', 'matched'].includes(r.status) && r.location?.coordinates)
  const request = active.find((r) => r.id === requestId) || active[0]

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Donor map" description="Pick an active request to see its search area and potential donors." />
      <QueryState status={reqs.status} error={reqs.error} onRetry={reqs.reload}>
        {!request ? <EmptyState title="No active requests" description="Open or matched requests with a location will appear here." /> : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <Label>Request</Label>
                <Select value={request.id} onValueChange={setRequestId}>
                  <SelectTrigger aria-label="Request" className="w-full sm:w-80"><SelectValue /></SelectTrigger>
                  <SelectContent>{active.map((r) => <SelectItem key={r.id} value={r.id}>{r.hospitalName} · {r.bloodGroup} · {r.city}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Radius</Label>
                <Select value={String(radius)} onValueChange={(v) => setRadius(+v)}>
                  <SelectTrigger aria-label="Radius" className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>{RADII.map((r) => <SelectItem key={r} value={String(r)}>{r} km</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <MatchArea key={`${request.id}:${radius}`} request={request} radius={radius} />
          </div>
        )}
      </QueryState>
    </div>
  )
}

function MatchArea({ request, radius }) {
  const found = useLoad(() => getMatches(request.id, radius, { limit: 100 }), [request.id, radius])
  const matches = found.data ?? []
  const bands = found.meta?.distanceBands ?? []
  const center = toLatLng(request.location)

  return (
    <>
      <MapContainer bounds={latLng(center).toBounds(radius * 2000)} boundsOptions={{ padding: [20, 20] }} className="z-0 h-[380px] rounded-lg border">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
        <Circle center={center} radius={radius * 1000} pathOptions={{ color: '#7f1d1d', weight: 1 }} />
        <CircleMarker center={center} radius={10} pathOptions={{ color: '#1c1917', fillOpacity: 1 }}><Tooltip>{request.hospitalName}</Tooltip></CircleMarker>
        {bands.map(({ fromKm, toKm, count }) => (
          <Circle key={fromKm} center={center} radius={toKm * 1000}
            pathOptions={{ color: '#be123c', fill: false, dashArray: '6 5', weight: 2 }}>
            <Tooltip>{fromKm}–{toKm} km · {count} potential {count === 1 ? 'donor' : 'donors'}</Tooltip>
          </Circle>
        ))}
      </MapContainer>
      <section aria-labelledby="matches-heading" className="space-y-3">
        <h2 id="matches-heading" className="text-lg font-semibold">Potential matches</h2>
        <p role="note" className="rounded-lg border border-amber-700/30 bg-amber-500/10 p-3 text-sm">{found.meta?.disclaimer || CLINICAL_DISCLAIMER}</p>
        <QueryState status={found.status} error={found.error} onRetry={found.reload}>
          {matches.length === 0 ? (
            <EmptyState title="No potential donors" description={found.meta?.message || `No available donors with blood group ${request.bloodGroup} within ${radius} km.`} />
          ) : (
            <>
              <p className="text-sm text-muted-foreground" role="status">{found.meta?.total ?? matches.length} potential donors within {radius} km. Rings show aggregate counts by distance from the request site.</p>
              <ul className="flex flex-wrap gap-2 text-sm" aria-label="Donor distribution by distance">
                {bands.map(({ fromKm, toKm, count }) => (
                  <li key={fromKm} className="rounded-md border px-3 py-1">{fromKm}–{toKm} km · {count}</li>
                ))}
              </ul>
              {(found.meta?.total ?? 0) > matches.length && <p className="text-sm text-muted-foreground">Showing the nearest {matches.length} matches below.</p>}
              <Table>
                <TableHeader><TableRow><TableHead>Area</TableHead><TableHead>Blood group</TableHead><TableHead>Approx. distance</TableHead></TableRow></TableHeader>
                <TableBody>
                  {matches.map((m) => (
                    <TableRow key={m.donorId}>
                      <TableCell>{m.area || m.city}</TableCell>
                      <TableCell>{m.bloodGroup}</TableCell>
                      <TableCell>{m.distanceKmApprox ?? m.distanceKm} km</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
                )}
              </QueryState>
            </section>
    </>
  )
}
