import { AdminListPage } from '@/components/admin/AdminListPage'
import { ApprovalBadge } from '@/components/common/StatusBadge'
import { approveHospital, listHospitals } from '@/services/adminService'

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
        { key: 'area', label: 'Area', render: (r) => `${r.area}, ${r.city}` },
        { key: 'licenseNumber', label: 'License' },
        { key: 'approvalStatus', label: 'Status', render: (r) => <ApprovalBadge status={r.approvalStatus} /> },
      ]}
      action={(r) => r.approvalStatus === 'pending' && {
        label: 'Approve', title: `Approve ${r.name}?`,
        description: 'Staff at this hospital will be able to publish active requests.',
        run: () => approveHospital(r.id),
      }}
    />
  )
}
