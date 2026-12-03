"""Collector cadence must not change the storage resolution."""
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

from backend import data_loader, govee_client


class CollectorTests(unittest.TestCase):
    def test_custom_poll_interval_keeps_quarter_hour_storage(self):
        polled_at = datetime(2026, 12, 1, 18, 29, 45, tzinfo=timezone.utc)
        sensor = {"device": "test-device", "deviceName": "test-sensor"}
        conn = MagicMock()
        with patch.object(data_loader, "datetime") as clock, \
             patch.object(data_loader, "discover_sensors", return_value=[sensor]), \
             patch.object(data_loader, "poll_all", return_value={}), \
             patch.object(data_loader, "connect", return_value=conn), \
             patch.object(data_loader, "store_sensors", return_value=(1, 0)) as store:
            clock.now.return_value = polled_at
            result = data_loader.event_loop("example", interval=60, once=True, indoor_only=True)
        self.assertEqual(result, 0)
        self.assertEqual(store.call_args.args[-1], polled_at.replace(minute=15, second=0))

    def test_response_time_survives_storage_in_a_quarter_bucket(self):
        response_at = datetime(2026, 12, 1, 5, 9, 12, 345678, tzinfo=timezone.utc)
        bucket = response_at.replace(minute=0, second=0, microsecond=0)
        sensor = {"device": "test-device", "sku": "test"}
        for online in (True, False):
            with self.subTest(online=online):
                payload = {"payload": {"capabilities": [
                    {"instance":"online","state":{"value":online}},
                    {"instance":"sensorTemperature","state":{"value":72}}]}}
                with patch.object(govee_client, "api_request", return_value=payload), patch.object(govee_client, "datetime") as clock:
                    clock.now.return_value = response_at
                    reading = govee_client.read_sensor("example", sensor)
                conn = MagicMock()
                with patch.object(data_loader, "register_sensor", return_value=6):
                    data_loader.store_sensors(conn, [sensor], {"test-device":reading}, bucket)
                writes = conn.execute.call_args_list
                self.assertEqual(writes[0].args[1], (response_at, online, 6, response_at))
                self.assertEqual(len(writes), 2 if online else 1)
                if online:
                    self.assertEqual(writes[1].args[1][1], bucket)
