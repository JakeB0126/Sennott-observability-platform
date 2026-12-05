# Backend

Python 3.10: Sensor data pull (Govee Cloud API) every 15 minutes, Outdoor data (Open-Meteo) hourly.

The fetcher collects immediately on startup, then at `:00`, `:15`, `:30`, and
`:45`. Sensor timestamps are floored to their 15-minute bucket even if a custom polling interval is used.
`--once` collects once and exits. It does not expose an HTTP endpoint.

`backend/.env`: Govee key and building coordinates.
`database/.env`: database credentials. Both are gitignored.

From the project root, start the stack and follow collection logs:

```sh
docker compose up -d --build
docker compose logs -f backend
```

Put Govee CSVs in `import_data/` at the project root, then run separately:

```sh
docker compose run --rm --build importer --dry-run
docker compose run --rm importer
```

Uses filename sensor names, a 15-minute grid, and progress bars. Timestamps
use Eastern time (`America/New_York`) by default; override with `--timezone UTC`.
Missing hourly weather is fetched automatically; existing hours are skipped.
Later samples win within the import; existing DB readings are retained. Unmatched or invalid
files are skipped with a reason. Use `--sensor-map` with names shown in Govee to
resolve unmatched names. Fall-back hours use the first occurrence until the
clock repeats within a CSV, then the second; a lone ambiguous time defaults
to the first. `--dst-fold` overrides this choice. Historical weather uses the API's hourly timestamps
without shifting; its averaging/model resolution differs from live current data.
The importer is opt-in and never runs during normal `docker compose up`.

Devices are matched by the name shown in Govee, stored as `govee_device_id`.
New devices get integer IDs with no room assigned;
collection and imports never change room assignments or room metadata.

For an indoor-only preview using an existing local PostgreSQL database, set
`POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, and `POSTGRES_DB` to the
same values as FastAPI. The PostgreSQL server controls authentication. A local
Unix socket can use peer authentication. Put the current building account's
`GOVEE_API_KEY` in the private `backend/.env`. Run
`python backend/data_loader.py --indoor-only` for clock-aligned collection, or
use `--once --indoor-only` from an existing quarter-hour scheduler. Use one
scheduler per database. A scheduled one-shot reloads the key each invocation.

The bucket log distinguishes new rows, duplicate rows and skipped devices.
A partial poll stores the usable online readings. A poll with zero usable
readings exits unsuccessfully in one-shot mode. To verify recovery, compare
two consecutive scheduled bucket timestamps and inserted counts with
`platform_db.sensor_data`, then check the matching room and sensor in Explore.

To inspect the last two hours of indoor history in the database used by
FastAPI, run this read-only query. The timestamps identify bucket starts.
A missing quarter hour produces no row.

```sql
SELECT d.timestamp AT TIME ZONE 'UTC' AS bucket_utc,
       count(*) AS stored_sensor_readings,
       count(*) FILTER (WHERE s.room_number ~ '^6[0-9]{3}$') AS mapped_readings,
       count(DISTINCT s.room_number) FILTER (WHERE s.room_number ~ '^6[0-9]{3}$') AS sixth_floor_rooms
FROM platform_db.sensor_data AS d
JOIN platform_db.sensor AS s ON s.id = d.sensor_id
WHERE d.timestamp >= now() - interval '2 hours'
GROUP BY d.timestamp
ORDER BY d.timestamp DESC;
```

For this Mac’s login jobs and persistent database location, see the
[local collection handoff](../docs/dashboard-integration.md#1-connect-the-building-data-to-the-dashboard).

## Opt-in live floor rules

The indoor loop calls `live_priorities.after_ingestion` after every attempt, including failed collector attempts. It is a no-op unless `SENNOTT_LIVE_PRIORITIES=1`. Apply migration 005 first. Defaults keep bounds disabled pending Facilities approval. The optional standalone Azure reader does not require a collector poll or modify the remote collector. Episodes, coverage and frozen live predictions use separate tables; the 6107 trial and replay are untouched. See [Step 2 behavior and local verification](../docs/dashboard-integration.md#3-expand-evaluation-and-replay-across-the-floor).
