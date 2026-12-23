# BloodLink REST API contract

Version 0.1.0 · 2026-12-14 (Asia/Karachi) · Team agreed

The examples are synthetic fixtures. Postman requests become callable as the routes are implemented.

## URLs and data types

- Base path is `/api/v1`. Use plural nouns for resources and kebab-case for multiword segments. Fixed segments such as `/me` and workflow actions such as `/fulfill` are reserved.
- Use camelCase for JSON and query keys. Send `Content-Type: application/json` with request bodies. GET requests omit bodies. PATCH updates supplied fields only. An empty PATCH body is valid only when the action explicitly allows it.
- Serialize ObjectIds as 24 lowercase hex characters in `id` or `<resource>Id`. A malformed path ID returns `400`. A missing or invisible resource returns `404`.
- Use ISO 8601 UTC with milliseconds and `Z`, for example `2030-01-15T10:00:00.000Z`. The server supplies audit timestamps.
- A GeoJSON Point contains exactly two finite numbers in `[longitude, latitude]` order. Longitude is −180 to 180 and latitude is −90 to 90. Donor input uses area-level points. Request points identify hospitals or collection sites.
- Blood groups are `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, and `O-`. Availability is `available` or `unavailable`. Urgency is `routine`, `urgent`, or `critical`.
- Request states are `draft`, `open`, `matched`, `fulfilled`, `cancelled`, and `expired`. Direct creation produces an open request. Hospital staff can also save drafts and publish them after approval. A first acceptance moves an open request to matched. Open and matched requests are effectively expired at `expiresAt`. Fulfilled, cancelled, and expired requests are terminal.

## Authentication

- Send `Authorization: Bearer <jwt>` on protected calls. Register and login are public. Use HTTPS when deployed.
- JWT claims include `sub` (user ID), `role` (`donor`, `hospital`, `admin`), and `accountStatus` (`pending`, `active`, `suspended`), plus `iat` and `exp` in Unix seconds.
- Verify the JWT signature and expiry, then check current account status and ownership server-side. Derive caller IDs from the authenticated account. Public registration cannot create admins.
- Hospital approval status is `pending`, `approved`, `rejected`, or `suspended`. Publishing and coordination require active staff of an approved hospital. Pending staff can save, list, read and edit their own drafts. Missing or invalid credentials return `401`, role or account restrictions return `403`, and ownership or recipient mismatches return `404` after the role check.

## Envelopes and status codes

- Success uses `{ success: true, data, meta? }`. List responses include top-level `meta`. The existing health routes retain `{ success, status, time }`.
- Errors use `{ success: false, error: { code, message, details? } }`. Validation details are field issues such as `{ path: "units", message: "Must be a positive integer" }`. Branch on HTTP status or machine-readable code. Keep stack traces, credential material, and database internals out of DTOs.

| HTTP | Code | Meaning |
|---|---|---|
| 200 | — | Successful read, update, or idempotent retry |
| 201 | — | Resource created |
| 400 | `BAD_REQUEST` | Malformed JSON or path ID |
| 401 | `UNAUTHORIZED` | Missing, invalid, or expired credentials |
| 403 | `FORBIDDEN` | Role, account status, or approval disallows access |
| 404 | `NOT_FOUND` | Route or visible resource missing |
| 409 | `CONFLICT` | Duplicate, invalid transition, or conflicting retry |
| 422 | `VALIDATION_ERROR` | Field or query validation failed |
| 429 | `RATE_LIMITED` | Auth quota exceeded. Honor `Retry-After` |
| 500 | `INTERNAL_ERROR` | Generic unexpected failure |
| 503 | `SERVICE_UNAVAILABLE` | Required dependency unavailable |

## Pagination, sorting, and filters

- List routes accept `page` (positive integer, default 1) and `limit` (integer 1–100, default 20). `meta` is `{ page, limit, total, totalPages }` after scope and filters. An empty set has `data: []` and zero total pages. A page past the end returns an empty array and the actual metadata.
- Use `sort=createdAt` for ascending and `sort=-createdAt` for descending. Each endpoint lists allowed sort fields. Defaults are `-createdAt` for requests and notifications and `-updatedAt` for responses. Matching always sorts by distance ascending. Break ties by ID ascending.
- Send one value per documented filter. Filters combine with AND. Booleans are `true` or `false`. Encode `+` in blood-group queries, for example `bloodGroup=O%2B`. Reject unknown, repeated, and invalid parameters with `422`. The single analytics report has its own date bounds.

## Ownership and privacy

API owners implement and test backend routes. UI owners consume and verify the DTOs. Member 1 owns shared schemas, auth, matching, and analytics. Member 3 owns request, response, fulfillment, and notification workflows. Member 2 owns donor and hospital screens. Member 4 owns admin screens, maps, and integration.

Match, donor response, and other shared DTOs exclude donor phone numbers, exact home coordinates, email, and addresses. Matches are informational leads filtered by exact blood group, opt-in, availability, and radius. Medical compatibility and eligibility are outside this API. Keep communications in-app and use synthetic data only.

| Method and path | Caller | API owner | UI owner |
|---|---|---|---|
| `POST /auth/register` | Public | Member 1 | Member 2 |
| `POST /auth/login` | Public | Member 1 | Member 2, Member 4 |
| `GET /auth/me`, `POST /auth/logout` | Authenticated account, including pending hospital staff | Member 1 | Member 2, Member 4 |
| `GET /hospitals/me`, `PATCH /hospitals/me` | Linked hospital staff, including pending staff | Member 1 | Member 2 |
| `GET /donors/me` | Donor | Member 1 | Member 2 |
| `PATCH /donors/me` | Donor | Member 1 | Member 2 |
| `GET /admin/donors/:id` | Admin | Member 1 | Member 4 |
| `GET /requests` | Any active role, or pending hospital staff for own drafts | Member 3 | Member 2, Member 4 |
| `POST /requests` | Approved hospital | Member 3 | Member 2 |
| `GET /requests/:id` | Owning hospital, admin, or donor (visible published request). Pending staff can read their own drafts. | Member 3 | Member 2, Member 4 |
| `PATCH /requests/:id` | Owning approved hospital or admin | Member 3 | Member 2, Member 4 |
| `POST /requests/drafts` | Owning pending or approved hospital staff | Member 3 | Member 2 |
| `POST /requests/:id/publish` | Owning approved hospital staff | Member 3 | Member 2 |
| `GET /requests/:id/matches?radiusKm=` | Owning approved hospital or admin (read-only) | Member 1 | Member 2, Member 4 |
| `POST /requests/:id/responses` | Donor | Member 3 | Member 2 |
| `GET /requests/:id/responses` | Owning approved hospital or active admin (read-only) | Member 3 | Member 2 |
| `POST /requests/:id/fulfill` | Owning approved hospital | Member 3 | Member 2 |
| `GET /notifications` | Any active role, recipient-scoped | Member 3 | Member 2, Member 4 |
| `GET /responses/me`, `GET /donations/me` | Donor | Member 3 | Member 2 |
| `POST /admin/requests/expire-overdue` | Admin | Member 3 | Member 4 |
| `PATCH /notifications/:id/read` | Any active role, recipient only | Member 3 | Member 2, Member 4 |
| `PATCH /admin/requests/:id/visibility` | Admin | Member 1 | Member 4 |
| `GET /admin/analytics` | Admin | Member 1 | Member 4 |
| `GET /admin/users`, `PATCH /admin/users/:id/status` | Admin | Member 1 | Member 4 |
| `GET /admin/audit-logs` | Admin | Member 1 | Member 4 |
| `GET /admin/hospitals` | Admin | Member 1 | Member 4 |
| `PATCH /admin/hospitals/:id/reject` | Admin | Member 1 | Member 4 |
| `PATCH /admin/hospitals/:id/approve` | Admin | Member 1 | Member 4 |

## Integration status and handoff

| Owner | Ready for integration | Remaining integration work |
|---|---|---|
| Member 1 | Registration, login, session restore and sign-out, donor and hospital profiles, donor detail for admin, request matching, admin analytics, hospital approval | Apply the updated audit validator before sending an approval note. |
| Member 3 | Request lifecycle, responses, fulfillment route, notifications, expiry, donor history (`GET /responses/me`, `GET /donations/me`). See [REQUEST_COORDINATION.md](REQUEST_COORDINATION.md). | `requestPublished` and `donorResponded` notifications activate once Member 1 adds those values to `NOTIFICATION_TYPES`. |
| Member 2 | Wire existing auth and profile endpoints. Refresh `GET /auth/me` after hospital approval to load the new account and facility state. | Test the request, response, and donation workflows when Member 3 routes land. |
| Member 4 | Wire admin analytics, hospital picker and approval. The approval action accepts an empty body. | Refresh the hospital picker after approval. |

Donors can read `GET /requests/:id` for a visible, published request of their
own blood group that is active, or any request they responded to. The donor DTO
is the browse summary plus `myResponse` and omits status history. The donor
history calls `GET /responses/me` and `GET /donations/me` are paginated and
owner-scoped. Member 3 proposed both in [REQUEST_COORDINATION.md](REQUEST_COORDINATION.md);
Member 2 should confirm the shapes.
The hospital profile's optional `area` is a neighbourhood label. If a request
needs its own area, agree on the request payload and store it on the request
so later hospital profile edits cannot change historical request locations.

## Route guard wiring

Run `authenticate` first on protected routes. Use `authorize('donor', 'hospital', 'admin')`
where the table says **any active role**. Authentication verifies the token and
loads the current role and account status from MongoDB. A pending hospital
can sign in, but `authorize` requires an active account. The rows below
describe how to wire the feature handlers as they are implemented.

| Route | Guards after authentication |
|---|---|
| `POST /auth/register`, `POST /auth/login` | Public. Apply rate limiting and payload validation. |
| `GET /donors/me`, `PATCH /donors/me` | `authorize('donor')`. Scope the profile query to `req.user.id`. |
| `GET /admin/donors/:id` | `authorize('admin')`. Fetch a donor by profile ID and use the redacted admin DTO. |
| `GET /requests` | Any active role. For `scope=mine`, use the hospital identified by staff membership. Pending hospitals only see drafts. For `scope=all`, require admin. |
| `POST /requests` | `authorize('hospital')`, then `requireApprovedHospital`. Take the hospital ID from `req.hospital.id`. |
| `GET /requests/:id`, `PATCH /requests/:id` | Enforce resource visibility on reads and hospital ownership or admin role on edits. Pending staff only read and edit their own drafts. |
| `GET /requests/:id/matches` | `authorize('hospital', 'admin')`, then verify hospital ownership and approval in `findMatchesForRequest`. |
| `GET /requests/:id/responses` | `authorize('hospital', 'admin')` and hospital ownership for hospital callers. |
| `POST /requests/:id/fulfill` | `authorize('hospital')`, then `requireOwnerOrAdmin(loadRequestHospitalId, { ownerType: 'hospital', allowAdmin: false })`. |
| `POST /requests/:id/responses` | `authorize('donor')`. Derive the donor ID from the authenticated account and enforce request visibility and eligibility in the service. |
| `GET /notifications` | Any active role. Scope the list to `req.user.id`. |
| `PATCH /notifications/:id/read` | Any active role, then `requireOwnerOrAdmin(loadNotificationRecipientId, { allowAdmin: false })`. |
| `GET /admin/analytics`, `GET /admin/hospitals`, `PATCH /admin/hospitals/:id/approve` | `authorize('admin')`. |

Validate path IDs before loading ownership. The illustrated loaders return
the owner ID from MongoDB or `null` when the resource is absent. Retain
ownership and expected-state filters in writes. The guards return `401` for
missing or invalid credentials and missing accounts, `403` for role or account
restrictions, and `404` for a missing or out-of-scope resource.

## Endpoint DTO examples

### `POST /auth/register`

The optional top-level `fullName` is trimmed, limited to 120 characters, and saved as the account display name.

Registers a donor or hospital staff account. Public registration accepts only `donor` and `hospital`. Donors start `active`. Hospital users and their hospital start `pending`. For `hospital`, replace `donorProfile` with `hospitalProfile: { name, city, location }`. For `donor`, send `donorProfile: { bloodGroup, city }` with optional `location` and `phone`. Passwords require at least eight characters, including uppercase, lowercase, a digit, and a symbol. Hospital registration includes `data.approvalStatus: "pending"`. Availability and location visibility start off. Registration returns account metadata without issuing a token.

**Request** `POST /api/v1/auth/register`

```json
{
  "email": "donor@example.test",
  "password": "DemoOnly-LongPassword1!",
  "role": "donor",
  "donorProfile": {
    "bloodGroup": "O+",
    "city": "Karachi"
  }
}
```

**Success · 201**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "660000000000000000000001",
      "email": "donor@example.test",
      "role": "donor",
      "accountStatus": "active"
    }
  }
}
```

