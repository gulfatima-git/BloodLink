import { AdminListPage } from '@/components/admin/AdminListPage'
import { ApprovalBadge } from '@/components/common/StatusBadge'
import { approveHospital, listHospitals, rejectHospital } from '@/services/adminService'

export function AdminHospitalsPage() {
  return (
    <AdminListPage
      title="Hospitals"
      description="Hospitals must be approved before staff can publish active blood requests."
      load={listHospitals}
      filterKey="approvalStatus"
      filterLabel="Approval"
      columns={[
        { key: 'name', label: 'Hospital' },
        { key: 'city', label: 'City' },
        { key: 'approvalStatus', label: 'Status', render: (r) => <ApprovalBadge status={r.approvalStatus} /> },
      ]}
      action={(r) => r.approvalStatus === 'pending' && [{

        label: 'Approve', title: `Approve ${r.name}?`,
        description: 'Staff at this hospital will be able to publish active requests.',
        run: () => approveHospital(r.id),
      }, {
        label: 'Reject', title: `Reject ${r.name}?`, destructive: true,
        description: 'This keeps the hospital from publishing requests and suspends its pending staff accounts.',
        run: () => rejectHospital(r.id),
      }]}
    />
  )
}
