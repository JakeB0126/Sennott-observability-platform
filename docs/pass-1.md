# Pass 1 local data and verification

The local PostgreSQL 16.13 database contains 1,513,806 distinct sensor/bucket
readings from 54 sensor histories. Its first bucket starts at 2024-09-17
17:15 UTC and its last at 2026-10-01 16:15 UTC. All latest sixth-floor
readings were stale when checked on November 28, 2026. There was no configured
deployment credential or host database connection in this checkout. The
deployed data, collector freshness and production mappings remain unverified.

## Source and coverage

The corrected inputs below are untracked files in the neighboring
`building-observability-data` checkout on `codex/phase-2-audit`. A clean checkout
of its HEAD (`48d996a`) does not include them. Corrected processed streams,
the mentor-verified predecessor exports and correction/analysis workspace also
have local-only files. Keep the checkout available for reproduction.

| Relative input in the data checkout | SHA-256 |
| --- | --- |
| `metadata/phase2_sensor_registry_20261118.csv` | `172c95d8fb8ba218bdbcdf9c36de7b897c67529ea4eae93ea27a4a9e49bc9602` |
| `1-minute-interval-data/master/current_phase2_dataset.json` | `1c1a5c06b8cde2dfa4742dd1ca918d70eeb63caa259417ed6e4de663ed93f2fe` |
| `1-minute-interval-data/master/phase2_corrected_20261118_manifest.json` | `a799a14865c113bbae7604198a509a0ed9a300e1b2e22e0fa7e828b7a46ced18` |

The importer follows the pointer, verifies the manifest digest and checks the
complete registry against the manifest by full sensor name, room, mapping
status, confidence and source before updating PostgreSQL. The manifest
identifies 53 minute histories and one supplemental quarter-hour history.
The archive loader checks every source file against its manifest hash and
reuses the CSV importer's latest-sample-per-UTC-quarter merge. It processes
one sensor per transaction. Overlapping bucket keys retain the existing row.

The source clock lacks offsets. Local reconstruction assumes America/New_York.
The manifest import withheld 3,062 samples with ambiguous or nonexistent local
times or empty measurements. The subsequent import of 56 original 15-minute
exports used the existing importer's Eastern/repeated-hour convention and
added 9,254 previously absent buckets from 1,487,861 input samples. This order
preserves the corrected histories on overlap. The stored timestamps label
bucket starts. Original exports were read in place.

Metadata-only reconciliation retained 1,513,806 readings, the same sensor IDs
and the same time span. The 28 confirmed high-confidence and 19 supported
medium-confidence records cover 43 sixth-floor room IDs. `H5100_3986-Matt_Off`
maps to 6205 and `H5100_4F2B-6419` to 6419, both with medium confidence.
Each mapping carries the status, confidence and exact registry/manifest source.

Six histories have no verified individual room: 3310 (conflicting candidates),
502D and 0F29 (Panos area), 5E3D, OD3F and legacy 1169. The registry leaves
1169 unresolved despite its filename. Explore diagnostics retains all six full
identifiers. Legacy 5390 remains in shared storage for existing consumers and
is excluded from floor reads, room history and diagnostics.

**Map join keys** are the following string values of `rooms[].room_id` from
`GET /api/floor/latest` and `GET /api/floor/snapshot?at=<offset-timestamp>`.

```text
6101 6103 6104 6105 6107 6110 6111 6113 6117 6119 6127
6129 6131 6133 6139 6141 6143 6145 6148 6203 6205 6209
6211 6215 6305 6307 6309 6313 6317 6329 6405 6408 6412
6419 6421 6423 6427 6429 6503 6507 6512 6514 6803
```

Verified examples from the local latest response:

| Room ID | Sensor ID | Full sensor name | Reading time (UTC) | °F | % RH | Freshness | Mapping confidence |
| --- | ---: | --- | --- | ---: | ---: | --- | --- |
| 6205 | 12 | H5100_3986-Matt_Off | 2026-07-12T19:00:00Z | 70.16 | 69.3 | stale | medium |
| 6419 | 18 | H5100_4F2B-6419 | 2026-03-23T20:15:00Z | 69.44 | 35.9 | stale | medium |