**Error · 409**

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "An account with that email already exists"
  }
}
```

### `POST /auth/login`

Accepts email and password. Active users and pending hospital staff receive an access token. Hospital logins include `data.approvalStatus` and pending staff lack access to approval-gated operations. Suspended accounts receive `403` after valid credentials. Invalid credentials return the same `401` response for unknown emails and wrong passwords.

**Request** `POST /api/v1/auth/login`

```json
{
  "email": "donor@example.test",
  "password": "DemoOnly-LongPassword1!"
}
```

**Success · 200**

```json
{
  "success": true,
  "data": {
    "accessToken": "<jwt>",
    "tokenType": "Bearer",
    "expiresInSeconds": 3600,
    "user": {
      "id": "660000000000000000000001",
      "email": "donor@example.test",
      "role": "donor",
      "accountStatus": "active"
    }
  }
}
```

**Error · 401**

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid credentials"
  }
}
```

### `GET /auth/me`

Requires a valid bearer token. Returns the current user directly in `data` with
`id`, `email`, `fullName`, `role`, `accountStatus`, `phone`, and `createdAt`.
Donors also receive their own `donor` profile with approximate location.
Hospital staff receive a nested `hospital` profile with `approvalStatus`.
An absent linked profile is returned as null.

### `POST /auth/logout`

