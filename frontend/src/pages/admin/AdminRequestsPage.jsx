import { AdminListPage } from '@/components/admin/AdminListPage'
import { StatusBadge, UrgencyBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { listRequests, setRequestHidden } from '@/services/adminService'
import { useMockData } from '@/utils/env'
import { formatDateTime } from '@/utils/format'

export function AdminRequestsPage() {
  const canHide = useMockData() // hiding is not in the API contract yet
  return (
    <AdminListPage
      title="Blood requests"
      description="Hide inappropriate requests. Hidden requests stay in the audit trail."
      load={listRequests}
      filterKey="status"
      columns={[
        { key: 'hospitalName', label: 'Hospital' },
        { key: 'bloodGroup', label: 'Group' },
        { key: 'units', label: 'Units' },
        { key: 'urgency', label: 'Urgency', render: (r) => <UrgencyBadge urgency={r.urgency} /> },
        { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ...(canHide ? [{ key: 'hidden', label: 'Visibility', render: (r) => (r.hidden ? <Badge variant="warning">Hidden</Badge> : <Badge variant="outline">Visible</Badge>) }] : []),
        { key: 'createdAt', label: 'Created', render: (r) => formatDateTime(r.createdAt) },
      ]}
      action={!canHide ? undefined : (r) => ({
        label: r.hidden ? 'Unhide' : 'Hide', destructive: !r.hidden,
        title: `${r.hidden ? 'Unhide' : 'Hide'} this ${r.bloodGroup} request?`,
        description: 'The change is recorded in the audit log.',
        run: () => setRequestHidden(r.id, !r.hidden),
      })}
    />
  )
}
