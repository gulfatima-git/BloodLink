import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Disclaimer } from '@/components/common/Disclaimer'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useLoad } from '@/hooks/useLoad'
import * as donationService from '@/services/donationService'
import { formatDateTime } from '@/utils/format'

export function DonorDonationsPage() {
  const loader = useCallback(() => donationService.listMyDonations({ limit: 20 }), [])
  const state = useLoad(loader, [loader])

  return (
    <div>
      <PageHeader
        eyebrow="Donor"
        title="Donation history"
        description="These rows exist only after a hospital records fulfillment. They are not proof of medical eligibility."
      />
      <div className="mb-4">
        <Disclaimer compact />
      </div>
      <QueryState status={state.status} error={state.error} onRetry={state.reload}>
        {state.data?.length ? (
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Hospital</TableHead>
                  <TableHead>Group</TableHead>
                  <TableHead>Units</TableHead>
                  <TableHead>Recorded by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.data.map((donation) => (
                  <TableRow key={donation.id}>
                    <TableCell>{formatDateTime(donation.confirmedAt)}</TableCell>
                    <TableCell>
                      <Link className="font-medium text-primary" to={`/donor/requests/${donation.requestId}`}>
                        {donation.hospitalName}
                      </Link>
                      <p className="text-xs text-muted-foreground">{donation.area}</p>
                    </TableCell>
                    <TableCell>{donation.bloodGroup}</TableCell>
                    <TableCell>{donation.units}</TableCell>
                    <TableCell>{donation.recordedBy || 'Hospital staff'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState title="No confirmed donations" description="When a hospital fulfills a request with your accepted response, it will appear here." />
        )}
      </QueryState>
    </div>
  )
}