Requires a valid bearer token and returns
`{ "success": true, "data": { "loggedOut": true } }`.
The frontend clears its session. The stateless bearer token expires on its
original schedule.

### `GET /hospitals/me` and `PATCH /hospitals/me`

Hospital staff can read and edit their linked facility, including while
approval is pending. Both routes return the same user shape as `GET /auth/me`
with a nested hospital profile. A missing linked hospital returns 404.
Wrong-role and suspended callers receive 403.

PATCH accepts any non-empty subset of `fullName`, `hospitalName`, `phone`,
`address`, `city`, `area`, `location`, and `licenseNumber`. The `location` is a
GeoJSON Point in longitude-latitude order. `fullName` updates the staff user's
display name. `phone` is the facility phone. Approval state and staff
membership are read-only through these routes. Invalid or unsupported input
returns 422.

For an existing MongoDB database, apply the updated collection validators
with `npm run validators:apply` from `backend` before testing profile edits.

### `GET /donors/me`

Reads the donor profile linked to `sub`. The approximate point is visible in the caller's own profile, even when sharing is off.

**Request** `GET /api/v1/donors/me`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000003",
    "bloodGroup": "O+",
    "availability": "available",
    "locationVisible": true,
    "city": "Karachi",
    "approximateLocation": {
      "type": "Point",
      "coordinates": [
        67.07,
        24.91
      ]
    },
    "contactPreference": "inApp",
    "phone": null,
    "consentUpdatedAt": "2030-01-15T10:00:00.000Z",
    "updatedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 404**

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Donor profile not found"
  }
}
```

### `PATCH /donors/me`

The optional `fullName` updates the signed-in donor account display name. It can be submitted on its own. Both donor self-profile responses include the account name and email.

Updates supplied profile fields only. Editable fields are `bloodGroup`, `city`, `availability`, `locationVisible`, `approximateLocation` (or `location`), `contactPreference`, and `phone`. Send at most one location field. A null location is allowed when sharing is off; sharing requires a point. The supported contact preference is `inApp`. The owner can read and update their own phone, or clear it with null. Admin and public views omit phone. An actual change to availability or location visibility updates `consentUpdatedAt`.

**Request** `PATCH /api/v1/donors/me`

```json
{
  "availability": "available",
  "locationVisible": true,
  "approximateLocation": {
    "type": "Point",
    "coordinates": [
      67.07,
      24.91
    ]
  }
}
```

**Success · 200**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000003",
    "bloodGroup": "O+",
    "availability": "available",
    "locationVisible": true,
    "city": "Karachi",
    "approximateLocation": {
      "type": "Point",
      "coordinates": [
        67.07,
        24.91
      ]
    },
    "contactPreference": "inApp",
    "phone": null,
    "consentUpdatedAt": "2030-01-15T10:00:00.000Z",
    "updatedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 422**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "path": "approximateLocation.coordinates",
        "message": "Expected longitude and latitude in range"
      }
    ]
  }
}
```

