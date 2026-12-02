from datetime import timedelta
import unittest

from backend.prediction.anomaly_replay import START, HOUR, RULE, episodes, residual_replay


class AnomalyTests(unittest.TestCase):
    def test_completed_hours_gaps_threshold_and_confirmation(self):
        times = [START+HOUR*i for i in range(9)]
        estimates = {t:70 for t in times}
        truth = {times[i]:v for i,v in enumerate([100,72,71,72,72,73,72,67,67])}
        del truth[times[6]]
        counts, events = residual_replay(estimates,truth,1)
        self.assertEqual(counts['exceeded'],6)
        self.assertEqual([e['duration_minutes'] for e in events],[180,120])
        first = events[0]
        self.assertEqual(first['start'],times[2].isoformat())
        self.assertEqual(first['detected_at'],times[4].isoformat())
        self.assertEqual(first['end'],times[5].isoformat())
        self.assertEqual(first['evidence']['residual_f'],3)
        self.assertEqual(events,residual_replay(estimates,truth,1)[1])

    def test_missing_estimate_and_missing_interval_break_streak(self):
        ends = [START+i*HOUR for i in (1,2,3,5)]
        counts, events = residual_replay({t:None if t==ends[1] else 70 for t in ends},
                                        {t:75 for t in ends},1)
        self.assertEqual(counts['matched'],3)
        self.assertEqual(events,[])
        step = timedelta(minutes=15)
        events = episodes([(START,{'measured_f':60}), (START+step*2,{'measured_f':58})],step,1,'demo_bounds')
        self.assertEqual([e['duration_minutes'] for e in events],[15,15])

    def test_calibration_predates_replay(self):
        self.assertEqual(sum(f['matched'] for f in RULE['folds']),RULE['development_matches'])
        self.assertTrue(all(f['last_hour_local'] < '2026-02-01' for f in RULE['folds']))
