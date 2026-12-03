"""Discover Govee sensors and fetch their current readings."""

import json
import logging
import uuid
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.error import HTTPError
from urllib.request import Request, urlopen

API_ROOT = "https://openapi.api.govee.com/router/api/v1"
MAX_WORKERS = 10


def api_request(api_key, path, payload=None):
    """Send an authenticated GET or POST request and reject API errors."""
    body = json.dumps(payload).encode() if payload is not None else None
    request = Request(
        API_ROOT + path,
        data=body,
        method="POST" if body else "GET",
        headers={"Govee-API-Key": api_key, "Content-Type": "application/json"},
    )
    with urlopen(request, timeout=20) as response:
        result = json.load(response)
    if result.get("code") != 200:
        raise RuntimeError(f"Govee returned API code {result.get('code')} for {path}")
    return result


def discover_sensors(api_key):
    """List devices that report temperature or humidity."""
    devices = api_request(api_key, "/user/devices").get("data", [])
    return [
        device for device in devices
        if {cap.get("instance") for cap in device.get("capabilities", [])}
        & {"sensorTemperature", "sensorHumidity"}
    ]


def read_sensor(api_key, sensor):
    """Fetch one sensor's name, readings, and online status."""
    result = api_request(api_key, "/device/state", {
        "requestId": str(uuid.uuid4()),
        "payload": {"sku": sensor["sku"], "device": sensor["device"]},
    })
    polled_at = datetime.now(timezone.utc)
    states = {
        cap.get("instance"): cap.get("state", {}).get("value")
        for cap in result.get("payload", {}).get("capabilities", [])
    }
    return {
        "polled_at": polled_at,
        "sensor_id": sensor["device"],
        "sensor_name": sensor.get("deviceName") or sensor["device"],
        "temperature": states.get("sensorTemperature"),
        "humidity": states.get("sensorHumidity"),
        "online": states["online"] if isinstance(states.get("online"), bool) else None,
    }


def poll_all(api_key, sensors):
    """Read sensors concurrently, leaving connectivity unknown on request failure."""
    readings = {}
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        jobs = {executor.submit(read_sensor, api_key, sensor): sensor for sensor in sensors}
        for job in as_completed(jobs):
            sensor = jobs[job]
            try:
                reading = job.result()
            except Exception as exc:
                reason = f"HTTP {exc.code}" if isinstance(exc, HTTPError) else type(exc).__name__
                logging.getLogger(__name__).warning("Device state request failed (%s)", reason)
                reading = {
                    "polled_at": datetime.now(timezone.utc),
                    "sensor_id": sensor["device"],
                    "sensor_name": sensor.get("deviceName") or sensor["device"],
                    "temperature": None,
                    "humidity": None,
                    "online": None,
                }
            readings[reading["sensor_id"]] = reading
    return readings