### `GET /admin/donors/:id`

An active admin can read donor profile metadata by donor profile ID. The
response excludes phone, coordinates, and the linked account ID. Returns
`400` for an invalid ID, `403` for a disallowed role, or `404` for a missing
profile.

### `GET /requests`

Browse visible requests. Default `scope=open` means effective `open` or `matched` and unexpired. `scope=mine` is hospital-only. Approved staff see their hospital's requests in any state. Pending staff only see their own drafts. `scope=all` is admin-only. Filters are `bloodGroup`, `city`, `urgency`, and `status`, intersected with scope. Sort by `createdAt`, `updatedAt`, or `expiresAt`.

**Request** `GET /api/v1/requests?page=1&limit=20&scope=open&bloodGroup=O%2B&sort=-createdAt`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": [
    {
      "id": "660000000000000000000004",
      "hospitalId": "660000000000000000000002",
      "hospitalName": "Synthetic Demo Hospital",
      "bloodGroup": "O+",
      "units": 2,
      "urgency": "urgent",
      "city": "Karachi",
      "location": {
        "type": "Point",
        "coordinates": [
          67.064,
          24.903
        ]
      },
      "status": "open",
      "expiresAt": "2030-01-16T10:00:00.000Z",
      "createdAt": "2030-01-15T10:00:00.000Z",
      "updatedAt": "2030-01-15T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

**Error · 422**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "path": "limit",
        "message": "Must be at most 100"
      }
    ]
  }
}
```

### `POST /requests`

Creates an `open` request owned by the caller's hospital. `units` is a whole number from 1 to 100, `expiresAt` must be in the future, and `location` is the hospital or collection site. Ownership and status are assigned server-side.

**Request** `POST /api/v1/requests`

```json
{
  "bloodGroup": "O+",
  "units": 2,
  "urgency": "urgent",
  "city": "Karachi",
  "location": {
    "type": "Point",
    "coordinates": [
      67.064,
      24.903
    ]
  },
  "expiresAt": "2030-01-16T10:00:00.000Z"
}
```

**Success · 201**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000004",
    "hospitalId": "660000000000000000000002",
    "hospitalName": "Synthetic Demo Hospital",
    "bloodGroup": "O+",
    "units": 2,
    "urgency": "urgent",
    "city": "Karachi",
    "location": {
      "type": "Point",
      "coordinates": [
        67.064,
        24.903
      ]
    },
    "status": "open",
    "expiresAt": "2030-01-16T10:00:00.000Z",
    "createdAt": "2030-01-15T10:00:00.000Z",
    "updatedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 403**

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Hospital approval required"
  }
}
```

