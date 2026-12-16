# BloodLink backend

Copy `.env.example` to `.env` in this directory and set `MONGODB_URI` to the
Atlas driver URI for `bloodlink_app`. Keep `DB_NAME=bloodlink_dev`. Use only
synthetic application data and keep the URI in server-side environment variables.

Run `npm start` locally. The app starts listening after MongoDB connects.
`GET /api/v1/health` checks API liveness. `GET /api/v1/health/ready` checks
whether the MongoDB connection is available and returns HTTP 503 if it is
unavailable.

Vercel imports `src/app.js`. Add `MONGODB_URI` and `DB_NAME` to the backend
deployment environment and apply `requireDatabase` to routes that need MongoDB.
Warm invocations in the same process share the cached connection promise.
A fresh process opens its own pool of up to five connections.

The demo may use an Atlas IP access entry of `0.0.0.0/0` for Vercel deployments
without fixed egress IP addresses. This permits connection attempts from any
IPv4 address. The database user is scoped to `readWrite` on `bloodlink_dev`.
For local development with Compass, the current public IP entry is sufficient.

## Passwords and access tokens

`src/services/authService.js` uses bcrypt with a fresh salt per password.
`BCRYPT_SALT_ROUNDS` defaults to 12. User queries exclude `passwordHash` by
default. Login explicitly selects it for comparison and returns an allowlisted
user object.

BloodLink uses HS256 because the same backend signs and verifies its tokens
with a server-only secret. Verification allows only HS256 and checks expiry.
The token includes the user ID, role, account status, and JWT timestamps.
A signed JWT can be decoded by whoever holds it, so exclude email, phone,
passwords, hashes, and other profile information. Small tokens also keep
the authorization header short.

For the course deployment, use access tokens only with the configured
one-hour expiry and sign in again after expiry. Serverless instances can
verify the same token independently. Refresh tokens make sessions smoother
but require secure storage, rotation, and revocation across instances.
For protected operations, check current account and hospital approval
status server-side because token claims can become stale.

## Model integrity

The eight Mongoose models are in `src/models` and exported from
`src/models/index.js`. Shared enum values live in `src/shared/constants.js`.

Call `assertExists(Model, id)` in service write paths before setting or changing
references. This includes donor ownership, hospital staff membership, request
ownership, responses, donations, notification recipients, and audit targets
that are expected to exist. Check optional references only when supplied. An
audit entry about a deletion can preserve the old ID as historical evidence.
When the write is transactional, pass `{ session }` to the helper and use
the same session for the writes. Routes that already load the referenced document
with the correct scope can reuse that lookup.

Existence alone gives no permission to use a record. Check the current user
role, account status, ownership, and business rules in the service. Coordinate
deletion with dependent writes or use soft deletion to avoid orphaning references.

Member 3 should call `canTransition(from, to)` before lifecycle writes and
condition each update on the expected current state. Persist status and history
together. Fulfillment also requires accepted responses and an expiry check within
the transaction. When the fulfillment endpoint accepts an eligible open request,
record the `open → matched → fulfilled` steps in the same transaction. Handle
idempotent retries by returning the existing outcome.

Unique index declarations for email, donor user ID, and request/donor responses
must be present in Atlas before relying on them. A pre-write lookup cannot prevent
concurrent duplicates. Keep duplicate-key handling and use `runValidators: true`
for update methods where supported. Use service checks for cross-field rules
and explicit DTOs for privacy when reading lean documents or aggregations.

## Collection validation and FR-14 evidence

Run `npm.cmd run validators:apply` from `backend` in regular PowerShell. The
script uses the database selected by `DB_NAME` and creates missing collections.
It compares existing validators with the desired configuration and uses
`collMod` only when a validator or its enforcement settings differ.
All eight run with `validationLevel: "strict"` and `validationAction: "error"`.
Rerunning the script applies the same rules. It does not build indexes or
retroactively validate stored documents. Existing documents must meet the
validator when updated.

