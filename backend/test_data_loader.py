"""Collector cadence must not change the storage resolution."""
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

from backend import data_loader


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
