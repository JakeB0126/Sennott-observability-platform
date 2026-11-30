#!/usr/bin/env python3
"""Import Govee CSV exports with Eastern time by default and progress bars.

Ignore filename suffixes from _export_ onward. Floor sample times to the UTC
15-minute grid and keep the latest sample per sensor/bucket across input files.
Original CSVs are unchanged; existing database readings are retained.
"""

import argparse
import csv
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from tqdm import tqdm

if __package__:
    from .data_loader import ROOT, connect, number, register_sensor
    from .govee_client import discover_sensors
else:
    from data_loader import ROOT, connect, number, register_sensor
    from govee_client import discover_sensors


def sensor_name(path):
    """Read the sensor name, ignoring the export-date suffix."""
    name, separator, _ = path.stem.rpartition("_export_")
    if not separator or not name:
        raise ValueError(f"Unexpected export filename: {path.name}")
    return name


def sample_time(value, zone, fold=None):
    """Convert source timestamps to UTC; reject unresolved DST transitions."""
    naive = datetime.fromisoformat(value.strip())
    if naive.tzinfo is not None:
        return naive.astimezone(timezone.utc)
    candidates = {}
    for candidate_fold in (0, 1):
        local = naive.replace(tzinfo=zone, fold=candidate_fold)
        utc = local.astimezone(timezone.utc)
        if utc.astimezone(zone).replace(tzinfo=None) == naive:
            candidates[candidate_fold] = utc
    if not candidates:
        raise ValueError(f"Nonexistent local time during DST transition: {value}")
    if len(set(candidates.values())) > 1 and fold is None:
        raise ValueError(f"Ambiguous local time {value}; specify --dst-fold 0 or 1")
    return candidates[0 if fold is None else fold]


def read_samples(path, zone, fold):
    """Stream readings, treating a repeated clock hour as the second DST fold."""
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream)
        header = next(reader, [])
        if len(header) != 3 or header[1:] != ["Temperature_Fahrenheit", "Relative_Humidity"]:
            raise ValueError(f"Unexpected CSV columns in {path.name}")
        hour, previous, occurrence = None, None, 0
        for line, row in enumerate(reader, start=2):
            if not row or all(not field.strip() for field in row):
                continue
            try:
                if len(row) != 3:
                    raise ValueError("Expected three columns")
                local = datetime.fromisoformat(row[0].strip())
                current_hour = local.replace(minute=0, second=0, microsecond=0)
                if current_hour != hour:
                    hour, previous, occurrence = current_hour, None, 0
                if previous is not None and local <= previous:
                    occurrence = 1
                previous = local
                timestamp = sample_time(row[0], zone, occurrence if fold is None else fold)
                temperature, humidity = number(row[1]), number(row[2])
                for text, value in zip(row[1:], (temperature, humidity)):
                    if text.strip() and value is None:
                        raise ValueError("Invalid numeric measurement")
                if temperature is not None or humidity is not None:
                    yield timestamp, temperature, humidity
            except ValueError as error:
                raise ValueError(f"{path.name}:{line}: {error}") from error


def resolve_sensors(conn, names, mapping_path):
    """Match names shown in Govee or explicitly mapped names, never room names."""
    candidates = {}
    for (device,) in conn.execute("SELECT govee_device_id FROM platform_db.sensor"):
        candidates[device] = {device}
    explicit = json.loads(mapping_path.read_text()) if mapping_path else {}
    if not isinstance(explicit, dict) or any(not isinstance(v, str) or not v for v in explicit.values()):
        raise ValueError("--sensor-map must contain export names mapped to names shown in Govee")
    unresolved = [name for name in names if name not in explicit and len(candidates.get(name, ())) != 1]
    if unresolved and os.getenv("GOVEE_API_KEY"):
        try:
            sensors = discover_sensors(os.environ["GOVEE_API_KEY"])
        except (OSError, RuntimeError) as error:
            tqdm.write(f"Govee discovery failed; using available database/map matches: {error}")
            sensors = []
        discovered = {}
        for sensor in sensors:
            discovered.setdefault(sensor.get("deviceName"), set()).add(sensor["device"])
        candidates.update(discovered)
    result = {}
    for name in names:
        devices = {explicit[name]} if name in explicit else candidates.get(name, set())
        if len(devices) != 1:
            continue
        device_name = explicit.get(name, name)
        result[name] = register_sensor(conn, device_name)
    return result


