"""Real PostgreSQL lifecycle tests; require a disposable sennott_step2_test* DB.

POSTGRES_* selects only that isolated database. Never uses the archive/trial DB.
"""
import os
from pathlib import Path
import unittest
from datetime import datetime, date, timezone
from unittest.mock import patch

from backend.data_loader import connect
from backend.live_priorities import evaluate, models, qualified, transition
from backend.floor_issue_policy import Bounds, Season, HOUR, QUARTER, Rule, Finding
from backend.prediction.pipeline import predict
from backend.floor_issue_policy import PITTSBURGH


@unittest.skipUnless(os.getenv('POSTGRES_DB','').startswith('sennott_step2_test'), 'Requires explicitly isolated PostgreSQL test database')
class LivePostgresTests(unittest.TestCase):
    at = datetime(2026,12,2,18,tzinfo=timezone.utc)
    bounds = Bounds((Season(date(2026,12,1),date(2027,3,1),63,77),))

    def setUp(self):
        self.conn = connect()
        self.addCleanup(self.conn.close)
        self.conn.execute('TRUNCATE platform_db.live_priority_run, platform_db.live_priority_episode, platform_db.live_priority_check, platform_db.live_priority_expectation, platform_db.live_priority_prediction, platform_db.sensor_data, platform_db.sensor, platform_db.room RESTART IDENTITY CASCADE')
        for room in ('6105','6107','6329','5390'):
            self.conn.execute('INSERT INTO platform_db.room(room_number) VALUES (%s)',(room,))
        self.add_sensor(1,'board-door','6329')
        self.add_sensor(2,'board-window','6329')
        self.add_sensor(3,'floor-five','5390')
        self.add_sensor(4,'uncertain-pair',None)
        self.add_sensor(5,'H5100_486E-Rosta_Off','6107')
        self.add_sensor(6,'H5100_4520-Emma_Off','6105')
        self.conn.commit()

    def add_sensor(self,sid,name,room):
        self.conn.execute('INSERT INTO platform_db.sensor(id,govee_device_id,room_number,mapping_status,mapping_confidence) VALUES (%s,%s,%s,%s,%s)',(sid,name,room,'confirmed_room' if room else 'provisional_location_set','high' if room else 'uncertain'))

    def reading(self,sid,t,value):
        self.conn.execute('INSERT INTO platform_db.sensor_data(sensor_id,timestamp,temperature) VALUES (%s,%s,%s) ON CONFLICT(sensor_id,timestamp) DO UPDATE SET temperature=excluded.temperature',(sid,t,value))
        self.conn.commit()

    def poll(self,sid,t,online):
        self.conn.execute('UPDATE platform_db.sensor SET last_poll_at=%s,reported_online=%s WHERE id=%s',(t,online,sid));self.conn.commit()

    def run_at(self,t,**kwargs):
        return evaluate(self.conn,t,bounds=self.bounds,local_test=True,**kwargs)

    def test_fresh_azure_without_poll_bounds_and_mapping_scope(self):
        rows=[dict(name=name,timestamp=self.at,temperature=80) for name in ['board-door','floor-five','uncertain-pair']]
        result=self.run_at(self.at,source='Azure PostgreSQL (read-only)',observations=rows)
        self.assertEqual([(i['sensor_id'],i['issue'],i['severity']) for i in result['issues']],[(1,Rule.BOUNDS.value,'High')])
        self.assertEqual(len(result['checks']),4)
        self.assertEqual(len(result['unresolved_mappings']),1)
        self.assertEqual(len(result['excluded_floor5']),1)
        self.assertEqual(result['checks'][1]['reporting'],Finding.UNKNOWN.value)

    def test_missing_evidence_dedup_offline_supersession_and_recovery(self):
        self.reading(1,self.at,80)
        first=self.run_at(self.at); episode=first['issues'][0]['id']
        self.assertEqual(first,self.run_at(self.at))
        repeat=self.run_at(self.at+QUARTER)
        self.assertEqual(repeat['issues'][0]['id'],episode)
        stale=self.run_at(self.at+2*QUARTER)
        self.assertEqual({i['issue'] for i in stale['issues']},{Rule.BOUNDS.value,Rule.ABSENT.value})
        self.assertTrue(stale['issues'][0]['evidence_gap'])
        self.poll(1,self.at+3*QUARTER,False)
        offline=self.run_at(self.at+3*QUARTER)
        self.assertEqual({i['issue'] for i in offline['issues']},{Rule.BOUNDS.value,Rule.OFFLINE.value})
        absent=self.conn.execute("SELECT closed_at FROM platform_db.live_priority_episode WHERE rule='Not reporting'").fetchone()
        self.assertIsNone(absent[0])  # suppressed, not recovered
        self.assertEqual({i['issue'] for i in self.run_at(self.at+5*QUARTER)['issues']},{Rule.BOUNDS.value,Rule.ABSENT.value})
        self.poll(1,self.at+6*QUARTER,True);self.reading(1,self.at+6*QUARTER,70)
        self.assertEqual(self.run_at(self.at+6*QUARTER)['issues'],[])
        self.reading(1,self.at+7*QUARTER,80)
        self.assertNotEqual(self.run_at(self.at+7*QUARTER)['issues'][0]['id'],episode)

    def test_expired_offline_exposes_not_reporting_without_false_recovery(self):
        self.poll(1,self.at,False)
        first=self.run_at(self.at)
        offline_id=first['issues'][0]['id']
        self.assertEqual(first['issues'][0]['issue'],Rule.OFFLINE.value)
        expired=self.run_at(self.at+2*QUARTER)
        self.assertEqual([i['issue'] for i in expired['issues']],[Rule.ABSENT.value])
        absent_id=expired['issues'][0]['id']
        self.assertIsNone(self.conn.execute('SELECT closed_at FROM platform_db.live_priority_episode WHERE id=%s',(offline_id,)).fetchone()[0])
        self.poll(1,self.at+3*QUARTER,False)
        fresh=self.run_at(self.at+3*QUARTER)
        self.assertEqual([(i['issue'],i['id']) for i in fresh['issues']],[(Rule.OFFLINE.value,offline_id)])
        self.assertIsNone(self.conn.execute('SELECT closed_at FROM platform_db.live_priority_episode WHERE id=%s',(absent_id,)).fetchone()[0])
        expired_again=self.run_at(self.at+5*QUARTER)
        self.assertEqual([(i['issue'],i['id']) for i in expired_again['issues']],[(Rule.ABSENT.value,absent_id)])
        self.poll(1,self.at+6*QUARTER,True)
        online=self.run_at(self.at+6*QUARTER)
        self.assertEqual([i['issue'] for i in online['issues']],[Rule.ABSENT.value])
        self.assertIsNotNone(self.conn.execute('SELECT closed_at FROM platform_db.live_priority_episode WHERE id=%s',(offline_id,)).fetchone()[0])
        self.reading(1,self.at+7*QUARTER,70)
        self.assertEqual(self.run_at(self.at+7*QUARTER)['issues'],[])

    def test_invalid_attempt_does_not_displace_fresh_valid_temperature(self):
        for index,value in enumerate((None,200,float('nan'),float('inf'))):
            with self.subTest(invalid=value):
                start=self.at+index*HOUR
                self.reading(1,start,80)
                self.reading(1,start+QUARTER,value)
                report=self.run_at(start+QUARTER)
                self.assertEqual([i['issue'] for i in report['issues']],[Rule.BOUNDS.value])
                check=next(c for c in report['checks'] if c['sensor_id']==1)
                self.assertTrue(check['fresh_valid_temperature'])
                self.assertEqual(check['reporting'],Finding.CLEAR.value)
                self.assertEqual(check['last_reading'],start.isoformat())
                self.assertEqual(check['latest_attempt_at'],(start+QUARTER).isoformat())
                self.assertEqual(report['issues'][0]['temperature_f'],80)
                self.assertFalse(report['issues'][0]['evidence_gap'])
                expired=self.run_at(start+2*QUARTER)
                self.assertEqual({i['issue'] for i in expired['issues']},{Rule.BOUNDS.value,Rule.ABSENT.value})
                self.assertFalse(next(c for c in expired['checks'] if c['sensor_id']==1)['fresh_valid_temperature'])

    def test_demo_bounds_disabled_in_live_scope(self):
        self.reading(1,self.at,80)
        result=evaluate(self.conn,self.at,bounds=self.bounds)
        self.assertEqual(result['issues'],[])
        self.assertIn('Disabled',result['bounds_status'])

    def test_reviewed_retirement_excludes_device_without_deleting_its_history(self):
        self.reading(1,self.at,80)
        self.poll(1,self.at,False)
        self.conn.execute('CREATE SCHEMA IF NOT EXISTS floor_replay')
        self.conn.execute('''CREATE TABLE IF NOT EXISTS floor_replay.service
            (sensor_id integer PRIMARY KEY,deployed_at timestamptz NOT NULL,
             retired_at timestamptz,source text NOT NULL)''')
        self.conn.execute("INSERT INTO floor_replay.service VALUES (1,%s,%s,'Reviewed test retirement')",
                          (self.at-HOUR,self.at))
        self.conn.commit()
        def clean():
            self.conn.execute('DELETE FROM floor_replay.service WHERE sensor_id=1')
            self.conn.commit()
        self.addCleanup(clean)
        report=self.run_at(self.at)
        self.assertEqual([s['sensor_id'] for s in report['retired_sensors']],[1])
        self.assertFalse(any(i['sensor_id']==1 for i in report['issues']))
        self.assertEqual(self.conn.execute('SELECT count(*) FROM platform_db.sensor_data WHERE sensor_id=1').fetchone()[0],1)

    def test_invalid_fresh_does_not_recover_bounds(self):
        self.reading(1,self.at,80);self.run_at(self.at)
        self.reading(1,self.at+QUARTER,None)
        result=self.run_at(self.at+QUARTER)
        self.assertIn(Rule.BOUNDS.value,[i['issue'] for i in result['issues']])

    def populate_hour(self,end,delta,missing=False):
        artifact,_=models()['6107']
        peers={p:(70,None) for p in artifact['pilot']['peers']}
        predicted,_=predict(artifact['pilot'],(end-HOUR).astimezone(PITTSBURGH),peers)
        self.assertIsNotNone(predicted)
        for k,name in enumerate(artifact['pilot']['peers']):
            sid=100+k
            if not self.conn.execute('SELECT 1 FROM platform_db.sensor WHERE id=%s',(sid,)).fetchone():
                self.add_sensor(sid,name,None)
            for q in range(4):
                self.reading(sid,end-HOUR+q*QUARTER,70)
        for q in range(3 if missing else 4):
            self.reading(5,end-HOUR+q*QUARTER,predicted+delta)
        return predicted

    def test_exactly_one_vs_more_than_one_and_qualified_hour(self):
        self.populate_hour(self.at,1)
        first=self.run_at(self.at)
        self.assertNotIn(Rule.DEVIATION.value,[i['issue'] for i in first['issues']])
        self.populate_hour(self.at+HOUR,1.01)
        second=self.run_at(self.at+HOUR)
        deviations=[i for i in second['issues'] if i['issue']==Rule.DEVIATION.value]
        self.assertEqual(len(deviations),1);self.assertAlmostEqual(deviations[0]['residual_f'],1.01)
        self.populate_hour(self.at+2*HOUR,0,missing=True)
        missing=self.run_at(self.at+2*HOUR)
        same=[i for i in missing['issues'] if i['issue']==Rule.DEVIATION.value]
        self.assertEqual(same[0]['id'],deviations[0]['id']);self.assertTrue(same[0]['evidence_gap'])
        self.populate_hour(self.at+3*HOUR,-1)
        recovered=self.run_at(self.at+3*HOUR)
        self.assertNotIn(Rule.DEVIATION.value,[i['issue'] for i in recovered['issues']])

    def test_late_target_matches_frozen_prediction(self):
        self.populate_hour(self.at,2,missing=True)
        self.run_at(self.at)
        saved=self.conn.execute('SELECT temperature FROM platform_db.live_priority_prediction WHERE room_id=\'6107\'').fetchone()[0]
        self.reading(5,self.at-QUARTER,saved+2)
        result=self.run_at(self.at+QUARTER)
        self.assertIn(Rule.DEVIATION.value,[i['issue'] for i in result['issues']])

    def test_old_recovery_cannot_close_newer_episode(self):
        sensor={'id':1}
        with self.conn.transaction():
            transition(self.conn,'local-test',sensor,Rule.DEVIATION,Finding.OPEN,self.at,{})
            transition(self.conn,'local-test',sensor,Rule.DEVIATION,Finding.CLEAR,self.at-HOUR,{})
        self.assertIsNone(self.conn.execute('SELECT closed_at FROM platform_db.live_priority_episode').fetchone()[0])

    def test_missing_models_do_not_block_measured_bounds(self):
        self.reading(1,self.at,80)
        with patch('backend.live_priorities.models',return_value={}):
            result=self.run_at(self.at)
        self.assertEqual(result['issues'][0]['issue'],Rule.BOUNDS.value)
        self.assertIn('Verified model unavailable',result['checks'][-1]['deviation'])

    def test_uncertain_room_claim_is_not_a_confirmed_mapping(self):
        self.conn.execute("UPDATE platform_db.sensor SET room_number='6329' WHERE id=4")
        self.conn.commit()
        self.reading(4,self.at,80)
        result=self.run_at(self.at)
        self.assertEqual(result['issues'],[])
        self.assertIn(4,[s['sensor_id'] for s in result['unresolved_mappings']])

    def test_source_changes_cannot_recover_other_source_episode(self):
        self.reading(1,self.at,80)
        self.run_at(self.at)
        with self.assertRaisesRegex(ValueError,'mix measurement sources'):
            self.run_at(self.at+QUARTER,source='different source',observations=[])

    def test_future_reading_does_not_clear_or_trigger(self):
        self.reading(1,self.at+QUARTER,80)
        self.assertEqual(self.run_at(self.at)['issues'],[])

    def test_failed_collector_still_calls_evaluator(self):
        from backend import data_loader
        with patch.object(data_loader,'discover_sensors',side_effect=RuntimeError('test failure')), patch('backend.live_priorities.after_ingestion') as run:
            self.assertEqual(data_loader.event_loop('test',once=True,indoor_only=True),1)
        run.assert_called_once()


class QualificationTests(unittest.TestCase):
    def test_distinct_exact_quarters_only(self):
        end=datetime(2026,12,2,18,tzinfo=timezone.utc)
        self.assertIsNone(qualified([{'timestamp':end-HOUR,'temperature':70}]*4,end))
        self.assertIsNone(qualified([{'timestamp':end-HOUR+i*QUARTER,'temperature':None if i==0 else 70} for i in range(4)],end))


if __name__=='__main__':
    unittest.main()
