"""Serve current conditions and sensor reading history from PostgreSQL."""

import hmac
import logging
import os
import secrets
import time
from asyncio import Lock, to_thread
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from tempfile import NamedTemporaryFile
from zoneinfo import ZoneInfo

import psycopg
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel


API_KEY = os.getenv("API_KEY", "")
EXPORT_PASSWORD = os.getenv("EXPORT_PASSWORD", "")
EXPORT_COOKIE_KEY = secrets.token_bytes(32)
EXPORT_LOCK = Lock()


AZURE_PREVIEW = bool(os.getenv("SENNOTT_AZURE_IDENTITY"))
if AZURE_PREVIEW:
    if __package__:
        from . import azure_readings
    else:
        import azure_readings


async def mapped_rooms(request, room_id=None, with_polls=False):
    poll_columns = ", s.last_poll_at, s.reported_online" if with_polls else ""
    statement = f"""
        SELECT r.room_number AS room_id, s.id AS sensor_id, s.govee_device_id AS sensor_name,
               s.mapping_status, s.mapping_confidence, s.mapping_source{poll_columns}
        FROM platform_db.room r LEFT JOIN platform_db.sensor s USING (room_number)
        WHERE r.room_number ~ '^6[0-9]{{3}}$'
    """
    params = ()
    if room_id is not None:
        statement += " AND r.room_number = %s"
        params = (room_id,)
    return await read_rows(request, statement + " ORDER BY r.room_number, s.id", params)


class ExportDownload(FileResponse):
    """Remove the export and release its slot, including on disconnect."""

    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            try:
                os.unlink(self.path)
            finally:
                EXPORT_LOCK.release()


def api_key_check(request: Request):
    """Check the request key against the value loaded once at startup."""
    key = request.headers.get("X-API-Key", "")
    if not API_KEY:
        raise HTTPException(status_code=503, detail="API key not configured")
    if not secrets.compare_digest(key.encode(), API_KEY.encode()):
        raise HTTPException(status_code=401, detail="Invalid API key")


def export_signature(expires):
    return hmac.digest(EXPORT_COOKIE_KEY, expires.encode(), "sha256").hex()


def export_password_check(request: Request):
    """Require the research password or a five-minute, signed browser cookie."""
    if not EXPORT_PASSWORD:
        raise HTTPException(503, "Research export is not configured")
    password = request.headers.get("X-Export-Password", "")
    if password and secrets.compare_digest(password.encode(), EXPORT_PASSWORD.encode()):
        return
    expires, _, signature = request.cookies.get("export_access", "").partition(".")
    if (0 < len(expires) <= 12 and expires.isascii() and expires.isdigit()
            and int(expires) > time.time()
            and len(signature) == 64 and signature.isascii()
            and secrets.compare_digest(signature, export_signature(expires))):
        return
    raise HTTPException(403, "Export password required")


class ExportAccess(BaseModel):
    password: str


class SensorData(BaseModel):
    temp: float | None
    hum: float | None


class Sensor(BaseModel):
    name: str
    data: SensorData


class FetchAll(BaseModel):
    outsideTemp: float | None
    outsideHumidity: float | None
    outsideRadiation: float | None
    sensors: list[Sensor]


class Reading(SensorData):
    timestamp: datetime


