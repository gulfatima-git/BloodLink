# BloodLink analytics definitions

## Reporting cohort

The three outcome metrics use visible, non-draft requests. BloodLink's workflow
publishes a draft by moving it to open, so open, matched, fulfilled, cancelled
and expired requests all count as published. Requests hidden by moderation
are excluded. Optional filters use the request's creation date and its
collection-site city. The start is inclusive, the end is exclusive, and the
city match is exact. Request and response statuses are their current stored
values at report time. The date bounds select requests and do not cut off
responses recorded later for those requests.

| Metric | Calculation | Empty cases |
| --- | --- | --- |
| Fulfillment rate | Requests currently fulfilled ÷ published requests. Calculate per blood group using only that group's requests. | A zero denominator gives null. Groups with no published requests are omitted. |
| Response rate | Published requests with at least one response currently marked accepted ÷ published requests. Each request counts once, even with multiple accepted responses. | Zero when the cohort contains requests but none has an accepted response. Null when the cohort is empty. |
| Average responses per request | All stored donor response records linked to the cohort ÷ published requests. Accepted, declined and withdrawn records all count. | Unanswered requests contribute zero responses and stay in the denominator. Null when the cohort is empty. |
| Average time to first response | For each request with a valid response timestamp, take the earliest respondedAt across all response statuses, subtract the request createdAt, and convert milliseconds to minutes. Average those per-request intervals. | Unanswered requests and requests without a valid timestamp are excluded from the timing average. Null when there are no valid intervals. Timestamps before request creation are ignored for timing only. A response recorded at creation contributes zero minutes. |

A response is one stored request–donor record. Changing its decision does
not add a record or change when the donor first responded. Ratios are
returned from 0 to 1. Show them as percentages in charts. Display null as
unavailable and retain zero as a numeric result. The service keeps fractional
minutes for display rounding.

## Hand check

All three visible published requests below were created at 10:00 on the same UTC day.

| Request | Group | Status | Stored responses |
| --- | --- | --- | --- |
| A | O+ | fulfilled | declined at 10:04, accepted at 10:10 |
| B | O+ | open | none |
| C | A+ | cancelled | withdrawn at 10:16 |

- Fulfillment rate is 1/3 overall, 1/2 for O+, and 0/1 for A+.
- Response rate is 1/3. Request A contributes once.
- Average responses per request is 3/3 = 1.
- Average first-response time is (4 + 16)/2 = 10 minutes. Request B stays in the published cohort but contributes no time.

The backend entry point is `requestOutcomeMetrics({ from, to, city })` in
`backend/src/services/analyticsService.js`.
