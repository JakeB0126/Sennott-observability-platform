"""Historical replay must remain discoverable independently of live evaluation."""
import asyncio
import os
import unittest
from unittest.mock import AsyncMock, patch

import main


class ReplayVisibilityTests(unittest.TestCase):
    def test_enabled_replay_is_reported_when_live_tables_or_runs_are_absent(self):
        for replies in ([[{"relation": None}]], [[{"relation": "live_priority_run"}], []]):
            with self.subTest(replies=replies), patch.dict(os.environ, {"SENNOTT_REPLAY_DEMO": "1"}), \
                    patch.object(main, "read_rows", AsyncMock(side_effect=replies)):
                result = asyncio.run(main.live_priorities(None))
                self.assertFalse(result["live_monitoring"])
                self.assertTrue(result["replay_demo_enabled"])

    def test_disabled_replay_stays_hidden(self):
        with patch.dict(os.environ, {"SENNOTT_REPLAY_DEMO": "0"}), \
                patch.object(main, "read_rows", AsyncMock(return_value=[{"relation": None}])):
            self.assertFalse(asyncio.run(main.live_priorities(None))["replay_demo_enabled"])
