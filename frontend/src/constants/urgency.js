/** Urgency values are a provisional frontend enum. The SRS requires the field but does not list allowed values. */
export const URGENCY_LEVELS = [
  { value: 'routine', label: 'Routine' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'critical', label: 'Critical' },
]

export function urgencyLabel(value) {
  return URGENCY_LEVELS.find((item) => item.value === value)?.label || value || '—'
}

export function isUrgency(value) {
  return URGENCY_LEVELS.some((item) => item.value === value)
}
