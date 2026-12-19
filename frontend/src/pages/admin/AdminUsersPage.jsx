import { AdminListPage } from '@/components/admin/AdminListPage'
import { Badge } from '@/components/ui/badge'
import { setUserStatus, listUsers } from '@/services/adminService'

export function AdminUsersPage() {
  return (
    <AdminListPage
      title="Users"
      description="Suspended accounts cannot perform protected actions."
      load={listUsers}
      filterKey="accountStatus"
      filterLabel="Status"
      columns={[
        { key: 'fullName', label: 'Name', render: (r) => r.fullName || 'Name not provided' },
        { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role', render: (r) => <span className="capitalize">{r.role}</span> },
        { key: 'accountStatus', label: 'Status', render: (r) => <Badge variant={r.accountStatus === 'active' ? 'success' : 'destructive'}>{r.accountStatus}</Badge> },
      ]}
      action={(r) => {
        if (r.role === 'admin' || r.accountStatus === 'pending') return null
        const suspend = r.accountStatus === 'active'
        return {
          label: suspend ? 'Suspend' : 'Reactivate', destructive: suspend,
          title: `${suspend ? 'Suspend' : 'Reactivate'} ${r.fullName || r.email}?`,
          description: suspend ? 'They will no longer be able to make changes until reactivated.' : 'They will be able to use their account again.',
          run: () => setUserStatus(r.id, suspend ? 'suspended' : 'active'),
        }
      }}
    />
  )
}
