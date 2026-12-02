"""Queue rules that depend on freshness and explicit live evidence."""
import unittest
from datetime import datetime, timezone

from main import BUCKET, review_queue


class ReviewQueueTests(unittest.TestCase):
    now = datetime(2026, 11, 28, 20, tzinfo=timezone.utc)

    def sensor(self, **changes):
        return dict({"sensor_id": 1, "sensor_name": "Test", "last_poll_at": self.now,
                     "reported_online": True, "timestamp": self.now, "state": "fresh",
                     "temperature": 99, "humidity": 50}, **changes)

    def queue(self, *sensors):
        return review_queue([{"room_id": "6000", "sensors": sensors}], self.now, self.now)

    def test_archive_and_failed_checks_cannot_establish_monitoring(self):
        for change in [{"last_poll_at": None}, {"last_poll_at": self.now - 2 * BUCKET},
                       {"reported_online": None}]:
            self.assertEqual(self.queue(self.sensor(**change)), {"live_monitoring": False, "issues": []})

    def test_stale_with_unknown_status_is_not_reporting(self):
        result = self.queue(self.sensor(), self.sensor(sensor_id=2, state="stale", reported_online=None),
                            self.sensor(sensor_id=3, state="stale", reported_online=False))
        self.assertEqual([(issue["issue"], issue["type"]) for issue in result["issues"]],
                         [("Sensor reported offline", "connectivity"), ("Not reporting", "availability")])

    def test_recent_poll_with_missing_reading_and_unknown_connectivity(self):
        rows = self.queue(self.sensor(reported_online=None, timestamp=None, state="missing"))["issues"]
        self.assertEqual([(i["issue"],i["type"]) for i in rows], [("Not reporting","availability")])

    def test_order_and_keys_survive_refresh_and_extreme_fresh_temperature(self):
        sensors = [self.sensor(sensor_id=3,reported_online=None),
                   self.sensor(sensor_id=2,reported_online=False), self.sensor(temperature=105)]
        first = self.queue(*sensors)["issues"]
        second = self.queue(*reversed(sensors))["issues"]
        self.assertEqual(first, second)
        self.assertEqual([i["id"] for i in first], ["2/Sensor reported offline","3/Sensor status unavailable"])
        self.assertEqual([i["severity"] for i in first], ["Review","Informational"])

    def test_only_explicit_offline_and_evidence_issues(self):
        result = self.queue(self.sensor(), self.sensor(sensor_id=2, reported_online=False),
                            self.sensor(sensor_id=3, state="stale"), self.sensor(sensor_id=4, reported_online=None),
                            self.sensor(sensor_id=5, state="missing", timestamp=None))
        self.assertTrue(result["live_monitoring"])
        self.assertEqual([i["issue"] for i in result["issues"]], [
            "Sensor reported offline", "Not reporting", "Not reporting", "Sensor status unavailable"])
        self.assertIsNone(result["issues"][2]["last_reading"])


if __name__ == "__main__":
    unittest.main()
