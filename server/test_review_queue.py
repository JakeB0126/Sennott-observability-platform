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

    def test_only_explicit_offline_and_evidence_issues(self):
        result = self.queue(self.sensor(), self.sensor(sensor_id=2, reported_online=False),
                            self.sensor(sensor_id=3, state="stale"), self.sensor(sensor_id=4, reported_online=None),
                            self.sensor(sensor_id=5, state="missing", timestamp=None))
        self.assertTrue(result["live_monitoring"])
        self.assertEqual([i["issue"] for i in result["issues"]], [
            "Sensor reported offline", "Stale reading", "Sensor status unavailable", "No reading available"])
        self.assertIsNone(result["issues"][-1]["last_reading"])


if __name__ == "__main__":
    unittest.main()
