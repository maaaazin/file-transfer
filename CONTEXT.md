# Assignment context

The source brief is `Track1_Backend_Cloud_DevOps.pdf`, IMDX Internship, Track 1. It asks for a multi-tenant HTTP service that can receive a multi-gigabyte file in chunks, recover from interrupted transfers, and download the completed file in full or by byte range. A customer must only be able to access its own transfers and files. A file becomes downloadable only after the complete bytes pass a whole-file SHA-256 check.

The brief gives a 24-hour submission window and suggests 8–12 hours of real work. Submission is due **18 December 2026 at noon**, via the separately shared Google Form. The backend is scored. React is a demo client, and the brief permits a smaller live demo when hosting limits prevent the full local test. Shortlisted candidates will explain the implementation and make a live change in a 25-minute call.

## API requirements

| Operation | Required behavior |
| --- | --- |
| API-key authentication | Use `X-API-Key` for every API operation except signed-link downloads. Seed two tenants with distinct keys and document the local demo keys in the README. Requests for another tenant’s IDs return `404`. |
| `POST /transfers` | Validate `tenant`, `filename`, `size_bytes`, `sha256`, and `chunk_size`. Chunk size is 1–16 MiB. Reserve the total size and return `transfer_id` and `total_chunks`. |
| `PUT /transfers/{id}/chunks/{n}` | Accept raw bytes with `X-Chunk-SHA256`. Wrong size or hash returns `422` with no accepted chunk. Only the final chunk can be shorter. Identical retries return `200`, and conflicting bytes at an accepted index return `409`. Accept out-of-order chunks and up to eight concurrent requests per transfer. |
| `GET /transfers/{id}` | Return status and compact received-chunk ranges such as `0-41,43,45-60`. |
| `POST /transfers/{id}/complete` | Stream chunks in index order and verify the declared SHA-256. Publish atomically on a match. Return `422` and leave the transfer resumable on a mismatch. Concurrent and repeated completion requests cause one successful assembly. |
| `GET /files/{id}` | Stream the whole file or the requested range. Support `bytes=0-99`, `bytes=500-`, and `bytes=-500`. Return `416` for invalid or out-of-range requests. Send `ETag` and honor `If-Range`. |
| `POST /files/{id}/links` | Issue a signed URL that works without an API key for the requested TTL, up to 3,600 seconds. Tampered and expired links return `403`. Compare signatures in constant time. |
| Revoke a download link | Support `DELETE` with immediate revocation. The brief leaves the route and signed download URL formats open. |
| `GET /tenants/me/usage` | Return `quota_bytes`, `used_bytes`, and `reserved_bytes`. Store the quotas in PostgreSQL and seed tenant A with 2 GiB and tenant B with 5 GiB. Exactly the reservations that fit may succeed under 20 concurrent starts. |

## Operational requirements

- Expire abandoned transfers after one hour of inactivity by default. Make the timeout configurable so it can be tested at 10 seconds. Release the reservation and remove the bytes. If a chunk races cleanup, the chunk either succeeds and keeps the transfer alive or fails cleanly.
- Recover from `kill -9`, including during completion. Keep partial files hidden and quota accounting consistent across restarts.
- Serve a 1 GiB file workflow with the Compose app set to `mem_limit: 256m`. Provide `make load` to upload in parallel, kill and restart the server midway, resume, and verify the downloaded hash. Provide `make run`, `make test`, and `make lint` as well.
- Submit a public GitHub repository and a deployed URL, with a clean-clone README, a root `decisions.md`, `.env.example`, Docker Compose, and the Makefile. Include requirements and stand-ins tables and a factual AI log. Report gaps and unrun checks explicitly.
