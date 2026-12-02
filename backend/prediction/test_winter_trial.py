from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from backend.prediction import winter_trial as trial
from backend.prediction import trial as issuer
from backend.prediction.pipeline import predict
from backend.prediction.trial import freeze_inputs

START = datetime(2026,12,2,22,tzinfo=timezone.utc)


class WinterTests(unittest.IsolatedAsyncioTestCase):
    def test_frozen_research_reference_and_independent_head(self):
        model = trial.MODEL['research']
        ref = model['reference']
        temp, reason = predict(model, datetime.fromisoformat(ref['hour']), ref['peer_values'], ref['weather'])
        self.assertIsNone(reason)
        self.assertAlmostEqual(temp, ref['expected'], places=5)
        self.assertEqual(trial.MODEL['target'], 'H5100_486E-Rosta_Off')
        self.assertNotIn('6107', trial.MODEL['pilot']['rooms'])
        readings = [[trial.MODEL['target'],(START + timedelta(minutes=m)).isoformat(),100]
                    for m in (0,15,30,45)]
        inputs, estimate = freeze_inputs(START+trial.HOUR, readings, trial.MODEL)
        self.assertNotIn(trial.MODEL['target'], inputs)
        self.assertEqual(estimate,(None,'no_qualified_peer_hour'))

    async def test_issuance_freezes_peer_buckets_and_queries_no_target(self):
        end = START + trial.HOUR
        peer = trial.MODEL['pilot']['peers'][0]
        readings = [[peer,(START+timedelta(minutes=m)).isoformat(),70] for m in (0,15,30,45)]
        readings.append([peer,end.isoformat(),100])
        source = end+trial.DELAY
        azure = AsyncMock(return_value=[{'snapshot_at':source.isoformat(),'readings':readings}])
        db = MagicMock()
        cursor = db.__enter__.return_value.execute
        cursor.return_value.fetchone.side_effect = [None,(source,)]
        with patch.object(issuer,'query',azure), patch.object(issuer,'connect',return_value=db), \
                patch.object(issuer,'datetime',wraps=datetime) as clock:
            clock.now.return_value=source
            result = await issuer.issue(trial.MODEL,trial.DIGEST,expected_end=end)
        self.assertEqual(result['issued_at'],source)
        _,left,right,peers = azure.await_args.args
        self.assertEqual((left,right),(START,end))
        self.assertNotIn(trial.MODEL['target'],peers)
        _,args = cursor.call_args.args
        self.assertEqual(args[:5],('6107',end,trial.MODEL['version'],trial.DIGEST,source))
        entry = args[5].obj[peer]
        self.assertEqual(len(entry['buckets']),4)
        self.assertEqual(entry['hourly_mean'],70)
        self.assertIsNotNone(args[6])
        self.assertIsNone(args[7])

    def test_missing_late_unavailable_and_error_are_separate(self):
        ends = trial.slot_ends(START)
        a,b,c,d,e = ends[:5]
        attempts = {t:t+trial.DELAY for t in (a,b,c,d)}
        rows = {a:(70,a+trial.ON_TIME,None), b:(69,b+trial.CUTOFF,None),
                c:(None,c+trial.DELAY,'no_qualified_peer_hour')}
        report = trial.summarize(ends, attempts, rows, {a:71.5}, e+trial.CUTOFF+trial.DELAY)
        self.assertEqual([report[k] for k in ('attempted_hours','missed_hours','late_attempts',
                         'attempts_without_record','missing_peer_inputs','estimates_issued',
                         'missing_target_for_issued','matched_hours')],[4,1,1,1,1,2,1,1])
        self.assertEqual(report['mae_f'],1.5)
        self.assertEqual(report['worst_hour_end_utc'],a)
        self.assertFalse(report['meets_1f_on_matches'])
        self.assertEqual(report['decision'],'collecting')

    def test_final_decision_requires_on_time_coverage_and_inclusive_mae_target(self):
        ends = trial.slot_ends(START)
        finished = ends[-1]+trial.CUTOFF+trial.DELAY
        attempts = {t:t+trial.DELAY for t in ends}
        rows = {t:(70,attempts[t],None) for t in ends}
        truth = {t:71 for t in ends[:64]}
        def report():
            return trial.summarize(ends,attempts,rows,truth,finished)
        self.assertEqual(report()['decision'],'insufficient prospective coverage')
        truth[ends[64]] = 71
        self.assertTrue(report()['decision'].startswith('supports Step 2'))
        truth[ends[64]] = 72
        self.assertEqual(report()['decision'],'accuracy target missed')

    async def test_wake_misses_expired_slots_and_duplicate_cannot_refetch(self):
        end = trial.slot_ends(START)[0]
        with TemporaryDirectory() as folder, patch.object(trial,'datetime') as clock, \
                patch.object(trial,'issue',new_callable=AsyncMock,return_value={}) as issue:
            clock.now.return_value = end+trial.HOUR
            await trial.take_slot(end,Path(folder))
            issue.assert_not_awaited()
            clock.now.return_value = end+trial.DELAY
            await trial.take_slot(end,Path(folder))
            await trial.take_slot(end,Path(folder))
            issue.assert_awaited_once_with(trial.MODEL,trial.DIGEST,expected_end=end)
