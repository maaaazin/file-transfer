# Proposed architecture

Express owns the transfer lifecycle. PostgreSQL stores the state needed to authenticate, accept chunks, publish files, check quotas, and revoke links. A persistent filesystem stores the file bytes. React is a thin client of the same HTTP API used by tests and reviewers.

| Component | Local | Render |
| --- | --- | --- |
| Express backend | Docker Compose application service, limited to `256m` | Render Web Service bound to `0.0.0.0` on `PORT` |
| React + Vite demo | Vite dev server | Render Static Site serving `dist/` and configured with `VITE_API_URL` |
| PostgreSQL | Compose database service with its own volume | Render Postgres via `DATABASE_URL` |
| File bytes | Docker named volume attached to the app | Preferred filesystem deployment uses a paid persistent disk mounted at `STORAGE_ROOT`. A private S3-compatible bucket is a possible alternate deployment and requires a separate storage implementation. |

The filesystem design assumes one running API instance per storage root. Decide Render storage before deployment. A free Render Web Service with ephemeral disk can demonstrate small transfers, but losing its filesystem on restart is a deployment gap even if local crash recovery passes. Document the chosen plan and observed behavior in [decisions.md](decisions.md). See [Render persistent disks](https://render.com/docs/disks) and [free service limits](https://render.com/docs/free).

## State and ownership

| Record | Proposed contents |
| --- | --- |
| `tenants` | Tenant ID, API-key digest, quota, used bytes, and reserved bytes |
| `transfers` | Tenant ID, client filename, declared size and digest, chunk geometry, state, last activity timestamp |
| `chunks` | Transfer ID, chunk index, byte count, SHA-256, and storage path. Enforce uniqueness on `(transfer_id, chunk_index)`. |
| `files` | Public file ID, unique source transfer, tenant ID, final path, size, SHA-256, and display filename |
| `download_links` | Link ID, file and tenant IDs, expiry, and revocation timestamp |

Use Open, Completed, and Deleting as the proposed transfer states. Authenticate to determine tenant scope and validate the `tenant` field on creation against that scope. Every protected file and transfer lookup includes the authenticated tenant ID. Use generated identifiers for filesystem paths. Treat the supplied filename as metadata.

## Start, upload, and resume

1. Start a transfer in one PostgreSQL transaction. Lock the tenant row, check `used + reserved + requested <= quota`, increment reserved bytes, and insert the transfer. For a fresh tenant A, twenty simultaneous 256 MiB reservations should produce exactly eight successes.
2. Stream each incoming chunk into its own staging path outside the transfer directory while counting bytes and calculating SHA-256. This permits concurrent request bodies without buffering eight chunks in memory.
3. After validation, lock and recheck the transfer row. If cleanup already claimed it, discard the staged bytes. If the metadata already contains that index, compare the verified bytes by hash and size and return the retry or conflict response. Otherwise move the staged bytes into the chunk store and commit the accepted chunk record and activity update. Use a request-specific destination so a retry cannot overwrite an earlier accepted chunk.
4. Derive received ranges from committed chunk indices. A partially written or uncommitted chunk is never reported as present.

## Complete and download

1. Lock the transfer row and recheck ownership, state, and chunk coverage. Return the existing file ID if a previous completion succeeded.
2. Stream the committed chunk paths in order into a file staged on the same volume as the final directory. Verify byte count and whole-file SHA-256. On failure, remove the assembly attempt and leave the transfer open. The policy for correcting already accepted bytes after a whole-file mismatch is an open API decision.
3. Flush the verified file and rename it into its final path. While still holding the transfer lock, lock the tenant row and commit the file record, transfer state, and the conversion from reserved bytes to used bytes. **The database commit is the API visibility point.** The download route resolves files only through committed file records.
4. Return the file ID. Post-commit cleanup can remove temporary chunk bytes while preserving the metadata needed for transfer status. If completion is interrupted before commit, restart recovery may discard the unfinished attempt and a later request may assemble it again.
5. Stream the selected byte range from a published file. Use a quoted whole-file digest as the strong `ETag`. An `If-Range` mismatch falls back to the full response. The signed route uses the same file-serving logic after checking the signature, expiry, and current revocation state.

For signed URLs, the proposed routes are `GET /downloads/{linkId}` and `DELETE /files/{id}/links/{linkId}`. Use HMAC-SHA256 with a server-only signing secret over an unambiguous encoding of the download purpose, link ID, file ID, tenant ID, and expiry. Check revocation on every request and prevent intermediary caching of signed download responses. The behavior of a stream already in progress when a link is revoked is an assumption to document.

## Cleanup and restart

- The cleanup loop locks a candidate transfer and rechecks its state and activity timestamp. If eligible, it marks the transfer Deleting and releases its reservation in the same transaction. The worker removes the transfer’s chunk directory, then removes the tombstone. Repeating cleanup after a crash must only retry disk deletion and record removal.
- Upload finalization, completion, and cleanup use the same transfer row lock. An accepted upload updates the last activity while holding it. If cleanup claims first, upload finalization cannot publish staged bytes. For operations touching existing transfer and tenant rows, take the transfer lock first and the tenant lock second.
- Before accepting traffic after restart, reconcile staging files, Deleting transfers, unreferenced chunk and final paths, and chunk bytes left behind by completed transfers. Retain files referenced by committed published records and chunks referenced by open transfers. Treat an unavailable database or missing committed file as a recovery error and fail closed. If a database commit outcome is uncertain during a request, resolve it from persisted state before deleting any possibly committed path.
