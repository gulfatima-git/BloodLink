import { AdminListPage } from '@/components/admin/AdminListPage'
import { listAuditLogs } from '@/services/adminService'
import { formatDateTime } from '@/utils/format'

export function AdminAuditPage() {
  return (
    <AdminListPage
      title="Audit log"
      description="Who changed what, and when."
      load={listAuditLogs}
      columns={[
        { key: 'timestamp', label: 'When', render: (r) => formatDateTime(r.timestamp) },
        { key: 'actorName', label: 'Who' },
        { key: 'action', label: 'Action' },
        { key: 'entityType', label: 'Record', render: (r) => `${r.entityType} ${String(r.entityId).slice(-6)}` },
      ]}
    />
  )
}
