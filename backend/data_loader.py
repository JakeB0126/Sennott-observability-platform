#!/usr/bin/env python3
"""Load Govee readings every 10 minutes and Open-Meteo data hourly.

Temperatures are Fahrenheit, humidity percent, radiation W/m². All timestamps
are UTC. Outdoor timestamps label the UTC hour of collection. API values are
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
        password=os.environ["POSTGRES_PASSWORD"],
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


def store_sensors(conn, sensors, readings, timestamp):
    """Refresh sensor names and store online readings without duplicates."""
    saved = 0
    with conn.transaction():
        for sensor in sensors:
            device_id = sensor["device"]
            sensor_id = conn.execute(
                """INSERT INTO platform_db.sensor (govee_device_id, name)
                   VALUES (%s, %s)
                   ON CONFLICT (govee_device_id) DO UPDATE SET name = EXCLUDED.name
                   RETURNING id""",
                (device_id, sensor.get("deviceName") or device_id),
            ).fetchone()[0]
            reading = readings.get(device_id)
            # Offline values can be stale; don't insert them as new measurements.
            if not reading or not reading["online"]:
                continue
            temperature = number(reading["temperature"])
            humidity = number(reading["humidity"])
            if temperature is None and humidity is None:
                continue
            conn.execute(
                """INSERT INTO platform_db.sensor_data
                   (sensor_id, timestamp, temperature, humidity)
                   VALUES (%s, %s, %s, %s)
                   ON CONFLICT (sensor_id, timestamp) DO NOTHING""",
                (sensor_id, timestamp, temperature, humidity),
            )
            saved += 1
    return saved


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


def main():
    """Validate configuration and collect on schedule, isolating source failures."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="Pull once and exit")
    parser.add_argument("--init-db", action="store_true", help="Create tables in a fresh database first")
    parser.add_argument("--interval", type=int, default=600, help="Sensor poll interval in seconds (default: 600)")
    args = parser.parse_args()
    if args.interval <= 0:
        parser.error("--interval must be positive")
    load_dotenv(ROOT / "database" / ".env")
    load_dotenv(ROOT / "backend" / ".env")
    missing = [key for key in (
        "POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB", "GOVEE_API_KEY",
        "BUILDING_LATITUDE", "BUILDING_LONGITUDE",
    ) if not os.getenv(key)]
    if missing:
        parser.error("Missing configuration: " + ", ".join(missing))
    for key, limit in (("BUILDING_LATITUDE", 90), ("BUILDING_LONGITUDE", 180)):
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

    last_weather_hour = None
    while True:
        started = time.monotonic()
        now = datetime.now(timezone.utc)
        failed = False
        try:
            sensors = discover_sensors(api_key)
            if not sensors:
                raise RuntimeError("Govee returned no temperature/humidity sensors")
            readings = poll_all(api_key, sensors)
            with connect() as conn:
                saved = store_sensors(conn, sensors, readings, now)
            LOG.info("Govee: stored %d readings from %d sensors; names refreshed", saved, len(sensors))
            if saved < len(sensors):
                LOG.warning("Skipped %d offline, failed, or empty readings", len(sensors) - saved)
        except Exception:
            LOG.exception("Govee collection failed")
            failed = True

        hour = now.replace(minute=0, second=0, microsecond=0)
        if hour != last_weather_hour:
            try:
                rows = fetch_weather(now)
                with connect() as conn:
                    store_weather(conn, rows)
                last_weather_hour = hour
                LOG.info("Open-Meteo: stored current conditions for %s", hour.isoformat())
            except Exception:
                LOG.exception("Weather collection failed; will retry next cycle")
                failed = True
        if args.once:
            return 1 if failed else 0
        time.sleep(max(0, args.interval - (time.monotonic() - started)))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        LOG.info("Stopped")