class Fetch(BaseModel):
    name: str
    data: list[Reading]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Open a small shared database pool and close it on shutdown."""
    async with AsyncConnectionPool(
        kwargs={
            "host": os.getenv("POSTGRES_HOST", "localhost"),
            "port": os.getenv("POSTGRES_PORT", "5432"),
            "user": os.environ["POSTGRES_USER"],
            "password": os.environ["POSTGRES_PASSWORD"],
            "dbname": os.environ["POSTGRES_DB"],
            "connect_timeout": 10,
            "options": "-c timezone=UTC",
            "autocommit": True,
            "row_factory": dict_row,
        },
        min_size=1,
        max_size=4,
        timeout=10,
        open=False,
    ) as pool:
        await pool.wait(timeout=30)
        app.state.pool = pool
        yield


app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["X-API-Key"],
    expose_headers=["Content-Disposition"],
)


@app.post("/export/unlock", dependencies=[Depends(api_key_check)], status_code=204)
async def unlock_export(access: ExportAccess):
    """Authorize a native browser download without putting passwords in URLs."""
    if not EXPORT_PASSWORD:
        raise HTTPException(503, "Research export is not configured")
    if not secrets.compare_digest(access.password.encode(), EXPORT_PASSWORD.encode()):
        raise HTTPException(403, "Incorrect export password")
    if EXPORT_LOCK.locked():
        raise HTTPException(429, "An export is already in progress. Try again when it finishes.")
    expires = str(int(time.time()) + 300)
    response = Response(status_code=204)
    response.set_cookie("export_access", expires + "." + export_signature(expires),
                        max_age=300, secure=True, httponly=True, samesite="strict")
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/export", dependencies=[Depends(api_key_check), Depends(export_password_check)], response_class=FileResponse)
async def export_csv(request: Request):
    """Copy all joined readings to disk in chunks and download the CSV."""
    if EXPORT_LOCK.locked():
        raise HTTPException(status_code=429, detail="An export is already in progress")
    await EXPORT_LOCK.acquire()
    output = None
    try:
        output = NamedTemporaryFile(prefix="sensor-export-", suffix=".csv", delete=False)
        with output:
            async with request.app.state.pool.connection() as conn:
                async with conn.cursor() as cursor:
                    async with cursor.copy(
                        "COPY (SELECT * FROM platform_db.export_readings) TO STDOUT WITH (FORMAT CSV, HEADER)"
                    ) as copy:
                        buffer = bytearray()
                        async for chunk in copy:
                            buffer.extend(chunk)
                            if len(buffer) >= 65536:
                                await to_thread(output.write, buffer)
                                buffer.clear()
                        if buffer:
                            await to_thread(output.write, buffer)
        return ExportDownload(
            output.name,
            media_type="text/csv",
            filename="sensor_data.csv",
        )
    except BaseException:
        try:
            if output is not None:
                os.unlink(output.name)
        finally:
            EXPORT_LOCK.release()
        raise


@app.get("/fetch", response_model=Fetch, dependencies=[Depends(api_key_check)])
async def fetch(request: Request, sensor_name: str, start: datetime, end: datetime | None = None):
    """Return readings in an inclusive time range; naive timestamps mean UTC."""
    start = start.replace(tzinfo=timezone.utc) if start.tzinfo is None else start.astimezone(timezone.utc)
    end = end or datetime.now(timezone.utc)
    end = end.replace(tzinfo=timezone.utc) if end.tzinfo is None else end.astimezone(timezone.utc)
    if start > end:
        raise HTTPException(status_code=422, detail="start must be before or equal to end")
    try:
        async with request.app.state.pool.connection() as conn:
            async with conn.cursor() as cursor:
                await cursor.execute(
                    "SELECT platform_db.get_sensor_id(%s) AS id",
                    (sensor_name,),
                )
                sensor = await cursor.fetchone()
                if sensor["id"] is None:
                    raise HTTPException(status_code=404, detail="Sensor not found")
                await cursor.execute(
                    "SELECT * FROM platform_db.get_sensor_readings(%s, %s, %s)",
                    (sensor["id"], start, end),
                )
                readings = await cursor.fetchall()
    except (psycopg.Error, PoolTimeout):
        logging.getLogger(__name__).exception("Unable to fetch sensor history")
        raise HTTPException(status_code=503, detail="Database unavailable") from None
    return {"name": sensor_name, "data": readings}


@app.get("/fetchall", response_model=FetchAll, dependencies=[Depends(api_key_check)])
async def fetchall(request: Request):
    """Include every sensor, its latest available reading, and the latest weather."""
    try:
        async with request.app.state.pool.connection() as conn:
            async with conn.cursor() as cursor:
                await cursor.execute("SELECT * FROM platform_db.get_sensors()")
                sensors = await cursor.fetchall()
                await cursor.execute("SELECT * FROM platform_db.get_latest_readings()")
                readings = {row["sensor_id"]: row for row in await cursor.fetchall()}
                await cursor.execute("SELECT * FROM platform_db.get_outside_conditions()")
                weather = await cursor.fetchone()
    except (psycopg.Error, PoolTimeout):
        logging.getLogger(__name__).exception("Unable to fetch stored readings")
        raise HTTPException(status_code=503, detail="Database unavailable") from None
    weather = weather or {}
    return {
        "outsideTemp": weather.get("temperature"),
        "outsideHumidity": weather.get("humidity"),
        "outsideRadiation": weather.get("radiation"),
        "sensors": [
            {
                "name": sensor["govee_device_id"],
                "data": {
                    "temp": readings.get(sensor["id"], {}).get("temperature"),
                    "hum": readings.get(sensor["id"], {}).get("humidity"),
                },
            }
            for sensor in sensors
        ],
    }


BUCKET = timedelta(minutes=15)
HISTORY_LIMIT = timedelta(days=31)
UNITS = {"temperature": "°F", "humidity": "% RH"}


def utc_time(value):
    if value.utcoffset() is None:
        raise HTTPException(422, "Include a UTC offset in each timestamp")
    return value.astimezone(timezone.utc)


async def read_rows(request, sql, params=()):
    try:
        async with request.app.state.pool.connection() as conn:
            cursor = await conn.execute(sql, params)
            return await cursor.fetchall()
    except (psycopg.Error, PoolTimeout):
        logging.getLogger(__name__).exception("Room readings unavailable")
        raise HTTPException(503, "Database unavailable") from None


def review_queue(rooms, bucket, at):
    issues = []
    monitored = False
    for room in rooms:
        for sensor in room["sensors"]:
            poll = sensor["last_poll_at"]
            if poll is None or not bucket - BUCKET <= poll <= at:
                continue
            online = sensor["reported_online"]
            missing = sensor["state"] in ("stale", "missing")
            if online is not None or missing:
                monitored = True
            if online is False:
                issue, kind, reason = "Sensor reported offline", "connectivity", "Collector explicitly reported offline."
            elif missing:
                issue, kind = "Not reporting", "availability"
                reason = "Last reading is stale." if sensor["timestamp"] else "No stored reading for this polled sensor."
            elif online is None:
                issue, kind, reason = "Sensor status unavailable", "connectivity", "The poll returned no connectivity status."
            elif sensor["temperature"] is None or sensor["humidity"] is None:
                issue, kind, reason = "Incomplete reading", "availability", "Temperature or humidity is missing."
            else:
                continue
            issues.append({"id": f"{sensor['sensor_id']}/{issue}", "issue": issue, "type": kind,
                           "severity": "Review" if online is False or missing else "Informational",
                           "reason": reason, "evidence_at": poll,
                           "room_id": room["room_id"], "sensor_id": sensor["sensor_id"],
                           "sensor_name": sensor["sensor_name"], "last_reading": sensor["timestamp"]})
    issues.sort(key=lambda i: (i["severity"] != "Review", i["issue"] != "Sensor reported offline",
                               -i["evidence_at"].timestamp(), i["room_id"], i["sensor_id"]))
    return {"live_monitoring": monitored, "issues": issues if monitored else []}


@app.get("/api/priorities/live", dependencies=[Depends(api_key_check)])
async def live_priorities(request: Request):
    """Read persisted episodes only. API access never drives detection or recovery."""
    now = datetime.now(timezone.utc)
    empty = {"as_of": now, "live_monitoring": False, "issues": [],
             "replay_demo_enabled": os.getenv("SENNOTT_REPLAY_DEMO") == "1",
             "reason": "Floor-wide evaluator is disabled or has not completed a cycle."}
    exists = await read_rows(request, "SELECT to_regclass('platform_db.live_priority_run') AS relation")
    if not exists[0]["relation"]:
        return empty
    scope = "local-test" if os.getenv("SENNOTT_PRIORITIES_TEST_VIEW") == "1" else "live"
    if scope == "local-test" and not os.environ["POSTGRES_DB"].startswith("sennott_step2_test"):
        raise HTTPException(503, "Test view requires a separate test database")
    rows = await read_rows(request, "SELECT report,evaluated_at FROM platform_db.live_priority_run WHERE scope=%s", (scope,))
    if not rows:
        return empty
    report = rows[0]["report"]
    report["evaluator_stale"] = now - rows[0]["evaluated_at"] > timedelta(minutes=30)
    report["replay_demo_enabled"] = os.getenv("SENNOTT_REPLAY_DEMO") == "1"
    return report


@app.get("/api/replays/floor", dependencies=[Depends(api_key_check)])
async def historical_issue_floor(request: Request, start: datetime, end: datetime):
    if os.getenv("SENNOTT_REPLAY_DEMO") != "1":
        raise HTTPException(404, "Local replay disabled")
    start,end = utc_time(start),utc_time(end)
    zone = ZoneInfo("America/New_York")
    local_span = end.astimezone(zone).replace(tzinfo=None) - start.astimezone(zone).replace(tzinfo=None)
    if start >= end or local_span > HISTORY_LIMIT:
        raise HTTPException(422, "Choose a positive range of up to 31 Pittsburgh days")
    if __package__:
        from .historical_replay import fetch_replay
    else:
        from historical_replay import fetch_replay
    return await fetch_replay(request,start,end)


@app.get("/api/replays/6107-winter", dependencies=[Depends(api_key_check)])
async def winter_issue_replay(request: Request):
    if os.getenv("SENNOTT_REPLAY_DEMO") != "1":
        raise HTTPException(404, "Local replay disabled")
    rows = await read_rows(request, "SELECT report FROM platform_db.issue_replay WHERE replay_id=%s", ("6107-winter",))
    if not rows:
        raise HTTPException(404, "Run the February issue replay first")
    return rows[0]["report"]


async def floor_snapshot(request, at, historical):
    bucket = at.replace(minute=at.minute // 15 * 15, second=0, microsecond=0)
    cutoff = bucket - BUCKET if historical else at
    if AZURE_PREVIEW:
        rows = await azure_readings.snapshot(await mapped_rooms(request, with_polls=not historical), cutoff)
    else:
        rows = await read_rows(request, """
            SELECT r.room_number AS room_id, s.id AS sensor_id, s.govee_device_id AS sensor_name,
                   s.mapping_status, s.mapping_confidence, s.mapping_source,
                   (SELECT min(h.timestamp) FROM platform_db.sensor_data h WHERE h.sensor_id = s.id) AS first_available,
                   (SELECT max(h.timestamp) FROM platform_db.sensor_data h WHERE h.sensor_id = s.id) AS last_available,
                   s.last_poll_at, s.reported_online, d.timestamp, d.temperature, d.humidity
            FROM platform_db.room r
            LEFT JOIN platform_db.sensor s USING (room_number)
            LEFT JOIN LATERAL (
                SELECT timestamp, temperature, humidity FROM platform_db.sensor_data
                WHERE sensor_id = s.id AND timestamp <= %s ORDER BY timestamp DESC LIMIT 1
            ) d ON true
            WHERE r.room_number ~ '^6[0-9]{3}$'
            ORDER BY r.room_number, s.id
        """, (cutoff,))
    rooms = {}
    for row in rows:
        room_id = row.pop("room_id")
        room = rooms.setdefault(room_id, {"room_id": room_id, "sensors": []})
        if row["sensor_id"] is not None:
            timestamp = row["timestamp"]
            row["state"] = ("missing" if timestamp is None else
                            "stale" if timestamp < bucket - BUCKET else "fresh")
            if AZURE_PREVIEW and not historical:
                poll = row.get("last_poll_at")
                if poll is None or not bucket-BUCKET <= poll <= at:
                    row.update(last_poll_at=None, reported_online=None)
            if historical:
                row.pop("last_poll_at")
                row.pop("reported_online")
            room["sensors"].append(row)
    unmapped = await read_rows(request, """
        SELECT id AS sensor_id, govee_device_id AS sensor_name, mapping_status,
               mapping_confidence, mapping_source FROM platform_db.sensor
        WHERE room_number IS NULL AND govee_device_id !~* '^F5[_-]'
        ORDER BY id
    """)
    response = {"as_of": at, "units": UNITS, "bucket_minutes": 15,
            "rooms": list(rooms.values()), "unmapped_sensors": unmapped}
    if not historical:
        response["replay_demo_enabled"] = os.getenv("SENNOTT_REPLAY_DEMO") == "1"
        response["review_queue"] = review_queue(rooms.values(), bucket, at)
    if AZURE_PREVIEW:
        if not historical:
            response["connectivity_source"] = "local_collector"
        response["reading_source"] = "observability_t13"
        response["recent_readings"] = any(sensor["state"] == "fresh"
            for room in rooms.values() for sensor in room["sensors"])
    return response


@app.get("/api/floor/latest", dependencies=[Depends(api_key_check)])
async def latest_floor(request: Request):
    return await floor_snapshot(request, datetime.now(timezone.utc), False)


@app.get("/api/floor/snapshot", dependencies=[Depends(api_key_check)])
async def historical_floor(request: Request, at: datetime):
    return await floor_snapshot(request, utc_time(at), True)


def history_window(start, end):
    start, end = utc_time(start), utc_time(end)
    # A Pittsburgh calendar month of 31 selected dates can include a 25-hour day.
    zone = ZoneInfo("America/New_York")
    local_start, local_end = start.astimezone(zone), end.astimezone(zone)
    calendar_range = (local_start.time() == local_end.time() == datetime.min.time()
                      and 0 < (local_end.date() - local_start.date()).days <= 31)
    if not (timedelta(0) < end - start <= HISTORY_LIMIT or calendar_range):
        raise HTTPException(422, "Choose a positive range of up to 31 days")
    return start, end


@app.get("/api/rooms/{room_id}/estimates", dependencies=[Depends(api_key_check)])
async def temperature_estimates(request: Request, room_id: str, start: datetime, end: datetime):
    start, end = history_window(start, end)
    version = "phase2-6105-peerT-q4-v1"
    if room_id != "6105":
        return {"room_id": room_id, "reason": "unsupported_room", "estimates": []}
    rows = await read_rows(request, """
        SELECT timestamp, temperature, unavailable_reason FROM platform_db.temperature_estimate
        WHERE room_id=%s AND model_version=%s AND timestamp >= %s AND timestamp < %s
        ORDER BY timestamp
    """, (room_id, version, start, end))
    return {"room_id": room_id, "model_version": version, "units": "°F",
            "reason": None if rows else "window_not_replayed", "estimates": rows}


@app.get("/api/rooms/{room_id}/history", dependencies=[Depends(api_key_check)])
async def room_history(request: Request, room_id: str, start: datetime, end: datetime):
    start, end = history_window(start, end)
    if AZURE_PREVIEW:
        rows = await azure_readings.history(await mapped_rooms(request, room_id), start, end)
    else:
        rows = await read_rows(request, """
            SELECT s.id AS sensor_id, s.govee_device_id AS sensor_name,
                   s.mapping_status, s.mapping_confidence, s.mapping_source, d.timestamp, d.temperature, d.humidity
            FROM platform_db.room r
            LEFT JOIN platform_db.sensor s USING (room_number)
            LEFT JOIN platform_db.sensor_data d ON d.sensor_id = s.id
                AND d.timestamp >= %s AND d.timestamp < %s
            WHERE r.room_number = %s AND r.room_number ~ '^6[0-9]{3}$'
            ORDER BY s.id, d.timestamp
        """, (start, end, room_id))
    if not rows:
        raise HTTPException(404, "Sixth-floor room not found")
    sensors = {}
    for row in rows:
        sensor_id, name = row.pop("sensor_id"), row.pop("sensor_name")
        if sensor_id is not None:
            mapping = {key: row.pop(key) for key in ("mapping_status", "mapping_confidence", "mapping_source")}
            sensor = sensors.setdefault(sensor_id, {**mapping, "sensor_id": sensor_id, "sensor_name": name,
                                                    "state": "missing", "readings": []})
            if row["timestamp"] is not None:
                sensor["state"] = "available"
                sensor["readings"].append(row)
    return {"room_id": room_id, "start": start, "end": end, "bucket_minutes": 15,
            "units": UNITS, "sensors": list(sensors.values())}
