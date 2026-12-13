/**
 * Provisional request lifecycle from SRS section 4.1.
 * The WBS lists pending / matched / fulfilled / cancelled / expired.
 * This frontend uses the SRS states and records the difference in the README.
 */
export const REQUEST_STATUSES = [
  'draft',
  'open',
  'matched',
  'fulfilled',
  'cancelled',
  'expired',
]

export const REQUEST_STATUS_LABELS = {
  draft: 'Draft',
  open: 'Open',
  matched: 'Matched',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

export const RESPONSE_STATUSES = ['accepted', 'declined', 'withdrawn', 'confirmed']

export const RESPONSE_STATUS_LABELS = {
  accepted: 'Accepted',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
  confirmed: 'Confirmed',
}

export const ACTIVE_REQUEST_STATUSES = ['open', 'matched']

export function isTerminalRequestStatus(status) {
  return status === 'fulfilled' || status === 'cancelled' || status === 'expired'
}

/**
 * Read-time expiry from SRS FR-16. Stored status stays unchanged until the
 * backend cleanup runs; open and matched requests past expiresAt behave as expired.
 */
export function effectiveRequestStatus(request, now = new Date()) {
  if (!request) return ''
  if (
    request.status === 'fulfilled' ||
    request.status === 'cancelled' ||
    request.status === 'expired' ||
    request.status === 'draft'
  ) {
    return request.status
  }
  if (request.expiresAt && new Date(request.expiresAt).getTime() <= now.getTime()) {
    return 'expired'
  }
  return request.status
}
