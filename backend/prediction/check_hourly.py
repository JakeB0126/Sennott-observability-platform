"""Exercise the actual aggregate against synthetic rows in a read-only PostgreSQL query."""
from datetime import datetime, timezone, timedelta
from psycopg import sql
from backend.prediction.replay import HOURLY
from backend.data_loader import connect

start = datetime(2026, 2, 1, 5, tzinfo=timezone.utc)
# Fourth aligned sample qualifies a peer. A future bucket, an off-grid sample,
# a null cannot qualify the second peer.
fixture = """
 WITH sensors(id,govee_device_id) AS (VALUES (1,'complete'),(2,'incomplete')),
 data(sensor_id,timestamp,temperature) AS (
 SELECT id, timestamptz '2026-02-01 05:00Z'+m*interval '1 minute', t
 FROM (VALUES (1,0,68),(1,15,70),(1,30,72),(1,45,74),(1,60,100),
              (2,0,70),(2,15,70),(2,30,70),(2,45,NULL),(2,46,70),(2,60,70)) v(id,m,t))
 """
query = HOURLY.replace('platform_db.sensor_data','data').replace('platform_db.sensor','sensors')
with connect() as db:
    rows = db.execute(sql.SQL(fixture+query).format(sql.Literal(start),sql.Literal(start+timedelta(hours=1)),sql.Literal(['complete','incomplete']))).fetchall()
    assert rows == [(start,'complete',71)]
