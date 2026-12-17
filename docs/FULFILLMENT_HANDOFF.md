# Fulfillment handoff for Member 3

Import `fulfillRequest(requestId, { actor, confirmations, note, hooks })` from
`backend/src/services/fulfillmentService.js`. The actor comes from authenticated
`req.user`. Each confirmation contains a donor profile ID and positive whole
units. IDs must be distinct. For a new fulfillment, the sum may be below the
requested units but cannot exceed them. The optional note is capped at 250
characters and recorded on each new status history entry.

The service returns `{ request, donations, alreadyFulfilled }`. The request and
donations are internal objects with MongoDB `_id` and Date values. Use the
explicit DTO in [API_CONTRACT.md](API_CONTRACT.md) to select public fields.
Serialize IDs as strings and timestamps as UTC ISO 8601. The replay response
returns the originally recorded donations, even if new syntactically valid
confirmations differ. The replay does not apply them or repeat side effects.

~~~js
const { request, donations, alreadyFulfilled } = await fulfillRequest(req.params.id, {
  actor: req.user,
  confirmations: validatedBody.confirmations,
  note: validatedBody.note,
});
// Map these fields to the fulfillment DTO before passing it to sendSuccess.
~~~

Use authentication before calling the service. Pass only the validated body
fields shown above. Keep hooks out of route inputs.

| Status | Meaning |
| --- | --- |
| 400 | Malformed request ID |
| 401 | Route authentication failed |
| 403 | Actor is not active hospital staff for the owning approved hospital |
| 404 | Request or referenced donor is missing |
| 409 | Request is expired or cannot transition, a donor has no accepted response, or existing records conflict |
| 422 | Invalid confirmations or note, duplicate donor IDs, or total over requested units for a new fulfillment |

The transaction checks expiry internally and conditionally updates the request
using its current status and expiry. From open it records open → matched →
fulfilled; from matched it records matched → fulfilled. Request status and
history, donations, notifications, and the audit entry commit atomically.
Responses stay accepted. A Donation represents confirmation. Each confirmed
donor gets a `requestFulfilled` notification addressed to their linked user
with generic text. The audit snapshots contain only `status`. Concurrent
callers replay the committed outcome. A donation duplicate key aborts the
attempt and triggers a fresh read. If no committed fulfillment exists, the
service returns 409 because there is no completed outcome to replay.

Mongoose 9 [Connection.transaction](https://mongoosejs.com/docs/api/connection.html#Connection.prototype.transaction())
wraps the driver's `session.withTransaction()`. The [MongoDB callback API](https://www.mongodb.com/docs/manual/core/transactions-in-applications/)
retries the transaction on transient transaction errors and retries commit
on an unknown commit result, within driver retry limits. Transaction hooks
can run again when the driver retries, so use them only for testing.

## T-06 failure injection

A test can supply `hooks: { afterStep(step) { if (step === 7) throw new Error('forced failure'); } }`.
Alternatively, set `FAIL_AFTER_STEP` to a digit from 1 to 9 in the service
process. Production ignores the environment variable. Remove the variable
before happy-path verification.

The step numbers correspond to request and access read (1), replay lookup (2),
eligibility and unit checks (3), history preparation (4), request update (5),
donor and accepted-response checks (6), donations (7), notifications (8),
and audit log (9). Replay exits at step 2.

## Local replica set

Use a development Atlas replica set, including the free tier, or start an
isolated local single-node replica set. A standalone mongod cannot execute
these transactions. The test suite creates and drops a randomly named
database using the URI you supply. Use local or disposable development
credentials with permission to create and drop that database.

PowerShell terminal 1, with MongoDB binaries on PATH:

~~~powershell
$fulfillmentDbPath = Join-Path $env:TEMP 'bloodlink-fulfillment-rs'
New-Item -ItemType Directory -Force $fulfillmentDbPath
mongod --dbpath $fulfillmentDbPath --bind_ip 127.0.0.1 --port 27018 --replSet bloodlinkRs
~~~

PowerShell terminal 2, initialize once and then run the tests after the node
becomes primary:

~~~powershell
mongosh "mongodb://127.0.0.1:27018/?directConnection=true" --eval 'rs.initiate({_id:"bloodlinkRs",members:[{_id:0,host:"127.0.0.1:27018"}]})'
Set-Location C:\Gul\BloodLink\backend
$env:BLOODLINK_FULFILLMENT_TEST_URI = 'mongodb://127.0.0.1:27018/?replicaSet=bloodlinkRs'
npm.cmd run lint
npm.cmd test -- test/fulfillment.test.js
~~~
