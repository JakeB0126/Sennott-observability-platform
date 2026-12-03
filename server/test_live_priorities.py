"""Persisted PostgreSQL issues through the authenticated FastAPI route."""
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from main import app
import main


@unittest.skipUnless(os.getenv('POSTGRES_DB','').startswith('sennott_step2_test'), 'Requires isolated PostgreSQL fixture')
class LiveApiTests(unittest.TestCase):
    def test_persisted_queue_auth_scope_and_staleness(self):
        from backend.test_live_priorities import LivePostgresTests
        fixture=LivePostgresTests()
        fixture.setUp()
        try:
            fixture.reading(1,fixture.at,80)
            report=fixture.run_at(fixture.at)
            with patch.object(main,'API_KEY','test-only'), patch.dict(os.environ,{'SENNOTT_PRIORITIES_TEST_VIEW':'1'}):
                with TestClient(app) as client:
                    self.assertEqual(client.get('/api/priorities/live').status_code,401)
                    response=client.get('/api/priorities/live',headers={'X-API-Key':'test-only'})
                    self.assertEqual(response.status_code,200)
                    data=response.json()
                    self.assertEqual(data['issues'],report['issues'])
                    self.assertTrue(data['test_settings'])
                    self.assertEqual(len(data['checks']),4)
                    self.assertEqual(len(data['unresolved_mappings']),1)
                    self.assertEqual(data['evaluator_stale'],datetime.now(timezone.utc)-fixture.at > main.timedelta(minutes=30))
                    self.assertEqual(client.get('/api/priorities/live',headers={'X-API-Key':'test-only'}).json()['issues'],data['issues'])
                    def read_after(t):
                        expected=fixture.run_at(t)
                        actual=client.get('/api/priorities/live',headers={'X-API-Key':'test-only'}).json()
                        self.assertEqual(actual['issues'],expected['issues'])
                        return actual['issues']
                    from backend.floor_issue_policy import QUARTER, HOUR
                    stale=read_after(fixture.at+2*QUARTER)
                    self.assertEqual({i['issue'] for i in stale},{'Temperature outside bounds','Not reporting'})
                    fixture.poll(1,fixture.at+3*QUARTER,False)
                    offline=read_after(fixture.at+3*QUARTER)
                    self.assertEqual({i['issue'] for i in offline},{'Temperature outside bounds','Sensor offline'})
                    self.assertEqual(offline[0]['id'],data['issues'][0]['id'])
                    fixture.poll(1,fixture.at+HOUR,True)
                    fixture.reading(1,fixture.at+HOUR,70)
                    fixture.populate_hour(fixture.at+HOUR,1)
                    self.assertEqual(read_after(fixture.at+HOUR),[])
                    fixture.populate_hour(fixture.at+2*HOUR,1.01)
                    over=read_after(fixture.at+2*HOUR)
                    self.assertEqual(len([i for i in over if i['issue']=='Temperature deviation']),1)
                    fixture.populate_hour(fixture.at+3*HOUR,0,missing=True)
                    gap=read_after(fixture.at+3*HOUR)
                    self.assertTrue(next(i for i in gap if i['issue']=='Temperature deviation')['evidence_gap'])
                    fixture.populate_hour(fixture.at+4*HOUR,0)
                    recovered=read_after(fixture.at+4*HOUR)
                    self.assertFalse(any(i['issue']=='Temperature deviation' for i in recovered))
            with patch.object(main,'API_KEY','test-only'),patch.dict(os.environ,{'SENNOTT_PRIORITIES_TEST_VIEW':'0'}):
                with TestClient(app) as client:
                    # No accidental crossover from explicitly labeled test episodes.
                    self.assertFalse(client.get('/api/priorities/live',headers={'X-API-Key':'test-only'}).json()['live_monitoring'])
        finally:
            fixture.doCleanups()


if __name__=='__main__':
    unittest.main()
