# Architecture and API

The App Router renders a common shell for all routes. The 3D map and first-person renderer load on demand. The browser calls FastAPI directly over HTTP and WebSockets. The API owns the database and encryption key. A client never receives an embedding or another user's original entry.

## Data flow

1. A browser tab saves an unsent draft in session storage. A write sends text, details, excluded labels and a visibility choice. The server normalizes known phrases and validates a feature document. Unknown values are null or empty lists. Extractor and embedding versions are stored alongside the features.
2. SQLAlchemy writes the journal payload, features and vector as separate Fernet-encrypted rows. Private entries stop here. Consent changes trigger a transaction that rebuilds only the real cohort. Synthetic records have their own cohort and disabled credentials.
3. The matcher checks pairs from distinct, unblocked accounts. At least two canonical labels must overlap, including one outside the common-word set. Cosine similarity has weight 30. Rarity-weighted Jaccard overlap for environment, architecture, objects, emotion, unusual physics and events has weights 20, 15, 10, 10, 10 and 5. Empty comparisons drop out of the denominator. Each label uses 1 + log((N+1)/(frequency+1)), scaled by 0.25 for common labels. The default cosine is a lexical approximation based on the concepts. Hash collisions can affect it.
4. Scores of 42 or more form NetworkX edges. Connected components can join indirectly related entries. Popularity and trait support count distinct accounts. Two accounts must report a trait before it enters a scene. A prior component keeps its seed where possible. A split or merge may change the identifier. Changes create snapshots. Withdrawal or correction purges affected history and rebuilds from remaining evidence. Keep this trade-off in mind before editing.
5. Only entirely public components appear to guests. Mixed or anonymous components are visible to contributors. Public contributions share aggregate features and dates. Opted-in participants can infer details from match evidence. Date and trait combinations can sometimes identify people. Names and contact details do not belong in submissions.
6. The renderer constructs instanced geometry from a validated scene. Authenticated WebSockets exchange aliases, positions, chat, shared beacon state and notes. Movement uses speed and bounds validation. Obstacle collision runs in the client. Private and historical sessions run solo. Invite links contain a room secret and only work for users with access to the world.
7. Scores of 65 or more enable blind comparison. The server suppresses differences until both participants lock consenting answers. Some prompt categories are excluded based on the shared evidence. Earlier outside exposure cannot be ruled out. These are exploratory exercises with no scientific validity implied.

## HTTP contract

Run the service and visit /docs or /openapi.json on port 8000 for field schemas. Include the HttpOnly session cookie through credentialed browser requests and send X-Somnia with value 1 on writes. The allowed origins must match the front end.

| Method and route | Result |
| --- | --- |
| POST /auth | Alias, password and register flag. Sets a seven-day session |
| GET /session | Null for guests or the user's journal and provider availability |
| POST /logout | Invalidates current session |
| POST /dreams | Creates an entry. Visibility defaults to private |
| PATCH /dreams/{id} | Replaces the owner's entry and recomputes matches |
| DELETE /dreams/{id} | Removes entry and affected derived records |
| GET /journal | Entries, comparisons, saved worlds and speculative fragments |
| POST /experiment/{id} | Immutable answer list and explicit consent for the pair |
| POST /fragments | Generate options or save a selected index |
| POST /transcribe | Optional raw audio body, at most 6 MB |
| GET /worlds | Permitted scene graphs, history and public stars |
| POST /bookmark/{id} | Toggle location bookmark |
| GET /research | Cohort counts |
| GET /export | Download a personal JSON archive |
| DELETE /account | Purge journal, rebuild contributions and cascade account deletion |

WebSocket /live/{world} accepts an optional invite value of 32 lowercase hexadecimal characters. A welcome includes alias, notes and beacon activity. Clients send position with a three-number pos array, chat or note with text, pulse near the origin, or block and report with the remote alias. Server events include leave and updates. Chat is transient. Notes persist. Clients reconnect after a dropped connection.

## Schema

The initial migration creates the API-owned tables and indexes, enables PostgreSQL row-level security and revokes public rights. With no direct-client policies this defaults to deny for ordinary roles. The API runs as table owner and enforces per-record authorization in application code. SQLite uses application authorization only. Never give browsers database credentials. Foreign keys cascade on delete. Use the API deletion routes so derived snapshots are also rebuilt.

Cluster membership connects dreams to generated worlds. Feature entities and metadata are nested in encrypted documents. Version payloads include feature counts and generated object descriptions. Match rows identify experiment pairs. Responses are unique per pair and account. Fingerprints derive from current features and do not require a separate table. Room state and spatial messages are durable. Sessions store token digests. Aliases, IDs, timing and relationship metadata remain visible to the database operator.

The second migration creates an optional pgvector HNSW index for eligible 384-dimensional vectors. With PGVECTOR enabled those searchable copies are unencrypted within PostgreSQL. Withdrawal deletes them. Exhaustive scoring remains authoritative. The index is reserved for scaling candidate selection. Omit the second migration and leave PGVECTOR disabled if the extension is unavailable.
