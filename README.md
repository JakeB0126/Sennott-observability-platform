# Sennott observability platform

Priorities shows sensor availability and connectivity issues from recent collector checks. An archive-only database displays **Live monitoring unavailable**. Explore opens the [interactive sixth-floor map](docs/pass-2.md) in Latest mode. Select a room on the plan or in the searchable directory to inspect a sensor, or switch to Historical for a floor snapshot and room charts. Dates and times in the dashboard use Pittsburgh time. FastAPI returns UTC.

The shared React layout and earlier [historical analyses and migration evidence](frontend/src/data/explore/MIGRATION.md) remain in the repository. The production routes request same-origin API data. The earlier reports and fictional priorities are exercised separately in tests.

## Run the dashboard locally

Use Node 22.12+ and a local FastAPI instance configured as described in the [server guide](server/README.md). Set the unprefixed `API_KEY` environment variable for the Vite process to the same value as the backend. The proxy defaults to `http://127.0.0.1:8000`. Set `SENNOTT_API_ORIGIN` server-side to override it. Keep keys out of frontend source, URLs and VITE-prefixed variables.

```sh
cd frontend
npm ci
npm run dev
```

Open the loopback URL printed by Vite. Tests, lint and build use `npm test`, `npm run lint` and `npm run build`. To inspect the compiled app with the same API connection, run `npm run preview` in the configured environment.

For an existing database, apply [the sensor metadata migration](database/migrations/001_dashboard_sensor.sql) before running the updated API and collector. The [archive reconciliation command](docs/pass-1.md) applies it automatically to the local Pass 1 database.

For an already configured **local** Compose database, build the frontend first, then run `docker compose --profile dashboard up -d --build dashboard` from the root. The optional static dashboard listens on 127.0.0.1:8080 and proxies only the three dashboard reads. The existing public API retains its key requirement. The local dashboard grants its loopback users read access.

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
