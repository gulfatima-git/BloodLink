import { Badge } from '@/components/ui/badge'
import { REQUEST_STATUS_LABELS, RESPONSE_STATUS_LABELS } from '@/constants/requestStatus'
import { urgencyLabel } from '@/constants/urgency'

const REQUEST_VARIANTS = {
  draft: 'secondary',
  open: 'info',
  matched: 'warning',
  fulfilled: 'success',
  cancelled: 'secondary',
  expired: 'destructive',
}

const RESPONSE_VARIANTS = {
  accepted: 'info',
  declined: 'secondary',
  withdrawn: 'warning',
  confirmed: 'success',
}

const URGENCY_VARIANTS = {
  routine: 'secondary',
  urgent: 'warning',
  critical: 'destructive',
}

export function StatusBadge({ status }) {
  return <Badge variant={REQUEST_VARIANTS[status] || 'outline'}>{REQUEST_STATUS_LABELS[status] || status}</Badge>
}

export function ResponseBadge({ status }) {
  if (!status) return <Badge variant="outline">No response</Badge>
  return <Badge variant={RESPONSE_VARIANTS[status] || 'outline'}>{RESPONSE_STATUS_LABELS[status] || status}</Badge>
}

export function UrgencyBadge({ urgency }) {
  return <Badge variant={URGENCY_VARIANTS[urgency] || 'outline'}>{urgencyLabel(urgency)}</Badge>
}

export function ApprovalBadge({ status }) {
  if (status === 'approved') return <Badge variant="success">Approved</Badge>
  if (status === 'rejected') return <Badge variant="destructive">Rejected</Badge>
  if (status === 'suspended') return <Badge variant="destructive">Suspended</Badge>
  if (status === 'pending') return <Badge variant="warning">Approval pending</Badge>
  return <Badge variant="outline">Unknown approval status</Badge>
}
