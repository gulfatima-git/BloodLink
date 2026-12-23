# Request coordination and notifications (Member 3)

**Author:** Uliya Bakhtawar (Role 3 - Request Coordination)

Implements WBS Role 3 and SRS FR-06, FR-08, FR-09, FR-11, FR-16 and FR-19 on top of the
shared Member 1 models, auth guards and fulfillment transaction. All examples use synthetic data.

## Routes

All routes are under `/api/v1`, use the standard envelope and return `Cache-Control: no-store`.

| Method and path | Caller | Notes |
|---|---|---|
| `GET /requests` | Any active role | `scope=open` (default), `mine` (approved hospital), `all` (admin). Filters `bloodGroup`, `city`, `urgency`, `status`; `sort` by `createdAt`, `updatedAt`, `expiresAt`. Donors in `scope=open` see only their own blood group, and each row has `myResponse`. `mine`/`all` rows add `hidden`, `responseCount`, `acceptedCount`. |
| `POST /requests` | Approved hospital | Creates an `open` request with a creation history entry and `request.created` audit event. |
| `GET /requests/:id` | Owner hospital, admin, donor | Owner/admin view adds `hidden`, counts, `statusHistory` and `donations`. Donors can read a visible, published request of their own blood group that is active, or one they responded to; the donor view adds `myResponse` and omits history. Anything else returns 404. |
| `PATCH /requests/:id` | Owner hospital or admin | Field edit (`units`, `urgency`, `expiresAt`) on an unexpired `open` request, audited as `request.updated`. `{ "status": "cancelled", "note"? }` cancels an unexpired `open`/`matched` request. Mixing the two is 422. Other states return 409. |
| `POST /requests/:id/responses` | Donor | `accepted`, `declined` or `withdrawn`. One row per donor and request. 201 on first creation, 200 on update or identical retry. |
| `GET /requests/:id/responses` | Owner hospital, or admin (read-only) | Adds donor `bloodGroup`, `city`, `confirmed` and `confirmedUnits`. No names, phone numbers, emails or coordinates. |
| `POST /requests/:id/fulfill` | Owner hospital only | Wraps `fulfillRequest` from `fulfillmentService.js`. Body `{ confirmations: [{ donorId, units }], note? }`. Response DTO as in API_CONTRACT.md. |
| `GET /notifications` | Any active role | Recipient-scoped. `unread=true/false`, paging, `sort=createdAt`. `meta.unreadCount` is always included so a poller needs one call. |
| `PATCH /notifications/:id/read` | Recipient only | Idempotent; repeat calls return the first `readAt`. Other users' IDs return 404. |
| `GET /responses/me` | Donor | Own responses with a `request` summary. `status` may also be `confirmed` (a donation was recorded). |
| `GET /donations/me` | Donor | Own confirmed donations with `hospitalName`, `bloodGroup`, `city`. Staff user IDs are not returned. |
| `POST /admin/requests/expire-overdue` | Admin | Runs one expiry batch (up to 100) and returns `{ checked, expired }`. |

Malformed IDs return 400. Invalid, unknown or repeated query keys return 422.

## State model

Transitions follow `REQUEST_STATUS_TRANSITIONS` in `utils/statusTransitions.js`:
`open → matched` on the first donor acceptance, `open|matched → cancelled` by the owner or an
admin, `matched → fulfilled` through the fulfillment transaction (it records `open → matched →
fulfilled` when needed), and `open|matched → expired` at `expiresAt`. Terminal states reject
edits, cancellation, responses and fulfillment with 409.

Every transition appends `{ from, to, changedBy, changedAt, note }` to `statusHistory`
(`changedBy: null` for system expiry) and writes an audit event in the same transaction.
The API maps history entries to `{ from, status, at, changedBy, actorRole, note }`.

A withdrawal does not move `matched` back to `open`, because the shared transition table has
no `matched → open` edge. A matched request with no remaining accepted response stays matched;
it can still receive acceptances, be cancelled or expire.

## Duplicate and concurrent responses (T-05)

`submitResponse` runs in a transaction: it reads the existing row, returns it unchanged for an
identical status, and otherwise upserts on the unique `{ requestId, donorId }` index. Concurrent
first clicks conflict inside MongoDB and the driver retries the transaction, which then sees the
row and replays it. The `open → matched` update is conditional on `status: 'open'`, so two donors
accepting at once produce one history entry.

## Drafts and publication

