# IMDX resumable file transfer

A take-home project for the IMDX Backend, Cloud & DevOps track. The planned service lets customers upload large files in chunks, resume interrupted transfers and downloads, and share verified files with expiring, revocable links.

## Project status

The Express backend includes API-key authentication, transfer creation with quota reservation, tenant usage, chunk upload, and progress reporting. Initial integration tests passed in Docker. Downloads, cleanup, and crash recovery remain to be implemented.

For local Compose setup, copy `.env.example` to `.env` and run `make run`. The example keys are `local-demo-key-tenant-a` and `local-demo-key-tenant-b`. They are for local development only. Existing seeded keys are not changed by rerunning database setup.

For a host-run backend, install dependencies in `backend`, load the values in `.env.example` into the environment, run `npm run db:setup`, and then `npm start`. PostgreSQL must already be running and accessible through `DATABASE_URL`.

## Stack

| Area | Technology |
| --- | --- |
| API | Node.js and Express |
| Metadata | PostgreSQL |
| File storage | Persistent filesystem, backed locally by a Docker named volume |
| Demo interface | React and Vite |
| Local setup | Docker Compose |
| Deployment | Render Web Service for Express, Render Static Site for React, and Render Postgres |

## Planned local workflow

| Command | Purpose |
| --- | --- |
| `make run` | Start the local app and database, with the API container limited to `256m`. |
| `make test` | Run the integration test against a running PostgreSQL instance with the schema initialized and `DATABASE_URL` set. The test creates and removes its own temporary tenant and transfers. |
| `make lint` | Check JavaScript syntax. A full linter is pending. |
| `make load` | Upload a generated 1 GiB file in parallel, kill and restart the API mid-transfer, resume missing chunks, download the file, and verify its SHA-256. |

The clean-clone instructions will include prerequisites, `.env.example`, database initialization, the two local demo API keys, and a short upload and download example. The public API and demo UI links will go here after deployment.

## Project documents

- [CONTEXT.md](CONTEXT.md) summarizes the brief and acceptance requirements.
- [ARCHITECTURE.md](ARCHITECTURE.md) describes the proposed API, storage, locking, and recovery design.
- [PLAN.md](PLAN.md) lists the implementation and verification milestones.
- [decisions.md](decisions.md) tracks design answers, requirements evidence, deployment assumptions, and the AI log.
