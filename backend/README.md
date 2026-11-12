# Backend

Python 3.10: Sensor data pull (Govee Cloud API) every 15 minutes, Outdoor data (Open-Meteo) hourly.

The fetcher collects immediately on startup, then at `:00`, `:15`, `:30`, and
`:45`. Sensor timestamps are floored to their 15-minute bucket.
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
