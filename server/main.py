"""Serve current conditions and sensor reading history from PostgreSQL."""

import logging
import os
import secrets
from asyncio import Lock, to_thread
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from tempfile import NamedTemporaryFile

import psycopg
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel


API_KEY = os.getenv("API_KEY", "")
EXPORT_LOCK = Lock()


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


@app.get("/export", dependencies=[Depends(api_key_check)], response_class=FileResponse)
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
