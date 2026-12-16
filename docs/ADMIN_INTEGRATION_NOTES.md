# Admin module (Member 4): integration notes

Checked against docs/API_CONTRACT.md v0.1.0 and the backend as pushed (auth, donors, matches).

## Works against the real API once the owner's route exists
| Screen | Endpoint | Owner | Backend status |
|---|---|---|---|
| Login | POST /auth/login | Member 1 | Ready |
| Dashboard | GET /admin/analytics?from&to | Member 1 | Not pushed yet |
| Hospitals: approve | PATCH /admin/hospitals/:id/approve | Member 1 | Not pushed yet |
| Requests list | GET /requests?scope=all | Member 3 | Not pushed yet |
| Donor map | GET /requests?scope=all + GET /requests/:id/matches | Member 3 / 1 | Matches ready, requests not |

## Not in the contract (screens show "Waiting for the backend" when VITE_USE_MOCK_DATA=false)
- GET /admin/hospitals (list, to find pending ones)
- GET /admin/users, PATCH /admin/users/:id/status (suspend / reactivate)
- GET /admin/audit-logs (auditLogs collection already exists)
- Hiding requests: no endpoint, no `hidden` field in the request DTO (matches already return reason `hidden`)
These need to be added to the contract by Member 1 / Member 3 before the screens can go live.

## Decision for the team: map
The contract returns matches without coordinates (privacy), so the map shows the request point, search circle
and a list of areas and approximate distances. Plotting donor dots would need an admin DTO with area-level points.

## Small fixes made in shared files (Member 2 please review)
- authService.js: reads `data.accessToken` (contract) as well as `data.token`; keeps the login user in the session;
  falls back to it because /auth/me is not in the contract; uses email when no display name exists.
- session.js: stores the `user` object. errors.js: reads `error.message` from the contract error envelope.

## Mismatches seen in Member 2's code (not changed)
- register() expects a token, but the contract's register returns none (users must log in afterwards).
- getFieldErrors() reads `errors`; the contract sends `error.details[{path,message}]`.
- Frontend calls /auth/me and /auth/logout, which are not in the contract.
