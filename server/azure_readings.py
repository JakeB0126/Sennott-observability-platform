"""Read the project VM's existing observations for the operator's local preview."""
import asyncio
import json
import os
from datetime import datetime
from pathlib import Path

from fastapi import HTTPException
from psycopg import sql

# psql uses the container's existing database login. No remote secret is copied.
PSQL = """sudo -n docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=12000 -c timezone=UTC' sennott-observability-platform-postgres-1 sh -c 'exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d observability_t13'"""
LIMIT = asyncio.Semaphore(4)


async def query(statement, *values):
    select = sql.SQL(statement).format(*(sql.Literal(v) for v in values))
    command = sql.SQL("SELECT row_to_json(r) FROM ({}) AS r;").format(select).as_string()
    async with LIMIT:
        proc = await asyncio.create_subprocess_exec(
            "ssh", "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
            "-o", "IdentitiesOnly=yes", "-o", "ConnectTimeout=6",
            "-i", str(Path(os.environ["SENNOTT_AZURE_IDENTITY"]).expanduser()),
            "azureuser@cs1980capstonet13.swedencentral.cloudapp.azure.com", PSQL,
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            output, _ = await asyncio.wait_for(proc.communicate(command.encode()), timeout=22)
            if proc.returncode:
                raise HTTPException(503, "Azure readings unavailable")
        except asyncio.TimeoutError:
            raise HTTPException(503, "Azure readings timed out") from None
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
    return [json.loads(line) for line in output.splitlines()]


async def snapshot(metadata, cutoff):
    records = await query("""
        SELECT s.govee_device_id AS name, d.timestamp, d.temperature, d.humidity,
          (SELECT min(timestamp) FROM platform_db.sensor_data WHERE sensor_id=s.id) AS first_available,
          (SELECT max(timestamp) FROM platform_db.sensor_data WHERE sensor_id=s.id) AS last_available
        FROM platform_db.sensor s LEFT JOIN LATERAL (
          SELECT timestamp, temperature, humidity FROM platform_db.sensor_data
          WHERE sensor_id=s.id AND timestamp <= {} ORDER BY timestamp DESC LIMIT 1
        ) d ON true
    """, cutoff)
    by_name = {r["name"]: r for r in records}
    for row in metadata:
        record = by_name.get(row["sensor_name"], {})
        for key in ("timestamp", "first_available", "last_available"):
            value = record.get(key)
            row[key] = datetime.fromisoformat(value) if value else None
        for key in ("temperature", "humidity"):
            row[key] = record.get(key)
        row.setdefault("last_poll_at", None)
        row.setdefault("reported_online", None)
    return metadata


async def history(metadata, start, end):
    if not metadata:
        return []
    by_name = {r["sensor_name"]: r for r in metadata}
    records = await query("""
        SELECT s.govee_device_id AS name, d.timestamp, d.temperature, d.humidity
        FROM platform_db.sensor s JOIN platform_db.sensor_data d ON d.sensor_id=s.id
        WHERE s.govee_device_id = ANY({}::text[]) AND d.timestamp >= {} AND d.timestamp < {}
        ORDER BY s.id, d.timestamp
    """, list(by_name), start, end)
    readings = {}
    for record in records:
        name = record.pop("name")
        readings.setdefault(name, []).append(record)
    rows = []
    for name, sensor in by_name.items():
        fields = {key: value for key, value in sensor.items() if key != "room_id"}
        for record in readings.get(name, [{"timestamp": None}]):
            rows.append({**fields, **record})
    return rows
