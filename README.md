# Sennott Observability Platform

[**Open the hosted dashboard on Azure**](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/)

The dashboard helps building operators review temperature, humidity, and sensor issues on the sixth floor of Sennott Square. **No local setup is needed to view the hosted demo.** The dashboard displays Pittsburgh time; the API uses UTC.

## Walk through the demo

| View | What to look at |
| --- | --- |
| [Live Priorities](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/priorities) | Open an issue to see why it was flagged and what evidence is available. Expand **Coverage and unsupported checks** to see which checks could not run. Raw readings are in Explore. |
| [Explore](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/explore) | Select room **6107** on the map or in the room directory. Check the latest stored temperature, humidity, and reading time, or open room history to inspect the original 15-minute readings. Gaps are left blank. |
| [Historical Replay](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/priorities/replay) | Use the December 1–2, 2026 window to compare the **6127** demo temperature-limit example and the **6107** model-deviation example. These are archived examples, not current alerts. |

**How to read the results.** Live Priorities refreshes on the 15-minute collection cycle; model deviations use completed hourly comparisons. **Offline** requires a recent explicit collector status in the live view; **Not reporting** means an expected reading was missing or stale. A missing reading by itself is not proof that a device is offline. Floor-wide issue checks do not imply floor-wide prediction: the repository ships two retrospectively tested room-temperature models for **6105** (summer and winter) and **6107** (winter only). Illustrative replay limits are not approved live limits. Live temperature-limit checks require a Facilities-approved schedule.

## Documentation

- [Model development](docs/model-development.md): training data, clustering, ridge tuning, and sensor selection.
- [Dashboard integration](docs/dashboard-integration.md): database and API, pilot models, and floor-wide issue rules.
- [Hosted demo handoff](docs/hosted-demo-handoff.md): the walkthrough and the limits of the demo evidence.
- [Analysis and source data repository](https://github.com/JakeB0126/building-observability-data)

## Repository layout

| Directory | What it contains |
| --- | --- |
| `frontend/` | React dashboard: Priorities, Explore, and Historical Replay |
| `server/` | FastAPI and read-only Azure preview adapter |
| `backend/` | Sensor collection, archive import, issue evaluation, and prediction jobs |
| `database/` | PostgreSQL schema and migrations |
| `docs/` | Model development, dashboard integration, and hosted demo reports |
| `evidence/` | Preserved point-in-time verification data |

## Optional: run or verify locally

Use local setup for development or reproduction, not to view the hosted demo. The repository does not bundle database state, private source exports, room-name overrides, or credentials. Reproducing the real-data local walkthrough requires authorized data, a prepared database, and the prerequisites in the [handoff's local reproduction notes](docs/hosted-demo-handoff.md#optional-local-reproduction-for-maintainers). A clean checkout can run the checks below without Azure.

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

### Run the dashboard locally

Use Node 22.12+ and a local FastAPI instance configured as described in the [server guide](server/README.md). Set the unprefixed `API_KEY` environment variable for the Vite process to the same value as the backend. The proxy defaults to `http://127.0.0.1:8000`. Set `SENNOTT_API_ORIGIN` server-side to override it. Keep keys out of frontend source, URLs and VITE-prefixed variables.

```sh
cd frontend
npm ci
npm run dev
```

Open the loopback URL printed by Vite. To inspect the compiled app with the same API connection, run `npm run preview` in the configured environment.

For an existing database, apply [the sensor metadata migration](database/migrations/001_dashboard_sensor.sql) before running the updated API and collector. The [archive reconciliation command](https://github.com/JakeB0126/Sennott-observability-platform/blob/e4eafaa6ffdd8a59b8840871eb9d2ddb4ac70594/docs/pass-1.md#reproduce-in-an-isolated-local-database) applies it automatically to the local Pass 1 database.

For an already configured **local** Compose database, build the frontend first, then run `docker compose --profile dashboard up -d --build dashboard` from the root. The optional static dashboard listens on 127.0.0.1:8080 and proxies only the allowlisted dashboard reads. The existing public API retains its key requirement. The local dashboard grants its loopback users read access.

### Hosting and maintenance reference

The public Caddy service serves the frontend at `/dashboard/`. Build its assets before starting or recreating Caddy:

```sh
npm --prefix frontend ci
npm --prefix frontend run build -- --base=/dashboard/
docker compose up -d --no-deps caddy
```

The dashboard provides public read-only access through `/dashboard/api/`; Caddy supplies the API key from `server/.env`. The key is not included in frontend files. Original API URLs still require `X-API-Key`. Live evaluation and historical replay retain their separate configuration requirements.

Live Priorities requires reviewed sensor mapping metadata, migration 005, and `SENNOTT_LIVE_PRIORITIES=1` in `backend/.env`. Historical replay requires migration 006, a prepared index, and `SENNOTT_REPLAY_DEMO=1` in `server/.env`. The builder accepts `--deployment` to use the configured database's reviewed registry and service roster without the local-only research checkout. Live temperature bounds remain disabled unless an approved configuration is supplied; replay labels illustrative bounds as demo-only. Disputed mappings and missing historical poll evidence remain unresolved.

Explore's **Export all data (CSV)** dialog requires the separate `EXPORT_PASSWORD` from private `server/.env`. It downloads the entire joined history for research, regardless of the selected room or dates. CSV generation retains the existing one-export-at-a-time limit.

See [Dashboard integration](docs/dashboard-integration.md), the [API contract](server/README.md) and the [Figma playbook](design/Figma.md).

### Backend configuration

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