If Atlas reports a denied `collMod` operation, use migration credentials with
permission to list and create collections and run `collMod` on the affected
collection. Atlas supports a custom role with the `COLL_MOD` action scoped to
that collection. Keep routine application access on its regular role. Run the
validator installer by itself to diagnose a schema change before seeding.

For the Step 12 hospital status migration, an Atlas project user who can edit
collection validation can use **Data Explorer → bloodlink_dev → hospitals →
Validation**. Update only `$jsonSchema.properties.approvalStatus.enum` to
`["pending", "approved", "rejected", "suspended"]` and keep the validation
settings at **Strict** and **Error**. Click **Update**, then rerun the
installer to confirm the saved validator matches the project.

Mongoose validates writes through the model before sending them to MongoDB.
It checks input formatting and the rule that a new request needs a future
expiry. MongoDB also checks final BSON document shape on direct inserts and
updates, including enums, coordinate bounds, and integer units from 1 to 100.
The database validator accepts past valid timestamps so existing requests can
expire. Creation-time expiry and authorized workflow transitions are checked
by the application. The API returns HTTP 422 for model validation and MongoDB
validation error 121. A direct mongosh insert receives MongoDB code 121.

For the Mongoose screenshot, run this from `backend` in PowerShell:

```powershell
npm.cmd test -- --runTestsByPath test/validation.test.js --verbose
```

Capture the passing line for `bloodGroup Z+`. For MongoDB, connect using
mongosh or the Compass embedded shell, then run:

```javascript
use bloodlink_dev
load("C:/Gul/BloodLink/backend/scripts/verifyValidators.mongosh")
```

If the embedded shell cannot load a local file, paste the script contents
after selecting the database. The script tries `Z+`, zero units, and an
unknown status separately and together. It runs each probe in a transaction
and never commits it. Capture the `PASS` lines with code 121. Keep the
connection dialog and credentials outside the screenshots.

## GeoJSON and donor privacy

Use `isValidCoordinates(coordinates, PAKISTAN_BOUNDS)` in API input validation
for the Pakistan demo, then use `toPoint(lng, lat, PAKISTAN_BOUNDS)` to build the
point. The shared Mongoose `pointSchema` validates the world limits everywhere.
The optional regional box catches plausible numeric pairs with swapped axes.
Pass another box for a different service area. A bounding box checks coordinate
order and coarse coverage. It does not verify city limits or a user's address.

| Synthetic map anchor | `[longitude, latitude]` |
|---|---|
| Karachi | `[67.0011, 24.8607]` |
| Lahore | `[74.3587, 31.5204]` |
| Islamabad | `[73.0479, 33.6844]` |

- **Store** an area-level donor point rounded with `approximateLocation(point)`
  before writing, along with city, `locationVisible`, and `consentUpdatedAt`.
  Prefer asking for an area or city point in the first place. Keep exact home
  coordinates out of stored fields, logs, and audit snapshots. Hospitals and
  collection sites can retain their public site points.
- **Use** the rounded donor point for distance matching only when location
  visibility is enabled and availability and exact blood group match.
  `kmToMeters()` converts API radii for MongoDB, and `metersToKm()` converts
  reported distances back to kilometers.
- **Show** city and rounded distance in current match DTOs. The donor model
  omits its point on normal JSON serialization. The donor's own profile may
  return the stored approximate point through its explicit DTO. If a future
  public donor map is approved, require location consent and use
  `approximateLocation(point, 2, { jitter: true })` for any displayed point.
  Omit donor location data from shared DTOs when consent is withdrawn.
- Two decimals give an area-level grid, roughly 1 km per step in latitude,
  with longitude spacing varying by latitude. Jitter is fixed per rounded
  cell, so repeated renders do not reveal a more precise point. It is only
  a display adjustment. Avoid using it for matching or treating it as anonymity.

## Index installation and query plan

