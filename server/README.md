# API

Python 3.10, FastAPI, and psycopg3. Serves stored data through Caddy; requests
do not poll Govee or Open-Meteo. API reads use the database functions and export view.

Set `API_KEY` in gitignored `server/.env`. Compose also loads `database/.env`.
The key is loaded at startup; recreate the server after changing it:

```sh
docker compose up -d --build --force-recreate server
```

Every endpoint below requires `X-API-Key: <key>`. CORS allows all origins for
GET requests with that header. Missing or incorrect keys return `401`.

## GET /fetchall

Returns every sensor's latest available reading and the latest outdoor conditions.

```json
{
  "outsideTemp": 61.3,
  "outsideHumidity": 53,
  "outsideRadiation": 573,
  "sensors": [
    {"name": "sensor-name", "data": {"temp": 70.7, "hum": 43.9}}
  ]
}
```

Missing values are `null`. Older readings remain the latest available until new
ones are collected; the response does not indicate whether a sensor is online.

## GET /fetch

Required query parameters: `sensor_name` (a name from `/fetchall`) and `start`.
Optional `end` defaults to current UTC. Use ISO timestamps such as
`2026-10-30T16:00:00Z`; timestamps without a timezone mean UTC.
Both boundaries are inclusive; results are chronological.

```json
{
  "name": "sensor-name",
  "data": [
    {"timestamp": "2026-10-30T16:00:00Z", "temp": 70.7, "hum": 43.9}
  ]
}
```

No matching readings returns `data: []`. An unknown sensor returns `404`;
missing/invalid parameters or `start > end` return `422`.

## GET /export

Downloads all joined indoor readings, sensor/room metadata, and hourly outdoor
conditions as `sensor_data.csv`, including column headers.
Data is copied to a temporary file in chunks;
the file is removed after delivery.
Only one export runs at a time per API process; concurrent export requests return `429`.

Set the separate `EXPORT_PASSWORD` in private `server/.env`. Explore's research export dialog checks this password through `POST /export/unlock`, then starts a native browser download. Its signed, Secure, HttpOnly cookie expires after five minutes. HTTPS is required; no CSV is buffered in frontend JavaScript. Missing configuration returns 503; an incorrect password returns 403. API-key authentication still applies to both export routes.

```sh
curl --fail -H "X-API-Key: $API_KEY" -H "X-Export-Password: $EXPORT_PASSWORD" "$BASE_URL/export" -o sensor_data.csv
```

Set `BASE_URL` to the public HTTPS address and `API_KEY` in your shell first.
Temperatures are Fahrenheit, humidity is percent, radiation is W/m², and
returned timestamps are UTC.

## Room reads

The dashboard uses three authenticated GET routes. All times are ISO 8601
with an explicit offset. The database connection returns UTC. The room primary
key is the room number and the sensor primary key is its database integer ID.
The schema has no floor column. The sixth-floor inventory consists of registered
four-digit room numbers beginning with 6. Room assignments reflect the database
inventory at request time. Historical placement changes are not tracked.

- `/api/floor/latest` reads the latest stored bucket per sensor at server time.
- `/api/floor/snapshot?at=2024-09-17T17:30:00Z` reads the last **completed**
  bucket per sensor. A 17:15 bucket can contain a sample as late as 17:29:59,
  so it first becomes eligible at 17:30. Exact sample and arrival times are
  unavailable. This endpoint reconstructs measurement history from today's database.
- `/api/rooms/6329/history?start=2024-09-17T00:00:00Z&end=2024-09-18T00:00:00Z`
  returns buckets whose start is in `[start, end)`, ordered per sensor.
  A positive range of at most 31 days is required (422), including up to 31 whole Pittsburgh calendar dates across the autumn clock change. An unregistered
  or out-of-floor room returns 404. Database errors return 503.

Snapshot shape (illustrative values):

