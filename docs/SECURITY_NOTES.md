# BloodLink security checklist

NFR-01 covers credential storage, expiring JWTs, server-side authorization,
HTTPS, and keeping secrets out of Git. NFR-02 covers synthetic records,
location consent, and access to private contact details.

| Requirement | Measure | Verification |
|---|---|---|
| NFR-01 | Hash passwords with bcrypt. Select the hash only for credential comparison. Sign expiring HS256 access tokens with a server-only secret. | Auth tests verify hashing, token expiry and tampering, and no password fields in login responses. |
| NFR-01 | Reject keys containing Mongo operator syntax, dotted paths, or prototype keys in JSON bodies and parsed queries. Use strict Zod allowlists and construct database filters from validated data. | Supertest verifies HTTP 400 for unsafe login and query keys, and 422 for fields outside the allowlist. |
| NFR-01 | Unknown emails and bad passwords return the same 401 response. Both paths wait for the same dummy-hash initialization and run one bcrypt comparison. Keep stored hashes at a consistent cost. | Auth tests compare status and response body. Database and network timing can vary; the tests do not assert identical wall-clock latency. |
| NFR-01 | Limit the auth namespace, including login, to 10 attempts per minute per client group. Respond with 429 and `Retry-After`. Helmet supplies security headers. | Supertest covers throttling and response headers. Production and Vercel use the shared MongoDB limiter. |
| NFR-01 | Use server-side roles, current account status, hospital approval, and resource ownership. Keep environment secrets out of source control. Use HTTPS on deployment. | Guard tests cover cross-role writes and suspended accounts. Confirm HTTPS and secret configuration on deployment. |
| NFR-01, NFR-02 | HTTP errors emit approved codes, messages and safe field details. Error and auth responses use `Cache-Control: no-store`. Development request logs contain only method, status and duration. | Tests show that driver errors, raw application errors, token details, email values and stack traces stay out of HTTP errors. |
| NFR-02 | Use synthetic records and coarse donor points. Only the owner DTO includes phone. Public points require consent, and admin DTOs omit phone and coordinates. | Donor privacy and consent tests verify the response shapes and access checks. |

Keep passwords, bearer tokens, hashes, personal emails, MongoDB URIs, raw
errors and raw request bodies out of logs. Add explicit schemas and
scope database filters when adding endpoints. The registration conflict
and post-credential suspension responses follow the agreed API contract.

[OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) · [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
