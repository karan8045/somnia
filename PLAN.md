# SOMNIA implementation plan

1. Establish a Next App Router client and FastAPI service with a shared typed scene contract. Keep the service local by default, use an encrypted SQLite journal with a generated local key and support PostgreSQL via SQLAlchemy. Separate the synthetic cohort.
2. Build the consent boundary first. Use expiring sessions, password hashing, per-owner reads and deletes, structured extraction, versioned embeddings and weighted comparisons. Recompute eligible graph components after edits and withdrawals. Test two independent accounts end to end.
3. Generate stable locations from supported shared traits. Store snapshots with provenance and purge stale versions on withdrawal. Expose an interactive map, first-person exploration and a low-resource fallback. Connect rooms over authenticated WebSockets and validate positions.
4. Build the cinematic entrance, recorder, private journal and analysis, memberships and privacy controls. Add optional audio, draft storage, settings and mobile controls.
5. Add blind comparisons, fragment alternatives, fingerprint, graph and history. Keep speculation separate from observations. Add secondary experimental capabilities where possible and document remaining gaps.
6. Verify the real service, renderer, production build and tests. Document deployment assumptions, limitations and API. Check tracked files before publishing to a new GitHub repository. Prepare LinkedIn artwork and copy afterwards.
