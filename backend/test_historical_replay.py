"""Integration checks against an explicitly disposable local sennott_step3_test database."""
import asyncio
from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import unittest
from unittest.mock import patch

from backend import historical_replay as job
from backend.floor_issue_policy import Finding, HOUR, QUARTER, Rule


T = datetime(2026,12,1,5,tzinfo=timezone.utc)


POLL_DAY = T + 24 * HOUR

def minute(n):
    return POLL_DAY + timedelta(minutes=n)

def instant(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


class EpisodeTests(unittest.TestCase):
    def test_unknown_cannot_recover_or_duplicate_episode(self):
        state=job.Episodes()
        state.apply(1,Rule.DEVIATION,T,HOUR,Finding.CLEAR)
        first=state.apply(1,Rule.DEVIATION,T+HOUR,HOUR,Finding.OPEN)
        self.assertIsNone(state.apply(1,Rule.DEVIATION,T+2*HOUR,HOUR,Finding.UNKNOWN))
        self.assertEqual(first,state.apply(1,Rule.DEVIATION,T+3*HOUR,HOUR,Finding.OPEN))
        self.assertEqual(state.events,[[1,Rule.DEVIATION.value,first,True,None]])
        state.apply(1,Rule.DEVIATION,T+4*HOUR,HOUR,Finding.CLEAR)
        self.assertEqual(state.events[0][-1],T+4*HOUR)


@unittest.skipUnless(os.environ.get('POSTGRES_DB','').startswith('sennott_step3_test')
                     and (os.environ.get('POSTGRES_HOST','').startswith('/')
                          or os.getenv('SENNOTT_REPLAY_DEPLOYMENT_TEST')=='1'),'requires disposable replay DB')
class ReplayDatabaseTests(unittest.TestCase):
    def setUp(self):
        from fastapi.testclient import TestClient
        from server import main
        with job.connect() as db:
            # Dedicated fixture only. Reset the schema using transactional table deletes.
            if not db.execute("SELECT to_regnamespace('platform_db')").fetchone()[0]:
                db.execute(Path('database/schema.sql').read_text())
            db.execute(job.MIGRATION.read_text())
            db.execute(Path('database/migrations/005_live_priorities.sql').read_text())
            db.execute("DELETE FROM platform_db.live_priority_expectation")
            db.execute("DELETE FROM platform_db.sensor_data")
            db.execute("DELETE FROM platform_db.sensor")
            db.execute("DELETE FROM platform_db.room")
            db.execute("DELETE FROM floor_replay.poll")
            db.execute("DELETE FROM floor_replay.legacy_batch")
            db.execute("DELETE FROM floor_replay.service")
            db.execute("INSERT INTO platform_db.room(room_number) VALUES ('6107'),('6205'),('5390')")
            for sid,name,room,status in [(1,job.TARGETS['6107'][0],'6107','confirmed_room'),
                    (2,'later','6205','confirmed_room'),(3,'never','6205','confirmed_room'),
                    (4,'5390','5390','confirmed_room'),(5,'ambiguous',None,'provisional_location_set'),
                    (6,'replacement','6205','confirmed_room'),(7,'new-sensor','6205','confirmed_room')]:
                db.execute("INSERT INTO platform_db.sensor(id,govee_device_id,room_number,mapping_status) VALUES (%s,%s,%s,%s)",
                           (sid,name,room,status))
            # Zero qualified target at hour 2. Positive in hour 1 continues into hour 3.
            for h,v in enumerate([71,71.01,None,71.5,71]):
                if v is not None:
                    for q in range(4):
                        db.execute('INSERT INTO platform_db.sensor_data(sensor_id,timestamp,temperature) VALUES (1,%s,%s)',
                                   (T+h*HOUR+q*QUARTER,v))
            for sid,t in [(2,T+3*HOUR),(3,T+7*HOUR),(4,T),(5,T)]:
                db.execute("INSERT INTO platform_db.sensor_data(sensor_id,timestamp,temperature) VALUES (%s,%s,82)",(sid,t))
            db.execute("INSERT INTO floor_replay.service VALUES (3,%s,NULL,'Dated test deployment')",(T+6*HOUR,))
            db.execute("UPDATE platform_db.sensor SET last_poll_at=%s,reported_online=false WHERE id=1",(T+8*HOUR,))
            db.execute("INSERT INTO floor_replay.poll VALUES (1,%s,false,true),(1,%s,true,true)",(T+5*HOUR,T+5*HOUR+QUARTER))
            db.execute("INSERT INTO platform_db.live_priority_expectation VALUES ('live',1,true,'Test discovery',%s)",(T+5*HOUR,))
            db.execute("INSERT INTO floor_replay.service VALUES (6,%s,NULL,'Documented deployment')", (minute(7),))
            db.execute("INSERT INTO floor_replay.poll VALUES (6,%s,true),(6,%s,false),(6,%s,false),(6,%s,true)",
                       (minute(8), minute(9), minute(11), minute(13)))
            db.execute("INSERT INTO floor_replay.service VALUES (7,%s,NULL,'Documented deployment')", (minute(7),))
            db.execute("INSERT INTO floor_replay.poll VALUES (7,%s,false)", (minute(9),))
            # Old snapshots recorded a bucket. Only the collection log can bound their availability.
            db.execute("INSERT INTO floor_replay.poll VALUES (2,%s,false,NULL),(3,%s,false,NULL)", (POLL_DAY,POLL_DAY + QUARTER))
            db.execute("INSERT INTO floor_replay.legacy_batch VALUES (%s,%s)", (POLL_DAY,minute(1)))
        with patch.object(job,'estimate',return_value=(70,None)):
            asyncio.run(job.build(T+25*HOUR,False,None,deployment=os.getenv('SENNOTT_REPLAY_DEPLOYMENT_TEST')=='1'))
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.object(main, 'API_KEY', 'step3-test'))
        stack.enter_context(patch.dict(os.environ, {'SENNOTT_REPLAY_DEMO':'1'}))
        self.client = stack.enter_context(TestClient(main.app))

    def read(self, start, end):
        response = self.client.get('/api/replays/floor',params={'start':start.isoformat(),'end':end.isoformat()},
                                   headers={'X-API-Key':'step3-test'})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_archive_through_authenticated_api(self):
        endpoint='/api/replays/floor'
        params={'start':T.isoformat(),'end':(T+HOUR).isoformat()}
        headers={'X-API-Key':'step3-test'}
        self.assertEqual(self.client.get(endpoint,params=params).status_code,401)
        with patch.dict(os.environ,{'SENNOTT_REPLAY_DEMO':'0'}):
            self.assertEqual(self.client.get(endpoint,params=params,headers=headers).status_code,404)
        future={'start':T.isoformat(),'end':(T+26*HOUR).isoformat()}
        self.assertEqual(self.client.get(endpoint,params=future,headers=headers).status_code,422)
        data=self.read(T,T+4*HOUR)
        self.assertEqual([s['sensor_id'] for s in data['sensors']],[1,2])
        self.assertEqual([s['sensor_id'] for s in data['unresolved']],[5])
        self.assertEqual(data['sensors'][1]['quarters'],4)
        rules=[e['rule'] for e in data['episodes']]
        self.assertEqual(rules,[Rule.BOUNDS.value,Rule.DEVIATION.value])
        d=data['episodes'][1]
        self.assertEqual(d['supported_slots'],2)
        self.assertTrue(d['has_gap'])
        self.assertIsNone(d['recovery_slot'])
        self.assertTrue(d['known_start'])
        self.assertEqual(datetime.fromisoformat(d['first_slot'].replace('Z','+00:00')),T+HOUR)
        gap=self.read(T+2*HOUR,T+3*HOUR)['episodes'][0]
        self.assertEqual(gap['id'],d['id'])
        self.assertFalse(gap['evidence_in_window'])
        clipped=self.read(T+3*HOUR,T+4*HOUR)['episodes'][1]
        self.assertEqual(clipped['id'],d['id'])
        self.assertNotEqual(clipped['visible_start'],clipped['first_slot'])
        self.assertFalse(data['episodes'][0]['known_start'])
        recovered=next(e for e in self.read(T,T+5*HOUR)['episodes'] if e['rule']==Rule.DEVIATION.value)
        self.assertIsNotNone(recovered['recovery_slot'])
        status=self.read(T+5*HOUR,T+6*HOUR)
        self.assertTrue({Rule.OFFLINE.value,Rule.ABSENT.value} <= {e['rule'] for e in status['episodes']})
        self.assertIn(3,[s['sensor_id'] for s in self.read(T+6*HOUR,T+7*HOUR)['sensors']])

    def test_exact_offline_poll_after_midquarter_deployment(self):
        day = POLL_DAY
        def offline(start, end):
            return [e for e in self.read(start, end)['episodes'] if e['sensor_id'] == 6 and e['rule'] == Rule.OFFLINE.value]
        self.assertNotIn(6, [s['sensor_id'] for s in self.read(day, minute(7))['sensors']])
        self.assertEqual(offline(minute(7), minute(9)), [])
        first, = offline(day, minute(10))
        for key in ('visible_start', 'first_slot', 'evidence_at'):
            self.assertEqual(instant(first[key]), minute(9))
        self.assertEqual(instant(first['bucket_start']), day)
        self.assertTrue(first['known_start'])
        self.assertIsNone(first['recovery_slot'])
        clipped, = offline(minute(10), minute(12))
        self.assertEqual(clipped['id'], first['id'])
        self.assertEqual(clipped['first_slot'], first['first_slot'])
        self.assertEqual(instant(clipped['visible_start']), minute(10))
        self.assertEqual(instant(clipped['evidence_at']), minute(11))
        closed, = offline(minute(7), minute(14))
        self.assertEqual(instant(closed['recovery_slot']), minute(13))
        self.assertEqual(offline(minute(13), minute(15)), [])

        # Sensor 7 has no prior status at all. Its only known evidence is the 05:09 poll.
        for end in (minute(9) - timedelta(microseconds=1), minute(9)):
            self.assertFalse(any(e['sensor_id'] == 7 for e in self.read(day, end)['episodes']))
        single, = [e for e in self.read(day, minute(10))['episodes'] if e['sensor_id'] == 7]
        self.assertEqual(instant(single['evidence_at']), minute(9))
        self.assertEqual(instant(single['visible_start']), minute(9))
        self.assertFalse(single['known_start'])

    def test_bucket_only_poll_requires_dated_batch_completion(self):
        day = POLL_DAY
        self.assertFalse(any(e['rule']==Rule.OFFLINE.value and e['sensor_id']==2
                             for e in self.read(POLL_DAY,minute(1))['episodes']))
        legacy, = [e for e in self.read(day, minute(2))['episodes'] if e['rule']==Rule.OFFLINE.value and e['sensor_id']==2]
        self.assertEqual(instant(legacy['legacy_poll_bucket']), day)
        self.assertEqual(instant(legacy['evidence_at']), minute(1))
        self.assertFalse(any(e['rule']==Rule.OFFLINE.value and e['sensor_id']==3
                             for e in self.read(day,day+HOUR)['episodes']))
