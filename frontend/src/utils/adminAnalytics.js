// Converts the GET /admin/analytics contract object into the shape the dashboard uses.
const rows = (list, key, valueKey = 'count') => (list || []).map((x) => ({ name: x[key], total: x[valueKey] ?? 0 }))
const percent = (v) => (v == null ? null : Math.round(v * 1000) / 10)

export function normalizeAnalytics(d = {}) {
  const s = d.summary || {}
  const status = rows(d.byStatus, 'status')
  const countOf = (name) => status.find((x) => x.name === name)?.total || 0
  const minutes = s.avgFirstResponseMinutes
  return {
    totalRequests: s.totals?.requests ?? 0,
    fulfillmentRate: percent(s.fulfillmentRate),
    responseRate: percent(s.responseRate),
    unfulfilledCount: countOf('cancelled') + countOf('expired'),
    avgFirstResponseHours: minutes == null ? null : Math.round((minutes / 60) * 10) / 10,
    requestsByBloodGroup: rows(d.byBloodGroup, 'bloodGroup'),
    requestsByCity: rows(d.byCity, 'city'),
    requestsByUrgency: rows(d.byUrgency, 'urgency'),
    requestsByStatus: status,
    monthlyTrend: rows(d.monthlyTrend, 'month', 'requests'),
  }
}
