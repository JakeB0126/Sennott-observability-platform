# Observability Platform Backend

Collects indoor temperature and humidity from Govee sensors every 10 minutes
and outdoor temperature, humidity, and shortwave radiation from Open-Meteo
hourly. A Python 3.10 loader stores the readings in PostgreSQL 17.11.

Configure `backend/.env` with `GOVEE_API_KEY`, `BUILDING_LATITUDE`, and
`BUILDING_LONGITUDE`; configure `database/.env` with `POSTGRES_USER`,
`POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. Both files are gitignored.

```sh
docker compose up -d --build
```

The database initializes on first startup; collection begins after its health
check passes.

For a separate CSV import, upload files via SFTP to the project's gitignored
`import_data/` directory on the VM, then run from the project root:

```sh
docker compose run --rm --build importer
```

CSV timestamps default to Eastern time; override with `--timezone UTC` if needed.
Missing weather is fetched automatically. Normal startup does not run the importer.

See [backend](backend/README.md) and [database](database/README.md) for details.
