"""Reconstruct completed hours from Azure PostgreSQL; write only to local PostgreSQL."""
import argparse
import asyncio
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import sys
from zoneinfo import ZoneInfo
from psycopg import sql

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.data_loader import connect
from backend.prediction.pipeline import predict
from server.azure_readings import query

_artifact = Path(__file__).with_name('model.json').read_bytes()
MODEL = json.loads(_artifact)
MODEL_SHA256 = hashlib.sha256(_artifact).hexdigest()
HOUR = timedelta(hours=1)
PITTSBURGH = ZoneInfo('America/New_York')
# Bucket labels are starts. Four distinct aligned rows in [h,h+1) qualify an hour.
HOURLY = """
 SELECT date_trunc('hour', d.timestamp) AS hour, s.govee_device_id AS name,
        avg(d.temperature) AS value
 FROM platform_db.sensor_data d JOIN platform_db.sensor s ON s.id=d.sensor_id
 WHERE d.timestamp >= {} AND d.timestamp < {} AND s.govee_device_id=ANY({}::text[])
   AND d.temperature BETWEEN -40 AND 185 AND mod(extract(epoch FROM d.timestamp),900)=0
 GROUP BY 1,2 HAVING count(DISTINCT d.timestamp)=4
"""


def estimate(start, inputs, artifact=MODEL):
    peers = {name:(value,None) for name,value in inputs.items()}
    return predict(artifact['pilot'], start.astimezone(PITTSBURGH), peers)


async def local_query(statement, *values):
    """Use the same JSON row contract with the configured database, without SSH."""
    statement = sql.SQL(statement).format(*(sql.Literal(value) for value in values))
    with connect() as conn:
        return [row[0] for row in conn.execute(
            sql.SQL('SELECT row_to_json(r) FROM ({}) r').format(statement))]


async def replay(start, end, artifact=MODEL, *, source_query=None):
    source_query = source_query or query
    if any(t.utcoffset()!=timedelta(0) or t.minute or t.second or t.microsecond for t in (start,end)):
        raise ValueError('Use whole UTC hours')
    if not start < end <= datetime.now(timezone.utc) or end-start > 31*24*HOUR:
        raise ValueError('Choose up to 31 days of completed hours')
    model = artifact['pilot']
    assert artifact['room'] not in model['rooms'] and artifact['target'] not in model['peers']
    hours = {}
    for row in await source_query(HOURLY,start,end,model['peers']):
        hours.setdefault(datetime.fromisoformat(row['hour']),{})[row['name']] = row['value']
    truth = {datetime.fromisoformat(r['hour']): r['value'] for r in await source_query(HOURLY,start,end,[artifact['target']])}
    rows, errors = [], []
    hour = start
    while hour < end:
        value, reason = estimate(hour,hours.get(hour,{}),artifact)
        rows.append((artifact['room'],hour+HOUR,artifact['version'],value,reason))
        if value is not None and hour in truth:
            errors.append(abs(value-truth[hour]))
        hour += HOUR
    with connect() as conn, conn.cursor() as cursor:
        cursor.executemany("""INSERT INTO platform_db.temperature_estimate
            (room_id,timestamp,model_version,temperature,unavailable_reason) VALUES (%s,%s,%s,%s,%s)
            ON CONFLICT (room_id,timestamp,model_version) DO UPDATE SET
            temperature=excluded.temperature,unavailable_reason=excluded.unavailable_reason""",rows)
    print(dict(hours=len(rows),issued=sum(r[3] is not None for r in rows),matched=len(errors),
               mae=sum(errors)/len(errors) if errors else None, worst=max(errors,default=None)))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--latest', action='store_true', help='Process the last completed UTC hour')
    parser.add_argument('start',nargs='?',type=datetime.fromisoformat)
    parser.add_argument('end',nargs='?',type=datetime.fromisoformat)
    args=parser.parse_args()
    if args.latest:
        if args.start or args.end:
            parser.error('--latest cannot be combined with a replay window')
        from backend.prediction.trial import issue
        print(json.dumps(asyncio.run(issue()), default=str))
        raise SystemExit(0)
    if not args.start or not args.end:
        parser.error('provide start and end UTC timestamps or --latest')
    asyncio.run(replay(args.start,args.end))
