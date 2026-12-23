# BloodLink

BloodLink helps hospitals publish blood requests and helps donors respond. A match is only a lead. Staff must still check compatibility and eligibility outside the app. The app does not approve a donation or guarantee that a request will be fulfilled.

This repository folder is **Member 2’s frontend**. It includes the donor portal, the hospital portal, and the shared layout. Admin charts and maps are left for Member 4. The Express API and MongoDB belong to Member 1. Request lifecycle, responses, fulfillment, and notifications belong to Member 3.

Requirements come from `docs/BloodLink_SRS_Team_Implementation_v1_2.pdf` (SRS) and `docs/BloodLink_Detailed_Team_Work_Breakdown.pdf` (WBS). Where those documents disagree, this UI follows the SRS. Shapes marked **provisional** are not a finished backend contract.

## Technology stack

| Technology | Purpose |
| --- | --- |
| React 19 | Screens and client state |
| Vite | Dev server and production build |
| React Router | Page routes and role guards |
| Tailwind CSS | Layout and styling |
| Radix UI | Dialogs, menus, tabs, and form controls |
| Axios | HTTP calls to the Express API |
| Lucide | Icons |
| Sonner | Success and error toasts |

The browser does not talk to MongoDB. Only the Express API does.

## Installation and local setup

From the `frontend` folder:

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

Other scripts: `npm run build`, `npm run preview`, `npm run lint`.

## Implemented features

**Authentication**

- Donor and hospital registration, login, and logout
- Role-based routes for donor, hospital, and admin
- Suspended accounts cannot sign in
- Light and dark theme

**Donor portal**

- Dashboard, profile, blood group, contact preference
- Availability and approximate location (both off until the donor opts in)
- Requests for the donor’s blood group
- Accept, decline, and withdraw
- Response history, donation history, notifications

**Hospital portal**

- Dashboard, profile, and approval status
- Create, save as draft, publish, edit, list, search, filter, and cancel requests
- Donor discovery list (matching rules are Member 1’s API)
- Review responses and record fulfillment
- Notifications

There is no admin analytics screen, map, or chart in this delivery.

## Project structure

```text
frontend/
  .env.example          Sample environment variables
  .env.local            Your local values (not committed)
  src/
    main.jsx            App startup
    App.jsx             Routes
    pages/              Donor, hospital, auth, and admin screens
    layouts/            Shared shell and auth layout
    components/         Shared UI
    context/            Auth, theme, notification polling
    services/           API calls (one file per area)
    constants/          Roles, statuses, navigation
    routes/guards.jsx   Login and role checks
```

Pages call functions in `src/services`. They do not call Axios themselves.

## Environment configuration

Copy the sample file if you do not already have a local one:

```bash
copy .env.example .env.local
```

| Variable | Meaning |
| --- | --- |
| `VITE_API_BASE_URL` | Express base URL. Default in `.env.example`: `http://localhost:5000/api/v1` |
**Mock on:** `VITE_USE_MOCK_DATA=true`  
**Mock off:** `VITE_USE_MOCK_DATA=false`
Put the backend URL in `VITE_API_BASE_URL` inside `.env.local`. Restart `npm run dev` after changing it.

React never opens a MongoDB connection. The browser only sends HTTP requests to Express. Member 1’s API reads and writes MongoDB. That keeps the database password and validation on the server.

## API integration guide

Every live call goes through `src/services/api.js`. The client sends `Authorization: Bearer <token>`.

Until Member 1 publishes a different envelope, the UI expects:

```json
{ "success": true, "data": {}, "meta": { "page": 1, "limit": 6, "total": 0, "totalPages": 1 }, "message": null }
```

Errors:

```json
{ "success": false, "message": "Why it failed", "errors": { "units": "Units must be a whole number from 1 to 20." } }
```

This envelope is **provisional**. HTTP codes from the SRS are `401`, `403`, `400` or `422`, `404`, and `409`. A `401` (except login and register) clears the session.

**Documented** means the path is in the SRS API table. **Provisional** means the path, body, or query is not in that table.

