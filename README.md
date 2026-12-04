# Sennott observability platform

Priorities reads persisted sixth-floor issues from the opt-in [live evaluator](docs/step-2-live-priorities.md). Without a completed evaluation it displays **Live monitoring unavailable**. Unsupported checks and unresolved mappings appear separately. Explore opens the [interactive sixth-floor map](docs/pass-2.md) in Latest mode. Select a room on the plan or in the searchable directory to inspect a sensor, or switch to Historical for a floor snapshot and room charts. Dates and times in the dashboard use Pittsburgh time. FastAPI returns UTC.

The shared React layout and earlier [historical analyses and migration evidence](frontend/src/data/explore/MIGRATION.md) remain in the repository. The production routes request same-origin API data. The earlier reports and fictional priorities are exercised separately in tests.

## Capstone handoff

The [verified three-view mentor walkthrough](docs/step-4-mentor-handoff.md) records the original local preview and December replay examples. The API image now includes the historical replay reader and shared policy, and Caddy exposes its authenticated dashboard routes.

- [Model and trial notes](docs/prediction-pilot.md): model inputs, verification, and the separate silent accuracy trial.
- [Explore map and database integration](docs/pass-2.md): map scope, mappings, and local API checks.

| Directory | What it contains |
| --- | --- |
| `frontend/` | React dashboard: issues-only Priorities and room readings in Explore |
| `server/` | FastAPI and read-only Azure preview adapter |
| `backend/` | Sensor collection, archive import, and `prediction/` jobs |
| `database/` | PostgreSQL schema and numbered migrations |
| `docs/` | Handoff, verification, and reproduction notes |

The February replay is **local and historical**. Live hourly anomaly alerts and temperature-range alerts are off. Raw exports, database state, room-name overrides, and credentials are not included. A clean checkout can run the tests below without Azure; reproducing the historical demo requires authorized data and the prerequisites in the [replay guide](docs/step-2-replay.md).

### Verify from a clean checkout

Use Python 3.10+ and Node 22.12+. From the repository root:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt -r server/requirements-test.txt
python -m unittest discover -s server -p 'test*.py'
python -m unittest backend.test_data_loader backend.prediction.test_replay backend.prediction.test_trial backend.prediction.test_winter_trial backend.prediction.test_anomaly_replay
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

## Run the dashboard locally

Use Node 22.12+ and a local FastAPI instance configured as described in the [server guide](server/README.md). Set the unprefixed `API_KEY` environment variable for the Vite process to the same value as the backend. The proxy defaults to `http://127.0.0.1:8000`. Set `SENNOTT_API_ORIGIN` server-side to override it. Keep keys out of frontend source, URLs and VITE-prefixed variables.

```sh
cd frontend
npm ci
npm run dev
```

Open the loopback URL printed by Vite. Tests, lint and build use `npm test`, `npm run lint` and `npm run build`. To inspect the compiled app with the same API connection, run `npm run preview` in the configured environment.

For an existing database, apply [the sensor metadata migration](database/migrations/001_dashboard_sensor.sql) before running the updated API and collector. The [archive reconciliation command](docs/pass-1.md) applies it automatically to the local Pass 1 database.

For an already configured **local** Compose database, build the frontend first, then run `docker compose --profile dashboard up -d --build dashboard` from the root. The optional static dashboard listens on 127.0.0.1:8080 and proxies only the allowlisted dashboard reads. The existing public API retains its key requirement. The local dashboard grants its loopback users read access.

The public Caddy service serves the frontend at `/dashboard/`. Build its assets before starting or recreating Caddy:

```sh
npm --prefix frontend ci
npm --prefix frontend run build -- --base=/dashboard/
docker compose up -d --no-deps caddy
```

The dashboard provides public read-only access through `/dashboard/api/`; Caddy supplies the API key from `server/.env`. The key is not included in frontend files. Original API URLs still require `X-API-Key`. Live evaluation and historical replay retain their separate configuration requirements.

Live Priorities requires reviewed sensor mapping metadata, migration 005, and `SENNOTT_LIVE_PRIORITIES=1` in `backend/.env`. Historical replay requires migration 006, a prepared index, and `SENNOTT_REPLAY_DEMO=1` in `server/.env`. The builder accepts `--deployment` to use the configured database's reviewed registry and service roster without the local-only research checkout. Live temperature bounds remain disabled unless an approved configuration is supplied; replay labels illustrative bounds as demo-only. Disputed mappings and missing historical poll evidence remain unresolved.

Explore's **Export all data (CSV)** dialog requires the separate `EXPORT_PASSWORD` from private `server/.env`. It downloads the entire joined history for research, regardless of the selected room or dates. CSV generation retains the existing one-export-at-a-time limit.

See [Pass 1 data and verification](docs/pass-1.md), the [API contract](server/README.md), [project context](docs/project-context.md) and the [Figma playbook](design/Figma.md).

### Observability Platform Backend

Collects indoor temperature and humidity from Govee sensors every 15 minutes
and outdoor temperature, humidity, and shortwave radiation from Open-Meteo
hourly. A Python 3.10 loader stores the readings in PostgreSQL 17.11.
FastAPI serves current readings, sensor history, and CSV downloads through Caddy.

Configure `backend/.env` with `GOVEE_API_KEY`, `BUILDING_LATITUDE`, and
`BUILDING_LONGITUDE`; configure `database/.env` with `POSTGRES_USER`,
`POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. Set `API_KEY` in
`server/.env`. All three files are gitignored and must be supplied on the host.

```sh
docker compose up -d --build
```

Starts Postgres, the fetcher, FastAPI, and Caddy. The database initializes on
first startup; collection and the API wait for its health check.

Caddy uses the hostname in [caddy/Caddyfile](caddy/Caddyfile) for automatic HTTPS.
Point its DNS at the host and allow inbound TCP ports 80/443.
FastAPI and Postgres are only accessible inside the Compose network.

For a separate CSV import, upload files via SFTP to the project's gitignored
`import_data/` directory on the VM, then run from the project root:

```sh
docker compose run --rm --build importer
```

CSV timestamps default to Eastern time; override with `--timezone UTC` if needed.
Missing weather is fetched automatically. Normal startup does not run the importer.

See [API](server/README.md), [collection/import](backend/README.md), and
[database](database/README.md) for details.
