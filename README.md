# Observability Platform Backend

Collects indoor temperature and humidity from Govee sensors every 10 minutes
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