### `POST /requests/drafts` and `POST /requests/:id/publish`

Send the same fields as direct creation to save a draft. Pending and approved staff receive `201` with a request in `draft` state. Drafts are excluded from donor browsing, matching and publication notifications. Staff can edit units, urgency and deadline using the request patch endpoint.

Publish with no body as the owning approved hospital. The request must be visible with a future deadline. This returns `200` with the open request and records the transition in status history and audit logs. Repeated publication and invalid draft states return `409`.

### `GET /requests/:id`

Reads a single request within role and ownership scope. Donors use the request summary in the browse response.

**Request** `GET /api/v1/requests/:id`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000004",
    "hospitalId": "660000000000000000000002",
    "hospitalName": "Synthetic Demo Hospital",
    "bloodGroup": "O+",
    "units": 2,
    "urgency": "urgent",
    "city": "Karachi",
    "location": {
      "type": "Point",
      "coordinates": [
        67.064,
        24.903
      ]
    },
    "status": "open",
    "expiresAt": "2030-01-16T10:00:00.000Z",
    "createdAt": "2030-01-15T10:00:00.000Z",
    "updatedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 404**

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Request not found"
  }
}
```

### `PATCH /requests/:id`

Accepts text-free field edits: `units` (whole number from 1 to 100), `urgency`, and `expiresAt` on `draft` or unexpired `open` requests. A separate `{ "status": "cancelled" }` body cancels an `open` or `matched` request. Other transitions use their workflow endpoints. Terminal states reject edits with `409`.

**Request** `PATCH /api/v1/requests/:id`

```json
{
  "urgency": "critical"
}
```

**Success · 200**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000004",
    "hospitalId": "660000000000000000000002",
    "hospitalName": "Synthetic Demo Hospital",
    "bloodGroup": "O+",
    "units": 2,
    "urgency": "critical",
    "city": "Karachi",
    "location": {
      "type": "Point",
      "coordinates": [
        67.064,
        24.903
      ]
    },
    "status": "open",
    "expiresAt": "2030-01-16T10:00:00.000Z",
    "createdAt": "2030-01-15T10:00:00.000Z",
    "updatedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 409**

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Request cannot be updated in its current state"
  }
}
```

### `GET /requests/:id/matches`

Admin responses include `meta.distanceBands`, an array of nonempty `{ fromKm, toKm, count }` ranges. The five-kilometre bands cover the full matching cohort independently of pagination, with the last band capped at the chosen radius. The response contains no donor coordinates.

Returns available donors with active accounts who opted in to location visibility and share the exact requested blood group. Sort by distance, then ID. Use the configured default radius when omitted. Distance is rounded to the nearest kilometer for display. Results are potential leads. The query accepts `page`, `limit`, and `radiusKm`.

Each match contains only `donorId` (an opaque donor profile reference),
`bloodGroup`, `city`, `availability` (boolean), and `distanceKmApprox`
(whole kilometers). Match results omit coordinates and identifiable contact
or consent details. The current hospital view uses city and approximate
distance.

For contact, the donor responds through `POST /requests/:id/responses`.
An accepted response records willingness to be contacted in-app. The owning
approved hospital reviews recipient-scoped responses via
`GET /requests/:id/responses` and coordinates through the authorized in-app
workflow. A match entry alone grants no contact permissions.

Backend signature: `findMatchesForRequest(requestId, { radiusKm, limit, page, caller }) → Promise<{ matches, meta }>`. The controller supplies `caller` from `req.user`. HTTP clients send only the three query parameters. The HTTP response maps `matches` to `data`.

`radiusKm` defaults to `DEFAULT_SEARCH_RADIUS_KM` and must be a positive
number at most `MAX_SEARCH_RADIUS_KM`. Zero, negative and nonnumeric values
return `422`. The aggregation sorts by exact `distanceMeters` and then donor
ID, both ascending, before paging. Results are repeatable for unchanged
candidate data. If eligibility or locations change between requests, offsets
can shift.

The service returns `400` for a malformed request ID, `403` for a
non-owning or unapproved hospital, and `404` when the request does not exist.
An existing request without a valid location returns `422`, as do invalid
query parameters. Donor records without points are skipped by the geospatial
query. Only visible `open` or `matched` requests with `expiresAt > now` can be
matched. Inactive requests return `409` with `error.reason` such as
`expired`, `cancelled`, `fulfilled`, `draft`, or `hidden`.