| Feature | Method | Endpoint | Service file | Function | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Register | POST | `/auth/register` | `authService.js` | `register` | Member 1 | Path documented. Body provisional |
| Login | POST | `/auth/login` | `authService.js` | `login` | Member 1 | Path documented. Body provisional |
| Current user | GET | `/auth/me` | `authService.js` | `getMe` | Member 1 | Provisional |
| Logout | POST | `/auth/logout` | `authService.js` | `logout` | Member 1 | Provisional. A 404 still signs out locally |
| Donor profile | GET | `/donors/me` | `donorService.js` | `getMyProfile` | Member 1 | Documented |
| Update donor | PATCH | `/donors/me` | `donorService.js` | `updateMyProfile` | Member 1 | Path documented. Body provisional |
| Hospital profile | GET | `/hospitals/me` | `hospitalService.js` | `getMyHospital` | Member 1 | Provisional |
| Update hospital | PATCH | `/hospitals/me` | `hospitalService.js` | `updateMyHospital` | Member 1 | Provisional |
| List requests | GET | `/requests` | `requestService.js` | `listRequests` | Member 3 | Path documented. Query provisional |
| Request detail | GET | `/requests/:id` | `requestService.js` | `getRequest` | Member 3 | Path documented. Donor access provisional |
| Create request | POST | `/requests` | `requestService.js` | `createRequest` | Member 3 | Path documented. Body provisional |
| Update request | PATCH | `/requests/:id` | `requestService.js` | `updateRequest` | Member 3 | Path documented. Body provisional |
| Cancel request | PATCH | `/requests/:id` | `requestService.js` | `cancelRequest` | Member 3 | Same documented PATCH. Body provisional |
| Publish draft | PATCH | `/requests/:id` | `requestService.js` | `publishRequest` | Member 3 | Same PATCH, with `status: "open"` |
| Matches | GET | `/requests/:id/matches` | `matchingService.js` | `getMatches` | Member 1 | Documented. Query `radiusKm` |
| Submit response | POST | `/requests/:id/responses` | `responseService.js` | `submitResponse` | Member 3 | Path documented. Body provisional |
| List responses | GET | `/requests/:id/responses` | `responseService.js` | `listResponses` | Member 3 | Documented |
| My responses | GET | `/responses/me` | `responseService.js` | `listMyResponses` | Member 3 | Provisional |
| My donations | GET | `/donations/me` | `donationService.js` | `listMyDonations` | Member 3 | Provisional |
| Fulfill | POST | `/requests/:id/fulfill` | `donationService.js` | `fulfillRequest` | Member 3 | Path documented. Body provisional |
| Notifications | GET | `/notifications` | `notificationService.js` | `listNotifications` | Member 3 | Documented. `meta.unreadCount` provisional |
| Mark read | PATCH | `/notifications/:id/read` | `notificationService.js` | `markNotificationRead` | Member 3 | Documented |
| Mark visible read | PATCH | `/notifications/:id/read` (repeated) | `notificationService.js` | `markAllNotificationsRead` | Member 3 | No bulk route in the SRS |
| Analytics | GET | `/admin/analytics` | `adminService.js` | `getAnalytics` | Member 1 | Documented. No admin screen yet |
| Approve hospital | PATCH | `/admin/hospitals/:id/approve` | `adminService.js` | `approveHospital` | Member 1 | Documented. No admin screen yet |

### Examples the UI sends and renders

Login (provisional body):

```json
{ "email": "donor@bloodlink.demo", "password": "Donor@123" }
```

Response `data`: `{ "token": "…", "user": { "id", "email", "role", "fullName", "accountStatus" } }`. `role` is `donor`, `hospital`, or `admin`. The SRS name `hospital-staff` is accepted and stored as `hospital`.

Create request (provisional body on a documented path):

```json
{
  "bloodGroup": "O+",
  "units": 2,
  "urgency": "urgent",
  "city": "Karachi",
  "area": "Liaquatabad",
  "location": { "type": "Point", "coordinates": [67.045, 24.9] },
  "expiresAt": "2026-12-20T14:00:00.000Z",
  "notes": "Synthetic ward request.",
  "status": "open"
}
```

`status` is `draft` or `open`. Urgency `routine` | `urgent` | `critical` is provisional. Coordinates are `[longitude, latitude]`.

Cancel:

```json
{ "status": "cancelled", "note": "Patient transferred." }
```

Respond:

```json
{ "status": "accepted" }
```

Allowed values from the client: `accepted`, `declined`, `withdrawn`.

Fulfill:

```json
{ "responseId": "request-response-id", "note": "Verified outside the app." }
```

