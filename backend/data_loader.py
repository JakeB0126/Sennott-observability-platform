#!/usr/bin/env python3
"""Load Govee readings immediately, then every quarter hour; fetch weather hourly.

Temperatures are Fahrenheit, humidity percent, radiation W/m². All timestamps
are UTC. Sensor timestamps label the start of their 15-minute bucket.
Outdoor timestamps label the UTC hour of collection. API values are
stored as returned, without shifting timestamps to their measurement intervals.

"""

import argparse
import json
import logging
import math
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import psycopg
from dotenv import load_dotenv

if __package__:
    from .govee_client import discover_sensors, poll_all
else:
    from govee_client import discover_sensors, poll_all

ROOT = Path(__file__).resolve().parents[1]
LOG = logging.getLogger("data_loader")


def connect():
    """Open a UTC database connection using the configured POSTGRES_* values."""
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        user=os.environ["POSTGRES_USER"],
        password=os.getenv("POSTGRES_PASSWORD"),
        dbname=os.environ["POSTGRES_DB"],
        connect_timeout=10,
        options="-c timezone=UTC",
    )


def number(value):
    """Return a finite float, or None for missing, boolean, or invalid values."""
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if math.isfinite(result) else None


def register_sensor(conn, device_name):
    """Resolve the name shown in Govee to an integer ID, preserving its room."""
    return conn.execute(
        """INSERT INTO platform_db.sensor (govee_device_id) VALUES (%s)
           ON CONFLICT (govee_device_id) DO UPDATE
           SET govee_device_id = EXCLUDED.govee_device_id RETURNING id""",
        (device_name,),
    ).fetchone()[0]


def store_sensors(conn, sensors, readings, timestamp):
    """Register devices and store online readings, preserving room assignments."""
    inserted = 0
    duplicates = 0
    with conn.transaction():
        for sensor in sensors:
            device_id = sensor["device"]
            sensor_id = register_sensor(conn, sensor.get("deviceName") or device_id)
            reading = readings.get(device_id)
            polled_at = (reading or {}).get("polled_at") or datetime.now(timezone.utc)
            conn.execute("""
                UPDATE platform_db.sensor SET last_poll_at=%s, reported_online=%s
                WHERE id=%s AND (last_poll_at IS NULL OR last_poll_at <= %s)
            """, (polled_at, reading.get("online") if reading else None, sensor_id, polled_at))
            # Offline values can be stale; don't insert them as new measurements.
            if not reading or not reading["online"]:
                continue
            temperature = number(reading["temperature"])
            humidity = number(reading["humidity"])
            if temperature is None and humidity is None:
                continue
            result = conn.execute(
                """INSERT INTO platform_db.sensor_data
                   (sensor_id, timestamp, temperature, humidity)
                   VALUES (%s, %s, %s, %s)
                   ON CONFLICT (sensor_id, timestamp) DO NOTHING""",
                (sensor_id, timestamp, temperature, humidity),
            )
            inserted += result.rowcount
            duplicates += 1 - result.rowcount
    return inserted, duplicates


def weather_rows(payload, now):
    """Label current API values with the UTC collection hour for hourly joins."""
    current = payload["current"]
    values = tuple(number(current[field]) for field in (
        "temperature_2m", "relative_humidity_2m", "shortwave_radiation"
    ))
    if any(value is None for value in values):
        raise ValueError("Open-Meteo returned missing or invalid current conditions")
    hour = now.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)
    return [(hour, *values)]


def fetch_weather(now):
    """Fetch current weather for private configured coordinates; no key needed."""
    query = urlencode({
        "latitude": float(os.environ["BUILDING_LATITUDE"]),
        "longitude": float(os.environ["BUILDING_LONGITUDE"]),
        "current": "temperature_2m,relative_humidity_2m,shortwave_radiation",
        "temperature_unit": "fahrenheit",
        "timezone": "UTC",
        "timeformat": "unixtime",
    })
    with urlopen("https://api.open-meteo.com/v1/forecast?" + query, timeout=30) as response:
        return weather_rows(json.load(response), now)


def store_weather(conn, rows):
    """Insert outdoor snapshots, replacing values if an hour already exists."""
    with conn.transaction():
        with conn.cursor() as cursor:
            cursor.executemany(
                """INSERT INTO platform_db.outside_conditions
                   (timestamp, temperature, humidity, radiation)
                   VALUES (%s, %s, %s, %s)
                   ON CONFLICT (timestamp) DO UPDATE SET
                     temperature = EXCLUDED.temperature,
                     humidity = EXCLUDED.humidity,
                     radiation = EXCLUDED.radiation""",
                rows,
            )


