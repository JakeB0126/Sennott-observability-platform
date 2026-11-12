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

```sh
curl --fail -H "X-API-Key: $API_KEY" "$BASE_URL/export" -o sensor_data.csv
```

Set `BASE_URL` to the public HTTPS address and `API_KEY` in your shell first.
Temperatures are Fahrenheit, humidity is percent, radiation is W/m², and
returned timestamps are UTC.
