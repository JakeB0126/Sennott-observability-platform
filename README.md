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

See [backend](backend/README.md) and [database](database/README.md) for details.