Read `rooms[].sensors[]` for values and mapping confidence. Use
`GET /api/rooms/{room_id}/history?start=<UTC>&end=<UTC>` for independent
series keyed by `sensor_id`. Rooms 6110, 6317, 6329 and 6514 each have two
histories. Keep both IDs, including replacements. The historical assignment
alone cannot identify today's installed device.

Across all mapped sixth-floor sensors the longest interval between consecutive
available bucket starts ran from May 8, 2026 at 16:15 UTC to June 16 at 15:15 UTC
(38 days, 23 hours). Individual sensors have additional gaps. Those gaps are
visible in Explore, including leading and trailing gaps within each date range.

## Reproduce in an isolated local database

Use the backend and server requirements files. Start a local PostgreSQL cluster
and set `POSTGRES_HOST` to its Unix socket directory, `POSTGRES_PORT`,
`POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB=sennott_pass1`.
For an existing Pass 1 database, run
`python backend/backfill_archive.py "$DATA_REPO" --mappings-only`.
This applies the additive metadata migration and reconciles the sensor inventory
in one transaction without opening reading files. On a fresh database, use the following commands from the project root.
`DATA_REPO` points to a checkout of building-observability-data with the
versioned manifest and its source files.

```sh
createdb -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" "$POSTGRES_DB"
psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -f database/schema.sql
python backend/backfill_archive.py "$DATA_REPO"
python backend/import_csv.py "$DATA_REPO/15-minute-interval-data/raw" --indoor-only
```

Start FastAPI with the local database configuration and a server-side
`API_KEY`: `uvicorn main:app --app-dir server --host 127.0.0.1`.
Use the [dashboard setup](../README.md) in a second terminal.

## Local checks

Chrome exercised the compiled React app through its same-origin proxy, FastAPI
and PostgreSQL. At 2024-09-17 17:29:59 UTC, room 6329 had no eligible data.
At 17:30, both sensor rows showed their separate 17:15 buckets. Other rooms
with no eligible readings displayed missing values. The current view showed
stale readings. Explore showed a leading missing interval and two separate
sensor histories on September 17, and an empty day for both on May 10, 2026.
An injected service failure showed an error and retry restored database rows.

Checks also covered the exclusive history end, the 31-day limit, unknown rooms,
timezone validation and direct API-key enforcement. Browser requests stayed
on the dashboard origin without an API key header. Existing research chart tests
continue to check path breaks across missing values. Pass 1 history uses tables.

A second, isolated PostgreSQL database supplied explicitly synthetic current
rows to exercise the latest route in Chrome. It covered a two-sensor room with
fresh values and partial humidity, an older stale room, a mapped sensor without
readings, and a room without any mapped sensor. The existing authenticated
`/fetchall`, `/fetch` and `/export` routes also succeeded against that database.

The cleanup compared all 54 registry records with the API. Chrome verified the
archive-only queue, diagnostic exclusions, both spot checks and Pittsburgh
time with the browser set to Tokyo. An isolated collector test verified stale,
missing and confirmed-offline issues, issue filtering, multiple sensors, an
uninstrumented room and fresh values outside the draft range. The queue requires
a recent explicit collector status. Temperature rules await approval.

The workspace frontend passed 60 tests, ESLint and its Vite production build.
Four archive API checks and two queue-rule tests also passed.
The end-to-end check used the Vite preview proxy on loopback. The optional
Compose/Caddy dashboard and deployed infrastructure were not exercised.

With this archive loaded and the local dashboard running, repeat the read-only
API boundary, gap and range checks with `python server/check_backfilled_rooms.py`.
Set `DASHBOARD_ORIGIN` when the local dashboard uses a port other than 5173.
