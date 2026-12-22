# Deployment notes

This release is intended for local evaluation. GitHub hosts the source. A live instance requires a Python process with WebSocket support, persistent storage and a Next.js runtime.

1. Provision an isolated PostgreSQL database and a dedicated nonsuperuser table owner. Install the vector extension with an administrator if using migration 002. Apply migrations in order with psql using ON_ERROR_STOP. For example, run `psql -v ON_ERROR_STOP=1 -f migrations/001_initial.sql` with standard PG environment variables. Compose runs initialization only on first creation of the Postgres volume.
2. Generate a key once with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Put it in a secret manager as SOMNIA_KEY. Back it up separately from the database. Losing the key makes existing entries unreadable. Do not switch between keys on an existing journal.
3. Set DATABASE_URL to a postgresql+psycopg connection string, SOMNIA_ORIGINS to the exact HTTPS frontend origin, SECURE_COOKIES=1 and DEMO=0. Use an encrypted database connection and volume. Use a fresh database to exclude demo data. Do not expose the local Compose defaults publicly.
4. Install requirements.txt and start one Uvicorn worker behind a TLS reverse proxy. Forward WebSocket upgrades. Enforce request-size limits and trusted proxy headers. Do not log request bodies, cookies or invitation query parameters. The service uses in-memory presence, write locking and rate limits. Multiple workers would split rooms and weaken limits.
5. Set NEXT_PUBLIC_API to the HTTPS API origin before building. Use same-site frontend and API hosts for Strict cookies. Run npm ci, npm run build and npm start. Deploy the API at its origin root. Restrict API docs and database access.
6. Verify registration, isolation, consent, reconnect, account deletion and a backup restore using invented data. Review the privacy model, disclosure risks, moderation and retention before inviting real participants.

## Operational gaps

The default data folder puts the local key near the database. Protect the entire folder. Browser drafts are plaintext within their tab. The server can decrypt records. Network encryption requires the configured proxy. Chat cleanup uses pattern matching and reports require manual review. Blocking does not erase messages already seen. Invite URLs are bearer secrets and lack rotation. The demo does not provide password recovery, identity verification, audited deletion from backups or multi-region synchronization.

Pairwise graph recomputation is quadratic and done on writes. Production scale needs a job queue, a tested candidate index, distributed presence, monitoring, independent security review, abuse handling and load tests. The included tests cover native SQLite and the default model path. PostgreSQL, Docker, optional AI providers and actual microphone capture require separate validation.
