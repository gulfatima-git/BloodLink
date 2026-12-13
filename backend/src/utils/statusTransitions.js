export const REQUEST_STATUS_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['open']),
  open: Object.freeze(['matched', 'cancelled', 'expired']),
  matched: Object.freeze(['fulfilled', 'cancelled', 'expired']),
  fulfilled: Object.freeze([]),
  cancelled: Object.freeze([]),
  expired: Object.freeze([]),
});

/** Whether the request can move directly between two persisted statuses. */
export function canTransition(from, to) {
  return (
    typeof from === 'string' &&
    typeof to === 'string' &&
    Object.hasOwn(REQUEST_STATUS_TRANSITIONS, from) &&
    REQUEST_STATUS_TRANSITIONS[from].includes(to)
  );
}
