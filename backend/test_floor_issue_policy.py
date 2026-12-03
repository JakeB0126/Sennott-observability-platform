from dataclasses import replace
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import unittest
from tempfile import TemporaryDirectory

from backend.floor_issue_policy import (
    Bounds, Estimate, Finding as F, HOUR, HourMean, Poll, QUARTER, Reading, Rule,
    Season, TARGETS, advance, deviation, priority_key, quarter_findings,
)

# Demo-only values and season dates deliberately differ across midnight.
CUT = datetime(2026, 12, 1, 5, tzinfo=timezone.utc)
DEMO = Bounds((Season(date(2026,9,1),date(2026,12,1),60,80),
               Season(date(2026,12,1),date(2027,3,1),62,76)))


def check(temp, bucket=CUT, at=CUT, **kw):
    opts = dict(expected=True, bounds=DEMO, mode="replay", reading=Reading(bucket,bucket,temp))
    return quarter_findings("6107",at,**(opts|kw))


class BoundsTests(unittest.TestCase):
    def test_first_breach_both_limits_edges_and_return(self):
        for value, result in [(61.99,F.OPEN),(62,F.CLEAR),(76,F.CLEAR),(76.01,F.OPEN)]:
            self.assertIs(check(value)[Rule.BOUNDS],result)

    def test_local_season_at_reading_not_evaluation(self):
        self.assertIs(check(78,bucket=CUT-QUARTER)[Rule.BOUNDS],F.CLEAR)
        self.assertIs(check(78)[Rule.BOUNDS],F.OPEN)
        # July midnight in Pittsburgh is 04:00 UTC.
        summer = Bounds((Season(date(2026,7,1),date(2026,7,5),65,75),))
        boundary = datetime(2026,7,1,4,tzinfo=timezone.utc)
        self.assertIsNone(summer.at(boundary-QUARTER,'replay'))
        self.assertIsNotNone(summer.at(boundary,'replay'))

    def test_unconfigured_or_demo_bounds_cannot_flag_live(self):
        self.assertIs(check(79,mode='live')[Rule.BOUNDS],F.UNKNOWN)
        self.assertIs(check(79,bounds=Bounds())[Rule.BOUNDS],F.UNKNOWN)
        # Synthetic approval reference for this test only.
        approved = Bounds(DEMO.seasons,False,'test approval of limits and dates')
        self.assertIs(check(79,bounds=approved,mode='live')[Rule.BOUNDS],F.OPEN)
        self.assertIsNone(approved.at(datetime(2027,3,1,5,tzinfo=timezone.utc),'live'))
        with self.assertRaises(ValueError):
            Bounds(DEMO.seasons,False)
        with self.assertRaises(ValueError):
            Bounds((DEMO.seasons[1],DEMO.seasons[0]))

    def test_operator_schedule_loads_effective_dates_without_enabling_live(self):
        with TemporaryDirectory() as directory:
            file = Path(directory)/'bounds.json'
            config = {"scope":"demo", "seasons":[{"start":"2026-12-01","end":"2027-03-01",
                                                   "low_f":62,"high_f":76}]}
            file.write_text(json.dumps(config))
            loaded = Bounds.from_file(file)
            self.assertIsNone(loaded.at(CUT,'live'))
            self.assertEqual(loaded.at(CUT,'replay'),DEMO.seasons[1])
            config["scope"]="facilities_approved"
            file.write_text(json.dumps(config))
            with self.assertRaises(ValueError):
                Bounds.from_file(file)

    def test_invalid_stale_future_and_missing(self):
        for reading in (None,Reading(CUT-HOUR,CUT-HOUR,100),Reading(CUT,CUT,None),
                        Reading(CUT,CUT,float('nan')),Reading(CUT,CUT,200)):
            out=check(None,reading=reading)
            self.assertEqual((out[Rule.ABSENT],out[Rule.BOUNDS],out[Rule.OFFLINE]),(F.OPEN,F.UNKNOWN,F.UNKNOWN))
        self.assertIs(check(None,reading=None,expected=False)[Rule.ABSENT],F.UNKNOWN)
        for room in (None,'5390','unmapped'):
            self.assertEqual(set(quarter_findings(room,CUT,expected=True,mode='live').values()),{F.UNKNOWN})

    def test_not_reporting_before_reading_becomes_available(self):
        out = check(100, reading=Reading(CUT, CUT + QUARTER, 100))
        self.assertEqual(out, {Rule.ABSENT: F.OPEN, Rule.BOUNDS: F.UNKNOWN, Rule.OFFLINE: F.UNKNOWN})

    def test_not_reporting_for_off_grid_reading_despite_online_poll(self):
        bucket = CUT - timedelta(minutes=1)
        out = check(100, bucket=bucket, poll=Poll(CUT, True))
        self.assertEqual(out, {Rule.ABSENT: F.OPEN, Rule.BOUNDS: F.UNKNOWN, Rule.OFFLINE: F.CLEAR})

    def test_confirmation_is_independent_of_age(self):
        out=check(None,poll=Poll(CUT,False))
        self.assertEqual((out[Rule.OFFLINE],out[Rule.ABSENT]),(F.OPEN,F.CLEAR))
        for poll in (Poll(CUT-HOUR,False),Poll(CUT+QUARTER,False),Poll(CUT,None)):
            out=check(None,poll=poll)
            self.assertEqual((out[Rule.OFFLINE],out[Rule.ABSENT]),(F.UNKNOWN,F.OPEN))
        self.assertIs(check(None,poll=Poll(CUT,True))[Rule.OFFLINE],F.CLEAR)