Every successful match response includes `meta.matchType: "preliminary"`,
`meta.compatibilityPolicy: "exact_blood_group_only"`, and `meta.disclaimer`,
including when the results are empty. Members 2 and 4 should display the
heading **Potential matches** and render `meta.disclaimer` visibly beside
the results or empty state:

> Potential matches only. Blood bank staff must verify compatibility, screening and eligibility.

Empty results return `200` and `data: []`. The response includes a helpful
`meta.message` and one of these reasons:

- `no_matching_donors` when no donors meet the other matching requirements in the radius.
- `no_available_donors` when at least one donor meets the other requirements but all are unavailable.
- `page_out_of_range` when matches exist but the requested page is empty.

**Candidate filter (SRS 4.2, T-08).** `$geoNear` uses the donor `2dsphere`
location index and filters on exact blood group, availability, consent, and
GeoJSON Point type. Schema validation enforces coordinate bounds, and donors
without an indexed location cannot match. After the spatial search, `$lookup`
joins each nearby candidate to `users._id`, then keeps only active donor
accounts before counting or paging.

Copying account status onto donor records could remove the join, but would
require synchronized writes for suspensions and reactivations. The lookup
adds work per nearby candidate and reads current account status from its
source. BloodLink uses the lookup so profile data cannot retain stale
account eligibility.

**Request** `GET /api/v1/requests/:id/matches?radiusKm=10&page=1&limit=20`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": [
    {
      "donorId": "660000000000000000000003",
      "bloodGroup": "O+",
      "city": "Karachi",
      "availability": true,
      "distanceKmApprox": 2
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "radiusKm": 10,
    "disclaimer": "Potential matches only. Blood bank staff must verify compatibility, screening and eligibility.",
    "matchType": "preliminary",
    "compatibilityPolicy": "exact_blood_group_only"
  }
}
```

**Error · 422**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "path": "radiusKm",
        "message": "Exceeds the configured maximum search radius"
      }
    ]
  }
}
```

### `POST /requests/:id/responses`

Creates or updates the caller's one response per request. Allowed statuses are `accepted`, `declined`, and `withdrawn`. A withdrawal requires an existing response. The request must be visible and unexpired. Returns `201` for first creation and `200` for updates or identical retries. Accepting records willingness to be contacted in-app.

**Request** `POST /api/v1/requests/:id/responses`

```json
{
  "status": "accepted"
}
```

**Success · 201**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000005",
    "requestId": "660000000000000000000004",
    "donorId": "660000000000000000000003",
    "status": "accepted",
    "updatedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 409**

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Request is closed for responses"
  }
}
```

### `GET /requests/:id/responses`

Active admins may read responses for oversight. The Admin Blood Requests view
uses `status=accepted` and pagination, and shows the donor reference, blood
group, response timestamps and whether a donation was recorded. The response
does not expose donor contact details or precise location. Fulfillment
permissions are unchanged.

Lists safe response DTOs for the request. Filter by `status` and sort by `updatedAt`. The donor ID is an opaque reference for in-app workflows.

**Request** `GET /api/v1/requests/:id/responses?page=1&limit=20&status=accepted&sort=-updatedAt`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": [
    {
      "id": "660000000000000000000005",
      "requestId": "660000000000000000000004",
      "donorId": "660000000000000000000003",
      "status": "accepted",
      "updatedAt": "2030-01-15T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

**Error · 404**

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Request not found"
  }
}
```

### `POST /requests/:id/fulfill`

Only active staff of the owning approved hospital may fulfill. Confirmations use distinct donor profile IDs with accepted responses for the request. Each confirmation has 1–100 whole units and the total cannot exceed the requested units. Partial confirmation may fulfill the request. A syntactically valid replay returns the originally recorded outcome with `200` and `alreadyFulfilled: true`. An optional `note` of up to 250 characters is recorded in internal status history.

**Request** `POST /api/v1/requests/:id/fulfill`

```json
{
  "confirmations": [
    {
      "donorId": "660000000000000000000005",
      "units": 2
    }
  ]
}
```

**Success · 200**

```json
{
  "success": true,
  "data": {
    "request": {
      "id": "660000000000000000000004",
      "status": "fulfilled",
      "units": 2
    },
    "donations": [
      {
        "id": "660000000000000000000006",
        "requestId": "660000000000000000000004",
        "donorId": "660000000000000000000005",
        "units": 2,
        "confirmedAt": "2030-01-15T10:00:00.000Z",
        "recordedBy": "660000000000000000000001"
      }
    ],
    "alreadyFulfilled": false
  }
}
```

The route maps the internal request to `id`, `status`, and `units` and selects the donation fields in the example.

