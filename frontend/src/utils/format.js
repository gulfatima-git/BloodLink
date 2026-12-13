export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' }).format(date)
}

export function formatDistanceKm(km) {
  if (km == null || Number.isNaN(Number(km))) return 'Distance unavailable'
  return `${Number(km).toFixed(1)} km`
}

export function toDateTimeLocal(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function publicDonorName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'Potential donor'
  if (parts.length === 1) return parts[0]
  return `${parts[0]} ${parts[parts.length - 1].slice(0, 1)}.`
}

export function formatCoordinates(location) {
  const pair = location?.coordinates
  if (!Array.isArray(pair) || pair.length < 2) return 'Not set'
  return `[${Number(pair[0]).toFixed(5)}, ${Number(pair[1]).toFixed(5)}]`
}
