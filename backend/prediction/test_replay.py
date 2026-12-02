import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from backend.prediction import replay as job


class PilotTests(unittest.IsolatedAsyncioTestCase):
    def test_reference(self):
        m = job.MODEL['research']
        v = m['reference']['vector']
        value = m['intercept'] + sum((x-a)/s*c for x,a,s,c in zip(v,m['mean'],m['scale'],m['coefficients']))
        ref = m['reference']
        actual, reason = job.predict(m, datetime.fromisoformat(ref['hour']),ref['peer_values'],ref['weather'])
        self.assertIsNone(reason)
        self.assertAlmostEqual(actual,ref['expected'],places=4)
        self.assertAlmostEqual(value,m['reference']['expected'],places=4)

    def test_gates_and_target_exclusion(self):
        hour = datetime(2026,2,1,tzinfo=timezone.utc)
        self.assertEqual(job.estimate(hour,{job.MODEL['target']:70}), (None,'no_qualified_peer_hour'))
        self.assertEqual(job.estimate(hour.replace(month=5),{}), (None,'outside_supported_seasons'))
        self.assertNotIn('6105',job.MODEL['pilot']['rooms'])

    async def test_only_previous_hour_and_no_truth_as_input(self):
        start = datetime(2026,2,1,tzinfo=timezone.utc)
        end = start + timedelta(hours=1)
        query = AsyncMock(side_effect=[[],[{'hour':start.isoformat(),'value':75}]])
        db = MagicMock()
        with patch.object(job,'query',query), patch.object(job,'connect',return_value=db):
            await job.replay(start,end)
        self.assertEqual(query.await_args_list[0].args[1:3], (start,end))
        cursor = db.__enter__.return_value.cursor.return_value.__enter__.return_value
        self.assertEqual(cursor.executemany.call_args.args[1], [('6105',end,job.MODEL['version'],None,'no_qualified_peer_hour')])
