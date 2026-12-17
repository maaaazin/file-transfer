# Implementation plan

Build and prove the API in Docker Compose first. Keep the React interface to one screen and use the real API throughout.

| Order | Deliverable | Check before moving on |
| --- | --- | --- |
| 1 | Initialize the Express app, PostgreSQL migrations and demo seed, Docker Compose, and the Makefile. | A clean local start seeds two tenants and confirms connectivity to PostgreSQL and persistent storage. |
| 2 | Add API-key auth, tenant-scoped lookups, transfer creation, and usage with transactional reservations. | Wrong-tenant IDs return `404`. With a fresh 2 GiB quota, exactly eight of twenty concurrent 256 MiB starts succeed. |
| 3 | Stream and validate chunks, persist accepted indices, and return compact resume ranges. | Cover out-of-order uploads, eight parallel requests, same-index races, identical retries, and wrong size/hash. |
| 4 | Assemble and verify files, publish them atomically, and support whole-file and range downloads. | Mismatches never publish. Concurrent completion yields one committed file. Check range forms, `416`, `ETag`, and `If-Range`. |
| 5 | Add signed links, revocation, abandoned-transfer cleanup, and startup reconciliation. | Cover signed download, expiry, tampering, revocation, and a controlled cleanup-versus-upload race. Inject process exits around chunk and final-file publication. |
| 6 | Build `make load` and exercise the API in Compose. | Generate a 1 GiB file on disk, upload with eight parallel requests, kill the API mid-upload, restart with the same volumes, resume from status, download, and compare hashes. Separately verify a kill during assembly. Record the actual results. |
| 7 | Build the React demo and deploy. | Select a generated file, enter a demo key, upload with progress, resume, download, and create a link. Deploy the API and UI separately. Test the public URL and restart persistence with the chosen storage. |
| 8 | Finish the submission docs. | Rehearse setup from a clean clone, add verified URLs and local demo keys, complete the decisions and AI log, and record all gaps in the evidence tables. |

## Decisions to make as the code takes shape

- Choose live storage and database lifetime early enough to verify the deployment. Record any difference between public and local test limits.
- Decide how to repair a whole-file mismatch when accepted chunks cannot be overwritten through the normal chunk endpoint.
- Choose and test consistent responses for unspecified edge cases, including completion with missing chunks and revocation while a download stream is already active.

Prioritize transfer correctness, tenant isolation, quota accounting, and restart evidence if time runs short. The public API and reproducible local workflow come before UI polish.
