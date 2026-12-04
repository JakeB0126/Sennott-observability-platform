"""Export authorization and download cleanup without a real database."""
import asyncio
from contextlib import ExitStack, asynccontextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import main


class Copy:
    async def __aiter__(self):
        yield b"timestamp,indoor_temperature\n"
        yield b"2026-12-04T16:00:00Z,70\n"


class Cursor:
    @asynccontextmanager
    async def copy(self, statement):
        yield Copy()


class Connection:
    @asynccontextmanager
    async def cursor(self):
        yield Cursor()


class Pool:
    @asynccontextmanager
    async def connection(self):
        yield Connection()


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.multiple(main, API_KEY="test-api-key", EXPORT_PASSWORD="test-export-password",
                                        EXPORT_LOCK=asyncio.Lock()))
        self.stack.enter_context(patch.object(main.app.state, "pool", Pool(), create=True))
        self.directory = self.stack.enter_context(TemporaryDirectory())
        self.stack.enter_context(patch.object(main, "NamedTemporaryFile", side_effect=lambda **kwargs:
                                      NamedTemporaryFile(dir=self.directory, **kwargs)))
        self.client = TestClient(main.app, base_url="https://testserver", headers={"X-API-Key": "test-api-key"})
        self.addCleanup(self.client.close)

    def unlock(self, password="test-export-password"):
        return self.client.post("/export/unlock", json={"password": password})

    def test_password_is_required_before_expensive_export(self):
        self.assertEqual(self.client.get("/export").status_code, 403)
        self.assertEqual(self.unlock("wrong").status_code, 403)
        self.assertEqual(list(Path(self.directory).iterdir()), [])
        self.assertFalse(main.EXPORT_LOCK.locked())

    def test_api_key_is_still_required(self):
        self.client.headers.pop("X-API-Key")
        self.assertEqual(self.unlock().status_code, 401)
        self.assertEqual(self.client.get("/export").status_code, 401)

    def test_cookie_unlock_download_and_cleanup(self):
        response = self.unlock()
        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.content, b"")
        for setting in ("HttpOnly", "Secure", "SameSite=strict", "Max-Age=300"):
            self.assertIn(setting, response.headers["set-cookie"])
        response = self.client.get("/export")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.text, "timestamp,indoor_temperature\n2026-12-04T16:00:00Z,70\n")
        self.assertIn("attachment", response.headers["content-disposition"])
        self.assertFalse(main.EXPORT_LOCK.locked())
        self.assertEqual(list(Path(self.directory).iterdir()), [])

    def test_direct_research_client_can_supply_password_header(self):
        response = self.client.get("/export", headers={"X-Export-Password": "test-export-password"})
        self.assertEqual(response.status_code, 200)

    def test_expired_or_tampered_cookie_is_rejected(self):
        self.unlock()
        with patch.object(main.time, "time", return_value=time.time() + 301):
            self.assertEqual(self.client.get("/export").status_code, 403)
        self.client.cookies.clear()
        self.client.cookies.set("export_access", "9999999999." + "0" * 64)
        self.assertEqual(self.client.get("/export").status_code, 403)

    def test_export_busy_is_reported_without_another_export(self):
        asyncio.run(main.EXPORT_LOCK.acquire())
        try:
            self.assertEqual(self.unlock().status_code, 429)
            response = self.client.get("/export", headers={"X-Export-Password": "test-export-password"})
            self.assertEqual(response.status_code, 429)
            self.assertEqual(list(Path(self.directory).iterdir()), [])
        finally:
            main.EXPORT_LOCK.release()

    def test_missing_configuration_fails_closed(self):
        with patch.object(main, "EXPORT_PASSWORD", ""):
            self.assertEqual(self.unlock().status_code, 503)
            self.assertEqual(self.client.get("/export").status_code, 503)
