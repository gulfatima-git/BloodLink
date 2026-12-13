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
