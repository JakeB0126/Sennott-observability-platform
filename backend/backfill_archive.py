"""Load the corrected archive into an initialized, local Pass 1 database."""
import argparse
import csv
import re
import hashlib
import json
import os
from pathlib import Path

from data_loader import connect, register_sensor
from import_csv import insert_buckets


REGISTRY = "metadata/phase2_sensor_registry_20261118.csv"
POINTER = "1-minute-interval-data/master/current_phase2_dataset.json"


def read_inventory(root):
    pointer = json.loads((root / POINTER).read_text())
    payload = (root / pointer["manifest"]).read_bytes()
    if hashlib.sha256(payload).hexdigest() != pointer["manifest_sha256"]:
        raise ValueError("Corrected manifest does not match the dataset pointer")
    archive = json.loads(payload)
    entries = archive["sensors"] + archive["supplemental_histories"]
    registry_bytes = (root / REGISTRY).read_bytes()
    rows = list(csv.DictReader(registry_bytes.decode("utf-8-sig").splitlines()))
    registry = {row["sensor_name"]: row for row in rows}
    names = {entry["sensor_name"] for entry in entries}
    if names != registry.keys() or len(names) != len(entries) or len(names) != len(rows):
        raise ValueError("Manifest and registry sensor identities disagree")
    for entry in entries:
        row = registry[entry["sensor_name"]]
        for field in ("room_number", "mapping_confidence", "mapping_status", "mapping_source"):
            if (entry[field] or "N/A") != (row[field] or "N/A"):
                raise ValueError(f"{entry['sensor_name']}: inconsistent {field}")
    source = f"{REGISTRY} sha256:{hashlib.sha256(registry_bytes).hexdigest()}; {pointer['manifest']} sha256:{pointer['manifest_sha256']}"
    return entries, source


def reconcile(conn, entries, source):
    ids = {}
    for entry in entries:
        name = entry["sensor_name"]
        sensor = register_sensor(conn, name)
        ids[name] = sensor
        room = entry["room_number"]
        supported = (entry["mapping_status"], entry["mapping_confidence"]) in {
            ("confirmed_room", "high"), ("supported_room_medium_confidence", "medium"),
        }
        # Keep known out-of-floor placements in the inventory so the dashboard
        # excludes them from both room reads and unassigned diagnostics.
        outside = room and re.fullmatch(r"5[0-9]{3}", room)
        if not outside and not (supported and room and re.fullmatch(r"6[0-9]{3}", room)):
            room = None
        if room:
            conn.execute("INSERT INTO platform_db.room (room_number) VALUES (%s) ON CONFLICT DO NOTHING", (room,))
        conn.execute("""
            UPDATE platform_db.sensor SET room_number=%s, mapping_status=%s,
                mapping_confidence=%s, mapping_source=%s WHERE id=%s
        """, (room, entry["mapping_status"], entry["mapping_confidence"], source, sensor))
    return ids


def import_history(conn, root, entry, sensor):
    path = root / entry["processed_file"]
    with path.open("rb") as stream:
        digest = hashlib.sha256()
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
        if digest.hexdigest() != entry["sha256"]:
            raise ValueError(f"Archive checksum mismatch: {path.name}")
        stream.seek(0)
        conn.execute("""CREATE TEMP TABLE archive_rows (
            sequence bigint GENERATED ALWAYS AS IDENTITY, local_time timestamp,
            temperature double precision, humidity double precision, source_room text
        ) ON COMMIT DROP""")
        cols = "local_time, temperature, humidity"
        if entry["schema"] != "raw_three_column":
            cols += ", source_room"
        with conn.cursor() as cursor, cursor.copy(
            f"COPY archive_rows ({cols}) FROM STDIN WITH (FORMAT CSV, HEADER TRUE)"
        ) as copy:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                copy.write(chunk)
    # Source-clock offsets were not retained. Withhold nonexistent or ambiguous
    # Eastern wall times rather than placing those samples in a guessed UTC bucket.
    conn.execute("""CREATE TEMP VIEW csv_samples AS
        SELECT sequence, %s::integer AS sensor_id, sample_time, temperature, humidity
        FROM (SELECT *, local_time AT TIME ZONE 'America/New_York' AS sample_time FROM archive_rows) r
        WHERE (temperature IS NOT NULL OR humidity IS NOT NULL)
          AND local_time = timezone('America/New_York', sample_time)
          AND local_time <> timezone('America/New_York', sample_time - interval '1 hour')
          AND local_time <> timezone('America/New_York', sample_time + interval '1 hour')
    """ % int(sensor))
    inserted = insert_buckets(conn)
    withheld = conn.execute("SELECT (SELECT count(*) FROM archive_rows) - count(*) FROM csv_samples").fetchone()[0]
    conn.execute("DROP VIEW csv_samples")
    return inserted, withheld


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data_repo", type=Path)
    parser.add_argument("--mappings-only", action="store_true", help="Reconcile sensor metadata without opening reading files")
    args = parser.parse_args()
    if not os.environ.get("POSTGRES_HOST", "").startswith("/") or os.getenv("POSTGRES_DB") != "sennott_pass1":
        parser.error("Use a local PostgreSQL Unix socket and database sennott_pass1")
    entries, source = read_inventory(args.data_repo)
    with connect() as conn:
        migration = Path(__file__).resolve().parents[1] / "database/migrations/001_dashboard_sensor.sql"
        conn.execute(migration.read_text())
        ids = reconcile(conn, entries, source)
    print(f"Reconciled {len(ids)} sensor records")
    if args.mappings_only:
        return
    for entry in entries:
        with connect() as conn:
            counts = import_history(conn, args.data_repo, entry, ids[entry["sensor_name"]])
        print(entry["sensor_name"], "inserted buckets / withheld samples:", *counts, flush=True)


if __name__ == "__main__":
    main()