Run `npm.cmd run indexes:create` in `backend` against the database in
`DB_NAME`. On a fresh database, install the collection validators first.
The installer builds the indexes declared by the models and can be rerun.
It leaves existing indexes in place. Production and Vercel disable Mongoose
automatic index and collection creation.

For compound indexes, **E** is an equality filter, **S** is sorting, and **R**
is a range predicate. An omitted leading equality field can limit index
support for sorting. Partial indexes require a query that implies their
filter. The geospatial indexes serve spatial queries directly.

| Collection | Index | Query served and ordering |
|---|---|---|
| `users` | `{ email: 1 }` unique | `findOne({ email })` finds the sign-in account by canonical email and enforces uniqueness. |
| `users` | `{ role: 1, accountStatus: 1 }` | `find({ role, accountStatus })` serves admin account queues with equality on both fields. |
| `donors` | `{ userId: 1 }` unique | `findOne({ userId })` serves `/donors/me` and enforces one profile per account. |
| `donors` | `{ location: "2dsphere" }` | `$geoNear` with `key: "location"` returns nearest donor points within `maxDistance`. |
| `donors` | `{ bloodGroup: 1, availability: 1 }` partial | `find({ bloodGroup, availability: true, locationVisible: true })` serves exact-group candidate scans with E/E and the consent filter. |
| `hospitals` | `{ location: "2dsphere" }` | `find({ location: { $geoWithin: { $geometry: viewport } } })` finds hospitals within a map polygon. |
| `hospitals` | `{ approvalStatus: 1 }` | `find({ approvalStatus: "pending" })` serves the hospital approval queue. |
| `bloodRequests` | `{ hospitalId: 1, createdAt: -1 }` | `find({ hospitalId }).sort({ createdAt: -1 })` serves the owning hospital's newest requests with E → S. |
| `bloodRequests` | `{ bloodGroup: 1, status: 1, urgency: 1 }` | `find({ bloodGroup, status, urgency })` serves request list filters with E/E/E. |
| `bloodRequests` | `{ location: "2dsphere" }` | `find({ location: { $geoWithin: { $geometry: viewport } } })` serves the request map polygon filter. |
| `bloodRequests` | `{ expiresAt: 1 }` | `find({ expiresAt: { $lte: now }, status: { $in: ["open", "matched"] } })` serves the expiry sweep with a deadline range scan. It preserves records for history. |
| `bloodRequests` | `{ createdAt: -1, _id: 1 }` partial | `find({ status: { $in: ["open", "matched"] }, hidden: false, expiresAt: { $gt: now } }).sort({ createdAt: -1, _id: 1 })` serves active browse ordering; expiry remains a residual range filter. |
| `donorResponses` | `{ requestId: 1, donorId: 1 }` unique | `findOne({ requestId, donorId })` serves response upserts with E/E and enforces one response per donor and request. |
| `donorResponses` | `{ donorId: 1, respondedAt: -1 }` | `find({ donorId }).sort({ respondedAt: -1 })` serves donor response history with E → S. |
| `donations` | `{ requestId: 1, donorId: 1 }` unique | `findOne({ requestId, donorId })` serves fulfillment retries with E/E and prevents duplicate confirmations. |
| `donations` | `{ donorId: 1, confirmedAt: -1 }` | `find({ donorId }).sort({ confirmedAt: -1 })` serves donation history with E → S. |
| `donations` | `{ requestId: 1 }` | `find({ requestId })` serves fulfillment reconciliation with a single-field index; the unique compound index shares this prefix. |
| `notifications` | `{ recipientUserId: 1, isRead: 1, createdAt: -1 }` | `find({ recipientUserId, isRead: false }).sort({ createdAt: -1 })` serves unread notifications with E/E → S. |
| `auditLogs` | `{ entityType: 1, entityId: 1 }` | `find({ entityType, entityId })` serves the audit trail for a record with E/E. |
| `auditLogs` | `{ actorId: 1, timestamp: -1 }` | `find({ actorId }).sort({ timestamp: -1 })` serves actor history with E → S. |