Pending and approved hospital staff can save drafts. Pending staff can list, read and edit only their own drafts. Approval gates publication. The server rechecks the deadline and writes the state transition and audit record in one transaction. Publication notifications run only after the update commits. Active request creation still publishes directly.

## Notifications

| Event | Recipients | Type |
|---|---|---|
| Donor accepts | Hospital staff | `requestMatched` |
| Donor declines or withdraws | Hospital staff | `donorResponded` |
| Request published | Nearby eligible donors from the matching pipeline | `requestPublished` |
| Request cancelled | Donors with an accepted response | `requestCancelled` |
| Request fulfilled | Confirmed donors (inside the transaction) and other accepted donors (after commit) | `requestFulfilled` |
| Request expired | Hospital staff and donors with an accepted response | `requestExpired` |

Response, expiry and cancellation notifications commit with their workflow events. The
publication and unconfirmed-donor fulfillment follow-up run after commit. Publication notifies up to 100 matching donors
within the default search radius, after the request is saved. An existing database needs
`npm run validators:apply` so it accepts `requestPublished` and `donorResponded`.

## Expiry (FR-16, T-07)

- Read time: lists, detail views, responses and fulfillment treat an open or matched request with
  `expiresAt <= now` as expired. Overdue rows show `status: "expired"` and `storedStatus`.
  Matching (Member 1) already excludes them.
- Persisted: `expireRequest` stores the transition with history, audit and notifications.
  `GET /requests` and `GET /notifications` trigger a bounded sweep (10 requests) at most once a
  minute per server instance. `npm run requests:expire` and the admin endpoint run larger batches,
  for example from a scheduler. Set `REQUEST_EXPIRY_SWEEP=off` to disable the inline sweep.

## Near-real-time updates (FR-19)

Vercel Functions cannot hold sockets, so the frontend uses controlled polling (`hooks/usePolling.js`).
Polling pauses while the tab is hidden and refreshes immediately on focus:

- Notification badge and inbox: every 20 s, one request using `meta.unreadCount`.
- Hospital request detail: request and responses every 15 s while the request is open or matched.
- Donor request detail: request every 20 s while it is open or matched.

The browser test showed a donor acceptance on the hospital page about 14 s later without a reload.

## Frontend integration changes

- `donationService.fulfillRequest` sends `donorId`, `units` and `note` instead of `responseId`.
- `requestService.cancelRequest` sends the cancellation note.
- `responseService` calls `GET /responses/me` and shows an opaque donor reference instead of a name.
- `NotificationContext` polls with `usePolling` and reads `meta.unreadCount`.
- `useLoad` gains a silent `refresh()` for polling; `reload()` is unchanged.
- The hospital fulfillment dialog asks for confirmed units (1 to requested) and lists recorded donations.

## Tests

`backend/test/request-coordination.test.js` (34 tests) covers creation and validation, scope and
visibility rules, concurrent duplicate responses, transitions, cancellation, fulfillment through
HTTP, read-time and persisted expiry, notification privacy and read state, donor history, and
suspended accounts. It needs a replica set:

```bash
cd backend
BLOODLINK_REQUESTS_TEST_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm test -- test/request-coordination.test.js
```

The test creates and drops a randomly named database.

In PowerShell:

```powershell
cd backend
$env:BLOODLINK_REQUESTS_TEST_URI = '<replica set or test cluster URI>'
npm.cmd test -- test/request-coordination.test.js --testTimeout=60000
Remove-Item Env:BLOODLINK_REQUESTS_TEST_URI
```

On Atlas the database user must be able to create and drop databases (for example
`readWriteAnyDatabase` on a test cluster). A user limited to `bloodlink_dev` cannot run it.
Never point the test at a database whose data you want to keep.

## Local pre-deployment verification

- All 191 backend tests passed across 17 suites using an isolated MongoDB replica set. All three replica-set test groups ran, including concurrency, rollback and seeded geospatial checks.
- The synthetic database used all eight strict collection validators and the fixture indexes. Reapplying validators reported all eight already current. A real HTTP walkthrough verified registration, draft visibility, approval, publication, matching, notifications, recipient-only read state, donor response, fulfillment and analytics.
- With frontend mocks disabled, the browser verified pending-hospital sign-in, saving and editing a draft, the disabled publish action before approval, and admin radius filtering. The 10 km map showed 42 matches split into 23 and 19; reducing the radius to 5 km showed 23 matches.
- The frontend production build and lint completed. Lint still reports warnings. The existing target database must have the latest validators applied as part of deployment.