**Error · 409**

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Request cannot be fulfilled with these confirmations"
  }
}
```

### `GET /notifications`

Lists only notifications for the caller. Optional `unread=true` selects unread, and `unread=false` selects read. Sort by `createdAt`.

**Request** `GET /api/v1/notifications?page=1&limit=20&unread=true&sort=-createdAt`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": [
    {
      "id": "660000000000000000000006",
      "type": "requestMatched",
      "requestId": "660000000000000000000004",
      "message": "A synthetic donor responded to your request.",
      "createdAt": "2030-01-15T10:00:00.000Z",
      "readAt": null
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

**Error · 422**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "path": "unread",
        "message": "Expected true or false"
      }
    ]
  }
}
```

### `PATCH /notifications/:id/read`

Marks a notification read. Omit the body. Repeating the action returns the same `readAt` timestamp. Other users' IDs return `404`.

**Request** `PATCH /api/v1/notifications/:id/read`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000006",
    "type": "requestMatched",
    "requestId": "660000000000000000000004",
    "message": "A synthetic donor responded to your request.",
    "createdAt": "2030-01-15T10:00:00.000Z",
    "readAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 404**

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Notification not found"
  }
}
```

### `GET /admin/analytics`

Admin only. Accepts optional `from` and `to` UTC ISO 8601 timestamps (with `Z`) and an exact collection-site `city` of 1–120 characters after trimming. The start is inclusive and the end exclusive. The range must be positive and at most 366 days. By default, `to` is now and `from` is 30 days before `to`. Unknown, repeated, or invalid parameters return `422`. Missing or invalid credentials return `401`; authenticated donors and hospitals receive `403`.

The report excludes hidden requests. `summary.totals.requests` and the `by*` breakdowns include drafts. Outcome metrics and `fulfillmentByBloodGroup` use published requests only. See [ANALYTICS_DEFINITIONS.md](ANALYTICS_DEFINITIONS.md) for denominators and timing. All rates use a 0–1 scale. Undefined averages and rates are `null`; counts are numbers and absent breakdowns are empty arrays. `city` is `null` when omitted.

`byCity` returns at most 20 cities, sorted by descending count and then city name. Blood group, urgency, and status breakdowns are bounded by their schema enums. `monthlyTrend` returns at most 14 UTC month buckets, in chronological order. It fills gaps with zeros when the report contains requests and is `[]` when none match.

**Request** `GET /api/v1/admin/analytics?from=2030-01-01T00%3A00%3A00.000Z&to=2030-02-01T00%3A00%3A00.000Z`

Body omitted.

**Success · 200**

```json
{
  "success": true,
  "data": {
    "from": "2030-01-01T00:00:00.000Z",
    "to": "2030-02-01T00:00:00.000Z",
    "city": null,
    "summary": {
      "totals": {
        "requests": 2,
        "fulfilled": 1,
        "requestsWithAcceptedResponse": 1,
        "published": 2,
        "responses": 1,
        "requestsWithTimedResponse": 1
      },
      "responseRate": 0.5,
      "fulfillmentRate": 0.5,
      "avgResponsesPerRequest": 0.5,
      "avgFirstResponseMinutes": 16
    },
    "fulfillmentByBloodGroup": [
      {
        "bloodGroup": "O+",
        "published": 2,
        "fulfilled": 1,
        "fulfillmentRate": 0.5
      }
    ],
    "byBloodGroup": [
      {
        "bloodGroup": "O+",
        "count": 2
      }
    ],
    "byCity": [
      {
        "city": "Karachi",
        "count": 2
      }
    ],
    "byUrgency": [
      {
        "urgency": "urgent",
        "count": 2
      }
    ],
    "byStatus": [
      {
        "status": "open",
        "count": 1
      },
      {
        "status": "fulfilled",
        "count": 1
      }
    ],
    "monthlyTrend": [
      {
        "month": "2030-01",
        "requests": 2,
        "fulfilled": 1
      }
    ]
  }
}
```

**Error · 403**

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Admin access required"
  }
}
```

### `GET /admin/hospitals`

Active admin only. Lists hospitals in name order with ID as the tie-breaker.
Use `approvalStatus` to filter by `pending`, `approved`, `rejected`, or
`suspended`. Omit it to list all hospitals. `page` defaults to 1 and `limit`
defaults to 20 with a maximum of 100. Invalid filters or paging return 422.
An empty or out-of-range page returns an empty `data` array with pagination
metadata.

```http
GET /api/v1/admin/hospitals?approvalStatus=pending&page=1&limit=20
```

