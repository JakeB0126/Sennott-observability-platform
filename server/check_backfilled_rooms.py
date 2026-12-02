"""Read-only regression checks against the documented local Pass 1 archive."""
import json
import os
import unittest
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen


ORIGIN = os.getenv("DASHBOARD_ORIGIN", "http://127.0.0.1:5173")
HISTORY = "/api/rooms/6329/history"


def read(path, **params):
    with urlopen(ORIGIN + path + "?" + urlencode(params), timeout=10) as response:
        return json.load(response)


def snapshot_6329(at):
    snapshot = read("/api/floor/snapshot", at=at)
    return next(room["sensors"] for room in snapshot["rooms"] if room["room_id"] == "6329")


class BackfilledRoomTests(unittest.TestCase):
    def test_reconciled_inventory(self):
        snapshot = read("/api/floor/latest")
        locations = {s["sensor_name"]: (r["room_id"], s["mapping_confidence"])
                     for r in snapshot["rooms"] for s in r["sensors"]}
        self.assertEqual(len(snapshot["rooms"]), 43)
        self.assertEqual(len(locations), 47)
        self.assertEqual(locations["H5100_3986-Matt_Off"], ("6205", "medium"))
        self.assertEqual(locations["H5100_4F2B-6419"], ("6419", "medium"))
        diagnostic_names = {s["sensor_name"] for s in snapshot["unmapped_sensors"]}
        archive_diagnostics = [s for s in snapshot["unmapped_sensors"] if s["mapping_source"]]
        self.assertEqual(len(archive_diagnostics), 6)
        self.assertFalse(any(name.upper().startswith(("F5_", "F5-")) for name in diagnostic_names))
        self.assertNotIn("5390", diagnostic_names | locations.keys())
        with self.assertRaises(HTTPError) as raised:
            read("/api/rooms/5390/history", start="2024-09-17T00:00:00Z", end="2024-09-18T00:00:00Z")
        self.assertEqual(raised.exception.code, 404)

    def test_completed_bucket_and_exclusive_history_end(self):
        start = "2024-09-17T17:15:00Z"
        end = "2024-09-17T17:30:00Z"
        before = snapshot_6329("2024-09-17T17:29:59Z")
        self.assertEqual([s["state"] for s in before], ["missing", "missing"])
        after = {s["sensor_id"]: s for s in snapshot_6329(end)}
        history = read(HISTORY, start=start, end=end)
        self.assertEqual(len(after), 2)
        self.assertEqual({s["sensor_id"] for s in history["sensors"]}, set(after))
        for sensor in history["sensors"]:
            snapshot = after[sensor["sensor_id"]]
            self.assertEqual(snapshot["state"], "fresh")
            self.assertEqual(len(sensor["readings"]), 1)
            bucket = sensor["readings"][0]
            self.assertTrue(bucket["timestamp"].startswith("2024-09-17T17:15:00"))
            for field in ("timestamp", "temperature", "humidity"):
                self.assertEqual(snapshot[field], bucket[field])

    def test_known_gap_preserves_both_sensors(self):
        history = read(HISTORY, start="2026-05-10T00:00:00Z", end="2026-05-11T00:00:00Z")
        self.assertEqual(len(history["sensors"]), 2)
        for sensor in history["sensors"]:
            self.assertEqual(sensor["state"], "missing")
            self.assertEqual(sensor["readings"], [])

    def test_range_validation(self):
        for start, end in [
            ("2026-01-01T00:00:00Z", "2026-02-02T00:00:00Z"),
            ("2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"),
            ("2026-01-01T00:00:00", "2026-01-02T00:00:00Z"),
        ]:
            with self.subTest(start=start, end=end), self.assertRaises(HTTPError) as raised:
                read(HISTORY, start=start, end=end)
            self.assertEqual(raised.exception.code, 422)


if __name__ == "__main__":
    unittest.main()
