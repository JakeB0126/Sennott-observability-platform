"""Fictional issue fixture on a separate PostgreSQL database, for browser checks."""
from datetime import datetime, timezone
from backend.test_live_priorities import LivePostgresTests
from backend.floor_issue_policy import QUARTER, HOUR

f=LivePostgresTests();f.setUp()
f.at=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)-HOUR
try:
    f.reading(1,f.at,80)
    f.reading(2,f.at,70)
    f.populate_hour(f.at,1.1)
    f.run_at(f.at)
    now=datetime.now(timezone.utc)
    bucket=now.replace(minute=now.minute//15*15,second=0,microsecond=0)
    f.poll(6,bucket,False)
    f.reading(1,bucket,80)
    f.populate_hour(now.replace(minute=0,second=0,microsecond=0),1.1)
    report=f.run_at(now)
    print([(i['room_id'],i['issue'],i['severity']) for i in report['issues']])
finally:
    f.doCleanups()
