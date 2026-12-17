# Tecomotive project instructions

This repository is the implementation workspace for the IMDX Backend, Cloud & DevOps take-home assignment. Use [CONTEXT.md](CONTEXT.md) for the brief, [ARCHITECTURE.md](ARCHITECTURE.md) for the proposed design, [PLAN.md](PLAN.md) for build order, and [decisions.md](decisions.md) for submission evidence.

## Working in this repository

- Implement the scope requested for the current task. The agreed stack is Node.js with Express, PostgreSQL, React with Vite, Docker Compose, and Render.
- Keep the backend independently runnable and testable. The React app is a minimal demo client.
- Treat tenant scope, upload integrity, bounded memory, crash recovery, and quota accounting as acceptance criteria whenever a change affects those paths.
- Stream file bytes in both directions. Keep API inputs, temporary files, database state, and published files consistent when requests overlap or fail.
- Use generated test data and clearly labeled local demo API keys. Keep live credentials and signing secrets in server environment variables. The React bundle may contain public configuration such as the API URL.
- Keep the public API aligned with the brief. Record decisions about ambiguous behavior and update the README when verified setup commands or API behavior change.
- Record the checks actually run and their results. In the AI log, capture prompts and real corrections as they occur. The candidate should write the final decision explanations in their own words and be able to explain the code and trade-offs.
