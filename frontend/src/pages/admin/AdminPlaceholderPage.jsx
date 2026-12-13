import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function AdminPlaceholderPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Member 4 integration point"
        title="Admin dashboard"
        description="This route is reserved for account moderation, analytics, and maps. The donor and hospital module does not implement those screens."
      />
      <Card>
        <CardHeader>
          <CardTitle>Where to continue</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>Add admin pages under <code>src/pages/admin</code> and links in <code>ADMIN_NAV</code> inside <code>src/constants/navigation.js</code>.</p>
          <p>Reuse <code>AuthContext</code>, <code>AppShell</code>, the Axios instance in <code>src/services/api.js</code>, and the components in <code>src/components/ui</code>.</p>
          <p>Call <code>getAnalytics</code> and <code>approveHospital</code> from <code>src/services/adminService.js</code>. Member 1 owns the aggregation and approval behaviour.</p>
        </CardContent>
      </Card>
    </div>
  )
}