List query on `GET /requests` (provisional): `page`, `limit`, `q`, `status`, `bloodGroup`, `urgency`. `status=active` means `open` or `matched`.

Request object the screens read (mix of SRS fields and provisional display fields):

```json
{
  "id": "string",
  "hospitalId": "string",
  "hospitalName": "string",
  "hospitalApprovalStatus": "approved",
  "bloodGroup": "O+",
  "units": 2,
  "urgency": "urgent",
  "location": { "type": "Point", "coordinates": [67.045, 24.9] },
  "city": "Karachi",
  "area": "Liaquatabad",
  "notes": "",
  "status": "open",
  "storedStatus": "open",
  "expiresAt": "2026-12-20T14:00:00.000Z",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601",
  "statusHistory": [{ "status": "open", "at": "ISO-8601", "actorRole": "hospital", "note": "" }],
  "responseCount": 0,
  "acceptedCount": 0,
  "donation": null,
  "myResponse": null
}
```

`status` may show `expired` while `storedStatus` is still `open` or `matched`. `myResponse` is `{ id, status, updatedAt }` for the signed-in donor, otherwise `null`. After fulfillment, `donation` is `{ id, confirmedAt, recordedBy, units }`.

SRS request fields are id, hospital id, blood group, units, urgency, location, status, `expiresAt`, and `createdAt`. The extra keys above are provisional.

Response object (no phone number):

