# SOMNIA · The Collective Dream Universe

Can two people describe a place that neither has visited? Somnia turns overlapping details in voluntary dream reports into places you can walk through together. Similarity is a property of the submitted descriptions. It cannot establish a shared dream or a supernatural connection.

![Somnia entrance, captured from the running application](docs/entrance.png)

**Status** — Working experimental release for local use and small trusted groups. Use invented entries when testing. See [scope and limitations](TASKS.md) before handling sensitive data.

## Run locally

Use Python 3.12 and Node.js 24. No paid keys or accounts with other services are needed. From a fresh checkout, start the API in one terminal.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --ws-max-size 4096
```

Start the client in another terminal.

```sh
npm ci
npm run dev
```

Open [Somnia](http://127.0.0.1:3000) and [interactive API docs](http://127.0.0.1:8000/docs). Use the same host name for the two services. The first API start creates an SQLite database, generates an encryption key under .data and analyzes 110 synthetic records. To start without examples set DEMO=0 before the first run. To add examples later, run `python -m backend.universe`. Existing data is retained.

### Try a shared location

1. Explore the universe as a guest. Select The Terminal of Nowhere and enter the world. Guest exploration is solo.
2. Open two independent browser profiles. In each, click **Enter the Dream** and register a different alias. Use a disposable password of at least ten characters.
3. In one journal write “An abandoned train station over the ocean with a broken clock.” In the other write “An abandoned station over the ocean with a red door.” Leave both entries private and verify that no match appears.
4. Open each entry, choose **Edit dream & sharing**, select **Anonymous matching** and save. Visit Matches in each profile. Open the shared world. The speech bubble displays the current room population.
5. Leave a note, walk to the central beacon, press E and approach the luminous door. A third participant who mentions the same red door in a similar station dream can change the scene. Check Timeline for snapshots.
6. Change an entry back to Private. Refresh the other profile to check what remains. Withdrawing a contribution invalidates affected snapshots and may also remove room notes, bookmarks and comparisons. Account export, sign out and deletion are in Settings.

| Control | Action |
| --- | --- |
| Click / drag | Capture mouse or drag to look |
| WASD / arrows | Move or turn |
| Shift / Space | Run / jump |
| G, Space, Ctrl | Toggle flight, ascend, descend |
| F / E | Light / interact |
| M / Escape | Map / release pointer or exit |

Touch devices have a movement pad. Settings includes reduced motion, a nightmare filter, four quality levels and a top-down fallback. The sound control is opt-in.

## What to explore

- **Journal** supports text, browser dictation, optional local voice transcription, a tile sketch and metadata. Drafts are tab-local. Review recognized labels and exclude errors before contributing.
- **Matches** shows overlap, evidence, weights and eligible comparisons. **Experiment** locks independent answers. Disagreements are compared literally. A different wording might mean the same thing.
- **Universe**, **Constellation** and **Timeline** let you search, rotate, zoom, filter and revisit stored scenes. Synthetic examples never match real accounts.
- **Fingerprint** creates a reproducible artistic image from your extracted features. **Forgotten Room** saves speculative alternatives separately from the journal.
- **Research** displays aggregate counts only. Reports are stored for an operator to review. No moderation service is staffed.

## Model options

The default is a bounded phrase recognizer with English and selected Spanish, French and Hindi aliases and normalized scikit-learn concept hashing. It handles a limited vocabulary. It does not understand arbitrary prose or reliably detect negation. Empty fields mean unknown. Confidence values are heuristic label indicators. The system makes no medical or symbolic claims.

- For neural sentence embeddings, install `sentence-transformers` in the virtual environment and set `SOMNIA_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`. The initial model download requires network access. Use a fresh data directory per model. Changing a model does not re-embed old entries.
- To filter unsupported labels with a local Ollama model set OLLAMA_MODEL to an installed tag. The default endpoint is localhost on port 11434. This sends the entry to that endpoint, including private text. Keep it trusted and local.
- For local transcription install `faster-whisper` and set WHISPER_MODEL=base. The server processes audio in memory. Without this option browser speech recognition may use an external service, with confirmation.
- Optional providers require additional downloads. The default test suite uses none of them.

## Test and deploy

```sh
python -m pytest -q
npm run check
npm run build
# With both development servers running and local Chrome installed
CHROME_CHANNEL=chrome npx playwright test
```

Alternatively install Playwright Chromium and omit CHROME_CHANNEL. Run browser tests against disposable data. They register temporary local users. Test screenshots go to test-results.

For local PostgreSQL with pgvector, use `docker compose up --build` with Docker Compose v2. The database initializes from migrations on an empty volume. The default Compose password is for isolated local development only. The optional search index remains empty until PGVECTOR=1 is passed to the API. [Architecture and API](docs/architecture.md) and [Deployment notes](docs/deployment.md) describe setup and limitations.

## Inside a shared world

![The station during a two-browser test with invented entries](docs/station.png)

The clock has thirteen marks. The doorway opens when a participant activates the beacon. The room stores that change for a later visit. Private journal replays also offer three artistic variations without sending the dream to another participant.
