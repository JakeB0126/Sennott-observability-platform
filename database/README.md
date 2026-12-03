# Database

PostgreSQL 17.11 stores indoor sensor readings and outdoor conditions for the
building configured privately in `backend/.env`. All application tables live
in the `platform_db` schema. [schema.sql](schema.sql) defines the database structure.

## Schema diagram

![Database schema](schema.png)

## Data collection

Indoor readings are collected every 15 minutes; outdoor conditions are fetched
once per UTC hour. Both temperature columns use Fahrenheit. Humidity is
percent, radiation is W/m², and the loader uses UTC timestamps.

Outdoor conditions use the current collection hour, without waiting for a
completed hour or shifting timestamps backward. All sensors share the same
outdoor snapshot. Queries associate readings by UTC hour rather than a
foreign key between indoor and outdoor records.

PL/pgSQL functions `get_sensors`, `get_latest_readings`, and
`get_outside_conditions` serve current data; `get_sensor_id` and
`get_sensor_readings` support sensor history. The `export_readings` view provides
the CSV join below. Definitions are in [schema.sql](schema.sql).

## Initialization and operation

Database credentials are in `database/.env`; the Govee API key and building
coordinates are in `backend/.env`. Database files persist in `database/data/`.

`schema.sql` runs only when initializing an empty data directory. Normal
restarts preserve existing data and do not rerun the script. Later schema
changes require explicit migrations.

The loader waits for the database health check before starting. PostgreSQL
is available internally at `postgres:5432`, with no published host port.

From the project root:

```sh
docker compose up -d --build
```

SQL session:

```sh
docker compose exec postgres sh -c 'PGOPTIONS="-c search_path=platform_db" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

## Joined readings for CSV output

`GET /export` downloads this join as `sensor_data.csv` with a header row.
Each indoor reading joins to its sensor and the single outdoor snapshot for
its UTC hour. The left join preserves indoor readings if weather collection
fails for that hour.

```sql
SELECT
    sd.timestamp,
    s.id AS sensor_id,
    s.govee_device_id,
    s.room_number,
    r.name AS room_name,
    r.zone,
    r.room_orientation,
    sd.temperature AS indoor_temperature,
    sd.humidity AS indoor_humidity,
    oc.temperature AS outdoor_temperature,
    oc.humidity AS outdoor_humidity,
    oc.radiation
FROM platform_db.sensor_data sd
JOIN platform_db.sensor s
    ON s.id = sd.sensor_id
LEFT JOIN platform_db.room r
    ON r.room_number = s.room_number
LEFT JOIN platform_db.outside_conditions oc
    ON oc.timestamp = date_trunc('hour', sd.timestamp, 'UTC')
ORDER BY sd.timestamp DESC, s.id;
```

Migration `005_live_priorities.sql` adds opt-in live episodes, evidence watermarks, reporting expectations, first-available model predictions and a coverage snapshot. It is separate from immutable trials and historical replay. Apply it explicitly before enabling the evaluator; the API gracefully reports unavailable when it is absent. It was applied only to isolated local test databases during Step 2 verification.