Verify the indexes from a connected mongosh session:

```javascript
use bloodlink_dev
db.donors.getIndexes()
db.donors.getIndexes().filter(({ key }) => key.location === "2dsphere")
for (const name of [
  "users", "donors", "hospitals", "bloodRequests",
  "donorResponses", "donations", "notifications", "auditLogs"
]) {
  print(name);
  printjson(db.getCollection(name).getIndexes());
}
```

## Synthetic fixtures

### Proximity query evidence

From mongosh connected to the seeded cluster, run:

```javascript
use bloodlink_dev
load("C:/Gul/BloodLink/backend/scripts/verifyGeoNear.mongosh")
```

The [read-only script](scripts/verifyGeoNear.mongosh) shows the full aggregation
and prints the seeded boundary donor's `distanceMeters`, its exclusion at
9,999.99 m, and the `GEO_NEAR_2DSPHERE` stage from
`db.donors.explain("executionStats").aggregate(pipeline)`. It uses the stored
fixture coordinates even if the fixture request's deadline has passed. The
HTTP route still enforces expiry and returns rounded `distanceKmApprox`
instead of the internal meter value.

`$geoNear` must be first and uses the `location` geospatial index. It
computes distances within the aggregation so BloodLink can filter linked
accounts, project safe fields, and paginate. `$near` is a find predicate
that sorts by distance and cannot be used in an aggregation pipeline.
`$geoWithin` filters membership in a region without distance ordering.
[MongoDB geospatial query reference](https://www.mongodb.com/docs/manual/reference/operator/aggregation/geonear/)

Atlas Free clusters cap aggregation pipelines at 50 stages and do not spill
aggregation work to disk. Keep the radius and page size bounded and check
`explain` before increasing the search workload.
[Atlas Free Cluster Limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

### Generate fixture data

T-04 is covered by `test/matches-seeded.test.js`. Set
`BLOODLINK_MATCH_TEST_URI` to a disposable MongoDB server and run
`npm.cmd test -- --runTestsByPath test/matches-seeded.test.js`. The test
loads the checked-in fixtures into a uniquely named test database, checks
the radius boundary and repeatable, disjoint pages, then drops that database.

Run these from `backend`:

```powershell
python -m pip install -r scripts/requirements.txt
python scripts/generate_data.py
```

The generator writes eight collection files plus `fixtures.json` and
`duplicateEmailAttempt.json` in `scripts/data/`. The latter two are test
metadata and must stay out of the database. Expect 1,000 donors in 14 Pakistani
cities, 50 hospitals, 500 requests, and 250 donations. Faker supplies names.
Emails use `example.test`, phone values use a synthetic `+92 000-` pattern,
and donor coordinates are rounded to two decimals.

Both Faker and Python use seed 42. The Faker version and default fixture
clock are fixed. Use `--as-of <UTC ISO timestamp>` to generate a new timeline.
The near-expiry fixture expires 45 seconds after that clock. For a live demo,
reuse a single explicit UTC timestamp for the run and take the seed/import
time into account. Historical records retain their intentionally past dates.

`fixtures.json` records the donor without a point, the request/donor pair
designed at the 10 km boundary, the request with no nearby donors, and the
near-expiry request ID. Use a distance tolerance when comparing the boundary
fixture to a geospatial query's distance output.

All users have a `demoPassword` marked **SYNTHETIC ONLY**. The Node importer
must hash it with bcrypt, store the result as `passwordHash`, and omit
`demoPassword` from stored documents. It must convert ObjectId and date strings
to BSON types and preserve the historical request states. The generator writes
JSON only. The rejected hospital state is now distinct from suspension, so
reapply the collection validators before importing these fixtures into Atlas.

## Step 26 analytics verification

In Compass, connect to the seeded development database, open the embedded MongoDB
shell, and paste the entire contents of `scripts/verifyAnalytics.mongosh`.
The shell prints all six read-only results together. Use the same filters
when calling the service. The script selects `bloodlink_dev`; edit the database
name in the script if your seeded database has a different name.

The service accepts `{ from, to, city }`, with native Date values for the
inclusive UTC start and exclusive UTC end, and an exact collection-site city.
Hidden requests are excluded. Blood group, city, urgency and status counts are
sorted by descending count and then by their group key. Cities are capped at 20.
Top hospitals are capped at 10 and use hospital ID to break ties. The monthly
trend returns 12 UTC calendar buckets through the current partial month,
including zeroes, and uses the date filters to narrow that window. Pass the same
reference time as the second argument to `monthlyRequestTrend` when comparing
historical output. Other reports cover the supplied date range, or all visible
history when no range is supplied.

For T-09, compare each block to the corresponding service result. When the
admin API is wired, use the same explicit date bounds and compare the fields
the endpoint exposes. The endpoint's contracted monthly series is scoped to its
selected date range, so compare it to the corresponding months from the rolling
service output. For seeded data outside the current rolling year, set the
reference time after a seeded request month to see nonzero trend buckets.

Existing request indexes do not have a usable leading key for a cross-hospital,
all-status date or city filter. Grouping and sorting the computed counts are
aggregation work. The hospital lookup can use the default `hospitals._id`
index. Check the Atlas query plan with
`db.bloodRequests.explain("executionStats").aggregate(pipeline)` in the selected
database when measuring performance.

## FR-15 / T-10 index performance evidence

From `backend` in PowerShell, set a fresh database name on your development
MongoDB cluster. The configured MongoDB user needs read/write and index
management privileges on that benchmark database. The scripts refuse the app
database, `bloodlink_dev`, and any existing unmarked database. Run only one
benchmark process per database at a time. The benchmark replaces its synthetic
fixtures between runs.

~~~powershell
$env:BENCH_DB_NAME = 'bloodlink_bench'
npm.cmd run perf:explain
~~~

This runs the normal fixture size and then the default scaled size. To change
the scaled counts, pass flags after `--`. To only load a scaled dataset and
restore its schema indexes, use `perf:scale` with the same flags.

~~~powershell
npm.cmd run perf:explain -- --donors 20000 --bloodRequests 5000 --donorResponses 20000 --notifications 20000
npm.cmd run perf:scale
~~~

The output path is printed at the end. Save the generated `summary.md` and
`results.json` for the report. Each dataset folder has eight raw explains per
query and variant, including the untimed warm-up. The median comes from the
other seven server execution times. A zero-ms indexed median does not support
a speedup ratio. The indexed find runs use explicit hints to compare against
the selected target. Other indexes remain in place in the baseline, so it can
use an alternative index. Geo checks report cursor statistics, not endpoint
latency. The unindexed spatial candidate scan and full indexed aggregation
have different output and work, so no geo speedup is calculated. Scaled
responses and notifications are synthetic workload records, not clinical
workflow fixtures.

**Screenshots.** Capture the summary table with both sizes and the Geo
comparison note. In Compass's embedded shell, paste the generated
`scaled/compass-input.js`, then paste the block in
`scripts/performance/explainBenchmark.mongosh`. The scaled data remains loaded
after the Node benchmark. The shell prints one explain per variant for
screenshots. Capture the before/after winning plans and
`totalDocsExamined`, `totalKeysExamined`, and `nReturned`. Capture
`GEO_NEAR_2DSPHERE` for indexed matching, `COLLSCAN` for the spatial
baseline, and `active_requests_createdAt_id` for the active listing.

Indexes are restored in `finally` after each comparison. A hard process kill
or lost connection can prevent cleanup. Rerun the benchmark or use the
following explicit benchmark-only repair command, which uses the same index
declarations and checks the database before connecting.

~~~powershell
npm.cmd run indexes:create -- --bench
~~~

Generated artifacts are ignored. To commit a chosen summary, explicitly stage
that one file with `git add -f -- scripts/performance/results/<timestamp>/summary.md`.