def backfill_weather(conn):
    """Fetch only dates with missing weather for staged sample hours."""
    missing = {row[0] for row in conn.execute("""
        SELECT DISTINCT date_trunc('hour', samples.sample_time, 'UTC') AS hour
        FROM csv_samples samples
        LEFT JOIN platform_db.outside_conditions weather
          ON weather.timestamp = date_trunc('hour', samples.sample_time, 'UTC')
        WHERE weather.timestamp IS NULL
    """)}
    if not missing:
        tqdm.write("Weather already present; no API requests needed.")
        return
    ranges = []
    for day in sorted({hour.date() for hour in missing}):
        if ranges and day == ranges[-1][1] + timedelta(days=1) and day.month == ranges[-1][0].month:
            ranges[-1] = (ranges[-1][0], day)
        else:
            ranges.append((day, day))
    for start, end in tqdm(ranges, desc="Weather", unit="batch"):
        query = urlencode({
            "latitude": float(os.environ["BUILDING_LATITUDE"]),
            "longitude": float(os.environ["BUILDING_LONGITUDE"]),
            "start_date": start.isoformat(), "end_date": end.isoformat(),
            "hourly": "temperature_2m,relative_humidity_2m,shortwave_radiation",
            "temperature_unit": "fahrenheit", "timezone": "UTC", "timeformat": "unixtime",
        })
        with urlopen("https://archive-api.open-meteo.com/v1/archive?" + query, timeout=60) as response:
            hourly = json.load(response)["hourly"]
        rows = []
        for stamp, temp, humidity, radiation in zip(
            hourly["time"], hourly["temperature_2m"],
            hourly["relative_humidity_2m"], hourly["shortwave_radiation"],
        ):
            timestamp = datetime.fromtimestamp(stamp, timezone.utc)
            values = tuple(number(v) for v in (temp, humidity, radiation))
            if timestamp in missing and all(v is not None for v in values):
                rows.append((timestamp, *values))
        with conn.cursor() as cursor:
            cursor.executemany(
                """INSERT INTO platform_db.outside_conditions
                   (timestamp, temperature, humidity, radiation) VALUES (%s, %s, %s, %s)
                   ON CONFLICT (timestamp) DO NOTHING""", rows,
            )
        missing.difference_update(row[0] for row in rows)
    if missing:
        tqdm.write(f"Weather unavailable for {len(missing)} hours; outdoor joins remain empty there.")


def insert_buckets(conn):
    """Merge staged samples, preserving existing sensor/bucket keys."""
    return conn.execute("""
        INSERT INTO platform_db.sensor_data (sensor_id, timestamp, temperature, humidity)
        SELECT DISTINCT ON (sensor_id, bucket)
            sensor_id, bucket, temperature, humidity
        FROM (
            SELECT *, to_timestamp(floor(extract(epoch FROM sample_time) / 900) * 900) AS bucket
            FROM csv_samples
        ) samples
        ORDER BY sensor_id, bucket, sample_time DESC, sequence DESC
        ON CONFLICT (sensor_id, timestamp) DO NOTHING
    """).rowcount


def import_files(conn, files, zone, args):
    """Skip unmatched/invalid files; stage valid samples with per-file rollback."""
    exports = {}
    for path in files:
        try:
            exports[path] = sensor_name(path)
        except ValueError as error:
            tqdm.write(f"Skipping {path.name}: {error}")
    ids = resolve_sensors(conn, set(exports.values()), args.sensor_map)
    conn.execute("""CREATE TEMP TABLE csv_samples (
        sequence bigint GENERATED ALWAYS AS IDENTITY,
        sensor_id integer, sample_time timestamptz,
        temperature double precision, humidity double precision
    ) ON COMMIT DROP""")
    count = 0
    for path, name in tqdm(exports.items(), desc="Importing", unit="file"):
        if name not in ids:
            tqdm.write(f"Skipping {path.name}: no unique sensor ID; use --sensor-map to resolve")
            continue
        file_count = 0
        try:
            with conn.transaction():
                with conn.cursor() as cursor:
                    with cursor.copy("COPY csv_samples (sensor_id, sample_time, temperature, humidity) FROM STDIN") as copy:
                        for timestamp, temperature, humidity in read_samples(path, zone, args.dst_fold):
                            copy.write_row((ids[name], timestamp, temperature, humidity))
                            file_count += 1
        except (ValueError, OSError, UnicodeError, csv.Error) as error:
            tqdm.write(f"Skipping {path.name}: {error}")
            continue
        if file_count:
            count += file_count
    if not count:
        return 0, 0
    inserted = insert_buckets(conn)
    if not args.indoor_only:
        backfill_weather(conn)
    return count, inserted


def main():
    """Import CSVs with Eastern timestamps by default, or validate them only."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--timezone", default="eastern", choices=("UTC", "America/New_York", "eastern"), help="CSV source timezone (default: eastern)")
    parser.add_argument("--dst-fold", type=int, choices=(0, 1), help="Override automatic fall-back detection: 0 first occurrence, 1 second")
    parser.add_argument("--sensor-map", type=Path, help="JSON mapping export sensor names to names shown in Govee")
    parser.add_argument("--indoor-only", action="store_true", help="Skip outdoor weather backfill")
    parser.add_argument("--dry-run", action="store_true", help="Validate CSVs without database or API access")
    args = parser.parse_args()
    files = sorted(args.directory.glob("*.csv"))
    if not files:
        parser.error("No CSV files found")
    zone = ZoneInfo("America/New_York" if args.timezone == "eastern" else args.timezone)
    load_dotenv(ROOT / "database" / ".env")
    load_dotenv(ROOT / "backend" / ".env")
    try:
        if args.dry_run:
            count = 0
            valid = 0
            for path in tqdm(files, desc="Validating", unit="file"):
                try:
                    sensor_name(path)
                    file_count = sum(1 for _ in read_samples(path, zone, args.dst_fold))
                except (ValueError, OSError, UnicodeError, csv.Error) as error:
                    tqdm.write(f"Skipping {path.name}: {error}")
                    continue
                count += file_count
                valid += 1
            print(f"Validated {count:,} samples across {valid} files; skipped {len(files) - valid}. Nothing imported.")
        else:
            with connect() as conn:
                count, inserted = import_files(conn, files, zone, args)
            print(f"Committed {inserted:,} readings from {count:,} samples.")
    except (ValueError, KeyError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