```json
{
  "id": "string",
  "requestId": "string",
  "donorId": "string",
  "displayName": "Sara K.",
  "bloodGroup": "O+",
  "city": "Karachi",
  "area": "Clifton",
  "status": "accepted",
  "respondedAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

Match item from Member 1 (safe fields only):

```json
{
  "donorId": "string",
  "displayName": "Sara K.",
  "bloodGroup": "O+",
  "city": "Karachi",
  "area": "Clifton",
  "availability": true,
  "distanceKm": 12.7,
  "responseStatus": null,
  "verificationLabel": "Potential match — hospital or blood-bank verification is required"
}
```

Notification:

```json
{
  "id": "string",
  "type": "donor_response",
  "message": "string",
  "isRead": false,
  "createdAt": "ISO-8601",
  "entityType": "bloodRequest",
  "entityId": "string"
}
```

`GET /notifications` also returns `meta.unreadCount`. That field is provisional. Mark-read returns `{ "id", "isRead": true }`.

## Member 3 — backend integration and handover

This section is enough to wire request, response, fulfillment, and notification behaviour. Use Member 1’s Express app, MongoDB connection, Mongoose models, and auth middleware. Do not open a second database connection and do not invent a second schema for the same collections.

SRS collection names: `bloodRequests`, `responses`, `donations`, `notifications`. The WBS says `donorResponses`. Keep the HTTP path `/requests/:id/responses`.

Ids are strings in JSON. The SRS stores MongoDB ObjectIds. The UI puts request ids in the route (`/donor/requests/:requestId`, `/hospital/requests/:requestId`). `hospitalId` and `donorId` are references on the request and response. The UI does not generate database ids.

### Status values

Request statuses in `src/constants/requestStatus.js` follow SRS section 4.1:

`draft`, `open`, `matched`, `fulfilled`, `cancelled`, `expired`

The WBS word `pending` is not a request status here.

Response statuses: `accepted`, `declined`, `withdrawn`, `confirmed`.

The donor client only sends `accepted`, `declined`, or `withdrawn`. `confirmed` is set when the hospital records fulfillment.

### Request lifecycle

| Action | Method and path | Function | Who |
| --- | --- | --- | --- |
| List | `GET /requests` | `listRequests` | Signed-in donor, hospital, or admin |
| Detail | `GET /requests/:id` | `getRequest` | See access note below |
| Create | `POST /requests` | `createRequest` | Hospital |
| Edit | `PATCH /requests/:id` | `updateRequest` | Owning hospital or admin |
| Publish | `PATCH /requests/:id` | `publishRequest` | Owning hospital. Body is the request fields plus `"status": "open"` |
| Cancel | `PATCH /requests/:id` | `cancelRequest` | Owning hospital or admin. Body: `{ "status": "cancelled", "note": "string" }` |

Create body is the JSON in the API section. `status` is `"draft"` or `"open"`.

Access the frontend expects:

- A hospital sees only its own requests.
- A donor list includes only the same blood group, and never drafts.
- Detail: admin, the owning hospital, a donor with the same blood group when the request is not a draft, or a donor who already responded.

The SRS table allows `GET /requests/:id` for the hospital owner and admin only. Donor detail access is **provisional** and needs a team decision.

Rules the API should enforce:

- An unapproved hospital (`approvalStatus` not `approved`) gets `403` if it sends `open`.
- Pending and approved staff can save a draft. Only the owning approved hospital can publish it. Edit units, urgency and deadline while the request is `draft` or `open`.
- Cancel needs a note of at least 3 characters. Cancel is rejected for fulfilled or expired requests, and `409` if already cancelled.
- Units are an integer from 1 to 20. Notes are at most 300 characters. A GeoJSON Point is required.
- Publishing needs `expiresAt` in the future.

`statusHistory` items: `{ status, at, actorRole, note }`. `actorRole` is `hospital`, `admin`, or `system`. This array is provisional. The screens display it.

### Donor accept, decline, and withdraw

`POST /requests/:id/responses`  
Function: `responseService.submitResponse(requestId, status)`  
Role: donor  
Body: `{ "status": "accepted" | "declined" | "withdrawn" }`  
Response `data`: one response object (shape above).

`GET /responses/me`  
Function: `listMyResponses`  
Query: `page`, `limit`, `status`  
This path is **provisional**.

Rules the API should enforce:

- One response per donor and request. The same status again returns `409`.
- Blood group must match. A draft returns `403`. Fulfilled, cancelled, or expired returns `422`.
- Withdraw only from `accepted`. Decline is rejected while the row is still `accepted`.
- `confirmed` cannot be changed by the donor.
- The first `accepted` on an `open` request sets the request to `matched`.
- If no `accepted` or `confirmed` response remains, `matched` returns to `open`.
- Availability is not required to respond. It is required for discovery.

### Hospital review of responses

`GET /requests/:id/responses`  
Function: `listResponses`  
Role: owning hospital or admin  
Response `data`: an array of response objects. Do not include phone numbers. Show a short display name such as `Sara K.`

### Fulfillment

`POST /requests/:id/fulfill`  
Function: `donationService.fulfillRequest(requestId, { responseId, note })`  
Role: owning hospital  
Body: `{ "responseId": "string", "note": "string" }`  
Response `data`: the updated request, with `status: "fulfilled"`.

The path is documented. The body is **provisional**. SRS FR-09 says the request update and the donation record must succeed together.

Rules the API should enforce:

- `responseId` must be an `accepted` response on that request.
- That response becomes `confirmed`.
- One donation is stored: donor id, request id, units, blood group, `confirmedAt`, `recordedBy`.
- A second fulfill returns `409`.
- Expired, cancelled, and draft requests cannot be fulfilled.

Donation history (provisional path):

`GET /donations/me` — `listMyDonations` — donor only — `page`, `limit`.

Each item: `id`, `requestId`, `bloodGroup`, `units`, `confirmedAt`, `recordedBy`, `hospitalName`, `area`, `city`, `note`.

### Expiration

SRS FR-16: an `open` or `matched` request whose `expiresAt` is in the past behaves as `expired` even before a cleanup job writes `status: "expired"`. The UI reads `status` as that effective value and keeps the stored value in `storedStatus`.

Do not offer new responses, edits, cancel, or fulfillment on an expired request. Exclude overdue requests from matching before cleanup.

### Notifications

| Action | Method and path | Function | Role |
| --- | --- | --- | --- |
| List own | `GET /notifications` | `listNotifications` | Signed-in user |
| Mark one read | `PATCH /notifications/:id/read` | `markNotificationRead` | Recipient |
| Mark loaded rows read | repeated PATCH above | `markAllNotificationsRead` | Recipient |

List query: `page`, `limit`. Response `data` is the notification array. `meta.unreadCount` is the full unread count, not only the current page. That meta field is provisional.

Fields: `id` (string), `type` (string), `message` (string), `isRead` (boolean), `createdAt` (string), `entityType` (string), `entityId` (string). SRS fields are recipient, type, message, `isRead`, and `createdAt`. `entityType` and `entityId` are provisional. The list must contain only the caller’s notifications. Another user’s id returns `404`.

Notification types the frontend expects:

| type | When | Recipient |
| --- | --- | --- |
| `request_published` | Request becomes `open` | Donors who would match within 25 km |
| `donor_response` | Accept, decline, or withdraw | Hospital staff |
| `response_outcome` | Same donor action | That donor |
| `request_cancelled` | Cancel | Donors with `accepted` or `confirmed` |
| `request_closed` | Fulfillment | Confirmed donor and other accepted donors |

The type names are provisional. The SRS requires a type and a message but does not list these values.

`src/context/NotificationContext.jsx` polls every 20 seconds. The hospital request detail polls every 15 seconds while the request is active. Polling pauses in background tabs and refreshes on focus.

Service files to connect:

| Area | File |
| --- | --- |
| Request list, detail, create, update, cancel, publish | `requestService.js` |
| Submit, list by request, list mine | `responseService.js` |
| Fulfill and donation history | `donationService.js` |
| List and mark read | `notificationService.js` |

Pages already call these functions. Do not add Axios calls inside pages.

### Contracts that still need a team decision

- `GET /responses/me` and `GET /donations/me` are not in the SRS table.
- Bodies for respond, fulfill, cancel, and publish are not in the SRS table.
- Query names on `GET /requests`, including `status=active`, are provisional.
- Donor access to `GET /requests/:id` conflicts with the SRS role column.
- Success and error JSON, `meta.unreadCount`, `storedStatus`, `statusHistory`, and notification type strings are provisional.
- Urgency values `routine`, `urgent`, and `critical` are not in the SRS.
- There is no mark-all-read endpoint. The UI loops `PATCH /notifications/:id/read`.

## Member 1 — backend integration

Member 1 owns the running API at `VITE_API_BASE_URL`.

- Auth: `POST /auth/register`, `POST /auth/login`, and a token the UI can send as `Bearer`. `GET /auth/me` and `POST /auth/logout` are provisional paths the UI already calls.
- Shared JSON envelope, error shape, and HTTP codes described above.
- MongoDB connection, Mongoose schemas, and field names for users, donors, hospitals, requests, responses, donations, and notifications. Share those models with Member 3. Do not fork them.
- `GET` and `PATCH /donors/me`.
- Hospital profile. The UI calls `GET` and `PATCH /hospitals/me` (provisional).
- `GET /requests/:id/matches?radiusKm=` with safe donor fields only. No phone number and no exact home coordinates.
- `PATCH /admin/hospitals/:id/approve` and `GET /admin/analytics`. The approve route must set `approvalStatus` so Member 3 can block publish for pending hospitals.
- Reject `accountStatus: "suspended"` on protected routes. Login already blocks that status when the API returns it.

## Member 4 — admin integration

Add admin pages under `src/pages/admin/` and register them in `src/App.jsx` inside the existing admin `ProtectedRoute`. Add links in `ADMIN_NAV` in `src/constants/navigation.js`. Each item is `{ to, label, icon }`.

Reuse:

- `useAuth()` from `src/context/AuthContext.jsx`
- `useTheme()` from `src/context/ThemeContext.jsx`
- `AppShell` from `src/layouts/AppShell.jsx`
- `api` and `unwrap` from `src/services/api.js`
- `getAnalytics` and `approveHospital` from `src/services/adminService.js`
- Components in `src/components/ui` and `src/components/common`

The admin module uses Leaflet and Recharts. The donor map shows the request site and search radius with aggregate counts in five-kilometre distance bands. Match results omit individual donor coordinates.

`/admin/dashboard` currently renders `AdminPlaceholderPage`.

## Remaining integration work

| Work | Owner | Files |
| --- | --- | --- |
| Auth, profiles, matching, approval, analytics API | Member 1 | `authService.js`, `donorService.js`, `hospitalService.js`, `matchingService.js`, `adminService.js` |
| Requests, responses, fulfillment, notifications, expiry | Member 3 | `requestService.js`, `responseService.js`, `donationService.js`, `notificationService.js` |
| Confirm provisional paths and JSON before changing the UI | Members 1 and 3 | Service files and this README |
| Admin screens, charts, and map | Member 4 | `src/pages/admin/`, `src/constants/navigation.js`, `src/App.jsx` |
| Point the app at the API | Member 2 setup | `.env.local` → `VITE_API_BASE_URL` |

No page changes are required if the JSON matches the shapes above.
