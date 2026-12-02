import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

from backend.data_loader import sensor_bucket_start
from backend.prediction import trial

END = datetime(2026, 12, 1, 10, tzinfo=timezone.utc)
PEER = next(name for name, enabled in zip(trial.MODEL['pilot']['peers'],
                                         trial.MODEL['pilot']['gates'][1]) if enabled)


class TimingTests(unittest.TestCase):
    def test_1014_observation_bucketed_at_1000_is_excluded_from_1000_issuance(self):
        prior = [[PEER,(END-timedelta(minutes=m)).isoformat(),70] for m in (60,45,30,15)]
        observed = END + timedelta(minutes=14)
        bucket = sensor_bucket_start(observed)
        self.assertEqual(bucket, END)
        snapshot, before = trial.freeze_inputs(END, prior)
        self.assertIsNotNone(before[0])
        after_snapshot, after = trial.freeze_inputs(END, prior+[[PEER,bucket.isoformat(),100]])
        self.assertEqual((snapshot,before), (after_snapshot,after))
        partial, result = trial.freeze_inputs(END, prior[:-1]+[[PEER,bucket.isoformat(),100]])
        self.assertIsNone(partial[PEER]['hourly_mean'])
        self.assertEqual(result, (None,'no_qualified_peer_hour'))

    def test_target_and_ineligible_values_are_excluded(self):
        data = [[trial.MODEL['target'],(END-timedelta(minutes=m)).isoformat(),80]
                for m in (60,45,30,15)]
        snapshot, prediction = trial.freeze_inputs(END, data)
        self.assertNotIn(trial.MODEL['target'], snapshot)
        self.assertNotIn('6105', trial.MODEL['pilot']['rooms'])
        self.assertEqual(prediction, (None,'no_qualified_peer_hour'))


class RetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_duplicate_does_not_read_backfilled_peers(self):
        db = MagicMock()
        db.__enter__.return_value.execute.return_value.fetchone.return_value = (END,)
        with patch.object(trial,'connect',return_value=db), patch.object(trial,'query',new_callable=AsyncMock) as azure:
            result = await trial.issue()
        self.assertEqual(result, {'status':'already recorded','issued_at':END})
        azure.assert_not_awaited()