class HourTests(unittest.TestCase):
    def setUp(self):
        self.end = CUT+HOUR
        self.m = HourMean(TARGETS['6107'][0],self.end,70,4,self.end)
        self.e = Estimate('6107',TARGETS['6107'][1],self.end,69,self.end)

    def test_strict_threshold_in_both_directions(self):
        for temp,result in [(69,F.CLEAR),(71,F.CLEAR),(68.999,F.OPEN),(71.001,F.OPEN)]:
            self.assertIs(deviation('6107',self.end,self.m,replace(self.e,temperature=temp)),result)

    def test_only_matching_supported_qualified_completed_hour(self):
        for m,e in [(replace(self.m,valid_quarters=3),self.e),(self.m,None),
                    (replace(self.m,sensor='another sensor'),self.e),(self.m,replace(self.e,room='6105')),
                    (self.m,replace(self.e,end=self.end-HOUR)),(self.m,replace(self.e,version='other')),
                    (self.m,replace(self.e,available_at=self.end+QUARTER))]:
            self.assertIs(deviation('6107',self.end,m,e),F.UNKNOWN)
        self.assertIs(deviation('6107',self.end-QUARTER,self.m,self.e),F.UNKNOWN)
        self.assertIs(deviation('6113',self.end,self.m,self.e),F.UNKNOWN)
        july=self.end.replace(month=7)
        m,e=replace(self.m,end=july,available_at=july),replace(self.e,end=july,available_at=july)
        self.assertIs(deviation('6107',july,m,e),F.UNKNOWN)
        self.assertIs(deviation('6105',july,replace(m,sensor=TARGETS['6105'][0]),
                                replace(e,room='6105',version=TARGETS['6105'][1])),F.CLEAR)

    def test_verified_versions_and_target_exclusion(self):
        for filename in ('model.json','model-6107.json'):
            artifact=json.loads((Path(__file__).parent/'prediction'/filename).read_text())
            room=artifact['room']
            self.assertEqual(TARGETS[room][:2],(artifact['target'],artifact['version']))
            self.assertNotIn(room,artifact['pilot']['rooms'])
            self.assertNotIn(artifact['target'],artifact['pilot']['peers'])


class LifecycleTests(unittest.TestCase):
    def test_duplicate_ongoing_gap_and_recovery(self):
        rule=Rule.DEVIATION
        first=advance(rule,None,CUT,F.OPEN)
        self.assertEqual(advance(rule,first,CUT,F.OPEN),first)
        second=advance(rule,first,CUT+HOUR,F.OPEN)
        self.assertEqual(second.opened_at,CUT)
        self.assertEqual(advance(rule,second,CUT,F.CLEAR),second)
        self.assertIsNone(advance(rule,second,CUT+2*HOUR,F.CLEAR).opened_at)
        gap=advance(rule,second,CUT+2*HOUR,F.UNKNOWN)
        self.assertEqual(advance(rule,gap,CUT+3*HOUR,F.OPEN).opened_at,CUT+3*HOUR)
        self.assertEqual(advance(rule,second,CUT+3*HOUR,F.OPEN).opened_at,CUT+3*HOUR)

    def test_high_first_equal_review_rank(self):
        key=lambda rule:priority_key(rule,CUT,'6107','sensor')
        self.assertLess(key(Rule.BOUNDS),key(Rule.OFFLINE))
        self.assertEqual(key(Rule.OFFLINE)[0],key(Rule.DEVIATION)[0])