```json
{
  "success": true,
  "data": [
    {
      "id": "660000000000000000000002",
      "name": "Synthetic Demo Hospital",
      "city": "Karachi",
      "approvalStatus": "pending"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

Pass the selected `data[].id` to the approval endpoint and reload the pending list after approval.

### `PATCH /admin/hospitals/:id/approve`

Active admin only. Approves a pending hospital, activates its linked pending
hospital staff accounts, and records a `hospital.approved` audit event in one
transaction. The body may be omitted or contain a `note` of up to 250
characters. Notes are stored only in the audit event. Use synthetic workflow
notes and apply the updated audit validator with `npm run validators:apply`
before sending a note on an existing database.

A repeated request for an approved hospital returns `200` with its original
approval time, or `approvedAt: null` for a pre-approved fixture without an
audit event. Repeating approval creates no additional audit event. Rejected
or suspended hospitals return `409`. Invalid IDs return `400`, unknown IDs
return `404`, and invalid bodies return `422`.

**Request** `PATCH /api/v1/admin/hospitals/:id/approve`

```json
{
  "note": "Synthetic verification completed"
}
```

**Success · 200**

```json
{
  "success": true,
  "data": {
    "id": "660000000000000000000002",
    "name": "Synthetic Demo Hospital",
    "approvalStatus": "approved",
    "approvedAt": "2030-01-15T10:00:00.000Z"
  }
}
```

**Error · 404**

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Hospital not found"
  }
}
```
| 2026-12-14 | 0.1.0 | Documented the Step 9 validation limit of 100 units. |
| 2026-12-14 | 0.1.0 | Documented the rejected hospital state for Step 12 fixtures and approval outcomes. |

### Fulfillment change log

- Member 3 handoff. Confirmations identify donor profiles using `donorId`. Units are positive integers and a partial total can fulfill. Active staff of the owning approved hospital are the only writers. Optional note is capped at 250 characters. The 200 DTO uses a compact request, recorded donations and an `alreadyFulfilled` replay flag, replacing the standalone `unitsFulfilled` and `fulfilledAt` fields. Replay returns the existing outcome for any syntactically valid confirmations. Open requests record both transitions. Accepted responses stay accepted, Donations represent confirmations, and confirmed donors each get one transactional notification. Audit snapshots contain status only. Expiry is checked during the transaction, and the expiry status is left to the expiry workflow. A donation collision without a committed fulfilled outcome returns `409`.

- Hospital approval and integration handoff. Added current route readiness, pending donor access and history contracts, and the approval audit and retry behavior.

- Member 3 routes. Mounted request lifecycle, responses, fulfillment and notification routes. Donor read access to `GET /requests/:id`, `meta.unreadCount` on notification lists, optional cancellation `note`, `GET /responses/me`, `GET /donations/me` and the admin expiry sweep. Details in REQUEST_COORDINATION.md.


### `PATCH /admin/hospitals/:id/reject`

Active admin only. Rejects a pending hospital, suspends its linked pending
hospital staff, and writes one `hospital.rejected` audit event in a transaction.
Accepts an empty body or optional audit-only `note` up to 250 characters.
Returns `data: { id, name, approvalStatus: "rejected", rejectedAt }`.
Repeating rejection returns the original audit timestamp, or null for a seed
fixture without an audit event. Approved or suspended hospitals return 409.
Invalid IDs return 400, unknown IDs 404, and invalid bodies 422.


### `GET /admin/users`

Active admin only. Returns an ID-ordered page with
`data: [{ id, fullName, email, role, accountStatus }]` and
`meta: { page, limit, total, totalPages }`. Accepts optional `role` and
`accountStatus` filters. Page defaults to 1 and limit to 20, with a maximum
of 100 per page. Invalid queries return 422.

### `PATCH /admin/users/:id/status`

Active admin only. Accepts `{ "accountStatus": "active" }` or
`{ "accountStatus": "suspended" }` and returns
`data: { id, accountStatus }`. Status changes and audit events commit
together. Repeating the same status creates no additional audit event.
Admin targets return 403. Pending accounts and hospital reactivation
without an approved linked facility return 409. Malformed IDs return
400, unknown users 404, and invalid bodies 422.


### `GET /admin/audit-logs`

Active admin only. Returns the newest events first, ordered by timestamp and
then ID descending. Supports optional `entityType`, `page` (default 1), and
`limit` (default 20, maximum 100). Invalid queries return 422.

Each item in `data` contains `id`, `actorName`, `action`, `entityType`,
`entityId`, and `timestamp`. System events use `System` as the actor name.
Events with an unavailable actor name use `Unknown user`. The response
omits internal notes, snapshots, and actor contact details. Pagination
metadata includes `page`, `limit`, `total`, and `totalPages`.


### `PATCH /admin/requests/:id/visibility`

Active admin only. Accepts `{ "hidden": true }` to hide a request or
`{ "hidden": false }` to restore its visibility. Returns `data: { id, hidden }`.
The update and audit event commit together. A repeat with the current value
creates no duplicate event. Hidden requests remain in the admin list and audit
trail. Donor browsing and donor matching exclude hidden requests. Unhiding
preserves the original deadline and workflow status. Invalid IDs return 400,
unknown requests 404, and invalid bodies 422.
