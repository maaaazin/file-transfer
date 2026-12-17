# Design decisions and submission evidence

Working draft. Replace the prompts below with concise answers in your own words once the implementation and tests exist. The brief asks for 2–3 pages, grounded in actual files, operations, and numbers. At this stage every requirement is **Not attempted** for implementation or runtime verification.

## Decisions to explain

1. **When does a file become downloadable?** Trace the final accepted chunk, assembly staging file, hash verification, rename, and file record. Name the actual instruction that makes the file visible, explain what a concurrent download sees, and describe recovery when the process dies immediately before or after that instruction.
2. **How does quota reservation handle 20 simultaneous requests?** Show the reservation transaction and database lock or conditional update. Explain what the database serializes and record the observed successes, failures, and final usage. The proposed case is twenty 256 MiB requests against tenant A's 2 GiB quota, with eight expected successes.
3. **What happens when cleanup and upload race?** Describe both lock orderings using the actual code. Explain the activity update, how disk cleanup can be retried, and why the reservation can only be released once.
4. **What does a signed link bind?** List the exact serialized fields, expiry and revocation checks, and validation order. Explain the purpose of each signed field and identify the test that shows URL modifications are rejected.
5. **What breaks first at 10,000 concurrent transfers?** Distinguish a hypothesis from a measured result. Cite relevant settings or measurements for connection pooling, disk capacity or throughput, open files, and lock durations. State the first expected limit and why.

## Requirements evidence

Update each status to **Met**, **Partly met**, **Not met**, or **Not attempted**. Add a test file, command, or other direct evidence and the observed result before marking a requirement met.

| Requirement | Planned evidence | Status |
| --- | --- | --- |
| API keys and tenant isolation | Two seeded tenants, missing and invalid keys, and `404` for cross-tenant transfer, file, and link requests. | Not attempted |
| Transfer creation | Valid response with ID and count, plus rejection of invalid metadata and chunk sizes outside 1–16 MiB. | Not attempted |
| Chunk upload | Docker integration test passed for incorrect hash and size, concurrent identical uploads, and conflicting bytes. Eight-way parallelism and crash recovery still need verification. | Partly met |
| Resume | Docker integration test passed for out-of-order chunks and the range `0,2`. A client that resends missing chunks is pending. | Partly met |
| Completion | Matching hash publishes once, and simultaneous completion requests share the published result. A mismatch returns `422` and leaves the transfer open. | Not attempted |
| Download | Whole file, closed/open/suffix ranges, invalid ranges, `ETag`, and matching or stale `If-Range` checks. | Not attempted |
| Signed links | Keyless download, maximum TTL, expiry, tampering, immediate revocation, and constant-time comparison in source. | Not attempted |
| Tenant quotas | The user ran `docker compose run --rm -v "$PWD/backend/test:/app/test:ro" app npm test`. The authentication and 20-way reservation test passed with eight accepted reservations. Seed quotas and reservation conversion need further verification. | Partly met |
| Abandoned transfers | Short configured timeout, upload-versus-cleanup race, disk cleanup, and one-time release of reservation. | Not attempted |
| Process crash safety | Kill during chunk acceptance, assembly, and cleanup. Restart with the same volumes and verify status, visibility, and quota accounting. | Not attempted |
| Compose and load test | Run `make load` with the 256 MB container cap and verify a 1 GiB file after kill and resume. | Not attempted |
| Reproducibility and deployment | Fresh clone, `.env.example`, `make run/test/lint/load`, public repo, and working public API URL. | Not attempted |

## Stand-ins and assumptions

| Choice or assumption | Assignment plan | What to document before submission |
| --- | --- | --- |
| Storage and scaling | One API instance with a persistent filesystem. | Actual local and Render storage, restart behavior, and what shared storage and coordination multiple API replicas would need. |
| Public deployment | Render choice and live limits are pending. | Test the chosen host, disclose any file-size, memory, lifetime, or restart limitations, and give the local `make load` result. |
| Tenant identities | Two seeded demo tenants with their own API keys. | How local demo keys differ from live credentials and what production key provisioning and rotation would require. |
| Demo data and UI | Generated synthetic files and a minimal React client. | State what the UI demonstrates and which validations were exercised through the API. |
| Immediate revocation | Planned check for each new download request. | State what happens to a stream that started before revocation and what was tested. |
| Whole-file mismatch | Keep the transfer open and avoid publishing the assembled bytes. | Specify how a client recovers if already accepted chunks conflict with the declared whole-file digest. |

## AI log

AI has been used to interpret the assignment, compare deployment choices, and prepare these planning documents. During implementation, record the main prompts and real cases where a suggestion was wrong, incomplete, or unsafe. The brief asks for at least three specific examples. Include how the problem was detected, the change you made, and how you validated it.

| Date | Prompt or task | Issue and how it was detected | Correction and evidence |
| --- | --- | --- | --- |
