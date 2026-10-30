"""Serve the latest stored sensor readings and weather through GET /fetchall."""

import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime

import psycopg
from fastapi import FastAPI, HTTPException, Request
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel


class Sensor(BaseModel):
    govee_device_id: str
    room_number: str | None
    room_name: str | None
    temperature: float | None
    humidity: float | None


class Weather(BaseModel):
    temperature: float | None
    humidity: float | None
    radiation: float | None


class FetchAll(BaseModel):
    timestamp: datetime | None
    sensors: list[Sensor]
    outside_conditions: Weather | None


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


@app.get("/fetchall", response_model=FetchAll)
async def fetchall(request: Request):
    """Include every sensor, its latest available reading, and the latest weather."""
    try:
        async with request.app.state.pool.connection() as conn:
            async with conn.cursor() as cursor:
                await cursor.execute("""
                    SELECT s.govee_device_id, s.room_number,
                           r.name AS room_name,
                           reading.temperature, reading.humidity
                    FROM platform_db.sensor s
                    LEFT JOIN platform_db.room r ON r.room_number = s.room_number
                    LEFT JOIN LATERAL (
                        SELECT temperature, humidity
                        FROM platform_db.sensor_data
                        WHERE sensor_id = s.id
                        ORDER BY timestamp DESC LIMIT 1
                    ) reading ON true
                    ORDER BY s.id
                """)
                sensors = await cursor.fetchall()
                await cursor.execute("""
                    SELECT timestamp, temperature, humidity, radiation
                    FROM platform_db.outside_conditions
                    ORDER BY timestamp DESC LIMIT 1
                """)
                weather = await cursor.fetchone()
    except (psycopg.Error, PoolTimeout):
        logging.getLogger(__name__).exception("Unable to fetch stored readings")
        raise HTTPException(status_code=503, detail="Database unavailable") from None
    timestamp = weather.pop("timestamp").replace(microsecond=0) if weather else None
    return {"timestamp": timestamp, "sensors": sensors, "outside_conditions": weather}