def wait_for_next_poll(interval):
    """Sleep until the next clock-aligned interval, skipping missed polls."""
    delay = interval - time.time() % interval
    LOG.info("Next collection in %.1f seconds", delay)
    time.sleep(delay)


def init():
    """Set up logging, arguments, configuration, and optional database creation."""
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="Pull once and exit")
    parser.add_argument("--indoor-only", action="store_true", help="Collect Govee sensors without weather")
    parser.add_argument("--init-db", action="store_true", help="Create tables in a fresh database first")
    parser.add_argument("--interval", type=int, default=900, help="Clock-aligned poll interval in seconds (default: 900)")
    args = parser.parse_args()
    if args.interval <= 0:
        parser.error("--interval must be positive")
    load_dotenv(ROOT / "database" / ".env")
    load_dotenv(ROOT / "backend" / ".env")
    required = ["POSTGRES_USER", "POSTGRES_DB", "GOVEE_API_KEY"]
    coordinates = [] if args.indoor_only else [("BUILDING_LATITUDE", 90), ("BUILDING_LONGITUDE", 180)]
    required.extend(key for key, _ in coordinates)
    missing = [key for key in required if not os.getenv(key)]
    if missing:
        parser.error("Missing configuration: " + ", ".join(missing))
    for key, limit in coordinates:
        try:
            value = float(os.environ[key])
        except ValueError:
            parser.error(f"{key} must be a number")
        if not math.isfinite(value) or not -limit <= value <= limit:
            parser.error(f"{key} must be between {-limit} and {limit}")
    api_key = os.environ["GOVEE_API_KEY"]
    if args.init_db:
        with connect() as conn:
            conn.execute((ROOT / "database" / "schema.sql").read_text())
        LOG.info("Created database schema")
    return args, api_key


def sensor_bucket_start(observed_at):
    """Label a measurement with the start of its quarter hour."""
    return observed_at.replace(minute=observed_at.minute // 15 * 15, second=0, microsecond=0)


def event_loop(api_key, interval=900, once=False, indoor_only=False):
    """Collect immediately, then wait for clock boundaries; fetch weather hourly."""
    last_weather_hour = None
    while True:
        now = datetime.now(timezone.utc)
        timestamp = sensor_bucket_start(now)
        failed = False
        try:
            sensors = discover_sensors(api_key)
            if not sensors:
                raise RuntimeError("Govee returned no temperature/humidity sensors")
            readings = poll_all(api_key, sensors)
            with connect() as conn:
                inserted, duplicates = store_sensors(conn, sensors, readings, timestamp)
            skipped = len(sensors) - inserted - duplicates
            LOG.info("Govee bucket %s: %d discovered, %d inserted, %d already stored, %d skipped",
                     timestamp.isoformat(), len(sensors), inserted, duplicates, skipped)
            if skipped == len(sensors):
                LOG.warning("No online sensor returned a usable measurement")
                failed = True
        except Exception:
            LOG.exception("Govee collection failed")
            failed = True

        # Run independently of collector success: PostgreSQL may have fresh readings
        # from another ingestion source, and a failed poll is not a recovery.
        try:
            if __package__:
                from .live_priorities import after_ingestion
            else:
                from live_priorities import after_ingestion
            after_ingestion()
        except Exception:
            LOG.exception("Live priority evaluation failed; previous issues retained")
            failed = True

        hour = now.replace(minute=0, second=0, microsecond=0)
        if not indoor_only and hour != last_weather_hour:
            try:
                rows = fetch_weather(now)
                with connect() as conn:
                    store_weather(conn, rows)
                last_weather_hour = hour
                LOG.info("Open-Meteo: stored current conditions for %s", hour.isoformat())
            except Exception:
                LOG.exception("Weather collection failed; will retry next cycle")
                failed = True
        if once:
            return 1 if failed else 0
        wait_for_next_poll(interval)


def main():
    """Initialize the fetcher, then start its collection loop."""
    args, api_key = init()
    return event_loop(api_key, interval=args.interval, once=args.once, indoor_only=args.indoor_only)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        LOG.info("Stopped")