```json
{"as_of":"2024-09-17T17:30:00Z","units":{"temperature":"°F","humidity":"% RH"},"bucket_minutes":15,
 "rooms":[{"room_id":"6000","sensors":[{"sensor_id":1,"sensor_name":"Example","timestamp":"2024-09-17T17:15:00Z","temperature":70,"humidity":null,"state":"fresh"}]}],
 "unmapped_sensors":[{"sensor_id":2,"sensor_name":"Unassigned example"}]}
```

A bucket in the current or immediately previous quarter hour is fresh. Earlier
buckets are stale. This describes storage cadence. With no eligible row, state is missing and
timestamp and values are null. Either metric may be null independently.
Registered rooms without sensors have an empty sensor list. Sensors without a
room appear separately for mapping review. Devices explicitly marked with a fifth-floor prefix (F5 followed by an underscore or hyphen) are omitted from sixth-floor diagnostics.

History shape (illustrative values):

```json
{"room_id":"6000","start":"2024-09-17T00:00:00Z","end":"2024-09-18T00:00:00Z","bucket_minutes":15,
 "units":{"temperature":"°F","humidity":"% RH"},
 "sensors":[{"sensor_id":1,"sensor_name":"Example","state":"available","readings":[{"timestamp":"2024-09-17T17:15:00Z","temperature":70,"humidity":null}]}]}
```

An absent bucket is a gap. Empty history returns state `missing` and
`readings: []` for that sensor. No averaging, interpolation, or carry-forward
is applied to the history series.

Snapshot, history and diagnostic sensor entries include `mapping_status`,
`mapping_confidence` and `mapping_source` (nullable). The source identifies
the registry and corrected manifest by path and digest. The current snapshot
also returns `last_poll_at` (UTC collection interval) and `reported_online`
(boolean, or null for an unknown result). These fields describe that poll.
Historical snapshots omit poll status.

The legacy latest response still has `review_queue` for compatibility; Live Priorities no longer consumes it. An archive-only database returns
`{"live_monitoring":false,"issues":[]}`. A recent explicit collector status
in the current or previous quarter hour enables the queue. Only recently
polled sensors are considered. Each issue contains `room_id`, `sensor_id`,
`sensor_name`, `issue`, `type` and nullable `last_reading`. An explicit
negative connectivity report can create an offline issue. A failed or
indeterminate status check leaves connectivity unknown. Missing, incomplete
and stale readings are availability issues. No temperature range is approved.
Read [the verified inventory and scope](https://github.com/JakeB0126/Sennott-observability-platform/blob/e4eafaa6ffdd8a59b8840871eb9d2ddb4ac70594/docs/pass-1.md#source-and-coverage) for the map join keys.

Each sensor in latest and historical floor responses also includes
`first_available` and `last_available` (UTC, nullable), the bounds of its
full stored series for date selection. These metadata fields are independent
of the as-of cutoff on the displayed measurement.

## Live Priorities

The Docker image includes the replay reader and shared policy. Enable `SENNOTT_REPLAY_DEMO=1` only after preparing `floor_replay` and the February baseline report. Replay availability is returned even when no live evaluation exists, so historical navigation is independent of live monitoring. Retired histories in the reviewed service roster are excluded from current evaluation while their earlier readings remain available.

`GET /api/priorities/live` (API key required) reads the persisted floor-wide evaluator report. It never computes issues in the request handler. `issues` contains active episodes ordered High before Review, with stable episode IDs, room/sensor, opened/evidence/last-reading timestamps and supporting evidence. `checks`, `unresolved_mappings`, and `excluded_floor5` expose coverage separately. `evaluator_stale` warns after 30 minutes without a successful run; it does not clear issues. No run/migration returns `live_monitoring:false` with an explanation.

The default scope is `live`. The explicitly labeled test view (`SENNOTT_PRIORITIES_TEST_VIEW=1`) requires a separate `sennott_step2_test*` database and reads only `local-test` episodes. See [implementation, limits, and reproduction](../docs/dashboard-integration.md#3-expand-evaluation-and-replay-across-the-floor). The frontend proxy allowlists this read route; no browser write route was added.
