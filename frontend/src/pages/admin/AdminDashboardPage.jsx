import { ClipboardList, Clock, HeartHandshake, Percent, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { QueryState } from '@/components/common/StateViews'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLoad } from '@/hooks/useLoad'
import { getAnalytics } from '@/services/adminService'

// Accepts { 'A+': 3 } or [{ name, total }] so it survives the backend's final response shape.
const toRows = (v) => (Array.isArray(v) ? v : Object.entries(v || {}).map(([name, total]) => ({ name, total })))
const CHARTS = [
  ['requestsByBloodGroup', 'Requests by blood group'],
  ['requestsByCity', 'Requests by city'],
  ['requestsByUrgency', 'Requests by urgency'],
  ['requestsByStatus', 'Requests by status'],
  ['monthlyTrend', 'Requests per month'],
]

function Chart({ title, rows }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No data yet.</p> : (
          <div role="img" aria-label={`${title}: ${rows.map((r) => `${r.name} ${r.total}`).join(', ')}`}>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis allowDecimals={false} width={28} fontSize={12} />
                <Tooltip />
                <Bar dataKey="total" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function AdminDashboardPage() {
  const [days, setDays] = useState('90')
  const { status, data, error, reload } = useLoad(() => {
    const to = new Date()
    return getAnalytics({ from: new Date(to.getTime() - Number(days) * 86400000).toISOString(), to: to.toISOString() })
  }, [days])
  const pct = (v) => (v == null ? '—' : `${v}%`)
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Dashboard" description="Requests created in the selected period, with outcomes as of now. Figures are based on synthetic data." />
      <div className="mb-4 max-w-xs space-y-1.5">
        <span className="text-sm font-medium">Period</span>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger aria-label="Period"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
            <SelectItem value="365">Last 12 months</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <QueryState status={status} error={error} onRetry={reload} loadingLabel="Loading analytics">
        {data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Total requests" value={data.totalRequests ?? 0} icon={ClipboardList} />
              <StatCard label="Fulfillment rate" value={pct(data.fulfillmentRate)} icon={Percent} />
              <StatCard label="Requests with a donor response" value={pct(data.responseRate)} icon={HeartHandshake} />
              <StatCard label="Unfulfilled" value={data.unfulfilledCount ?? 0} hint="Cancelled or expired" icon={XCircle} />
              <StatCard label="Average first response" value={data.avgFirstResponseHours == null ? '—' : `${data.avgFirstResponseHours} h`} hint="From request creation to first donor response" icon={Clock} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {CHARTS.map(([key, title]) => <Chart key={key} title={title} rows={toRows(data[key])} />)}
            </div>
          </div>
        ) : null}
      </QueryState>
    </div>
  )
}
