"""Issue once for the last completed hour, or score frozen issuances against later truth."""
import argparse
import asyncio
from datetime import datetime, timedelta, timezone
import json

from psycopg.types.json import Jsonb

from backend.prediction.replay import MODEL, MODEL_SHA256, HOURLY, HOUR, PITTSBURGH, connect, estimate, query

# One Azure statement gives every peer the same visibility snapshot.
SNAPSHOT = """
    SELECT statement_timestamp() AS snapshot_at,
           coalesce(json_agg(json_build_array(s.govee_device_id, d.timestamp, d.temperature)
                    ORDER BY s.id, d.timestamp), '[]'::json) AS readings
    FROM platform_db.sensor_data d JOIN platform_db.sensor s ON s.id=d.sensor_id
    WHERE d.timestamp >= {} AND d.timestamp < {} AND s.govee_device_id=ANY({}::text[])
"""
INSERT = """
    INSERT INTO platform_db.temperature_trial
        (room_id,hour_end,model_version,model_sha256,source_snapshot_at,inputs,temperature,unavailable_reason)
    VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
    ON CONFLICT (room_id,hour_end,model_version) DO NOTHING RETURNING issued_at
"""


def pilot_peers(artifact=MODEL):
    model = artifact['pilot']
    if artifact['room'] in model['rooms'] or artifact['target'] in model['peers']:
        raise ValueError('Target room present in pilot inputs')
    return model['peers']


def freeze_inputs(end, readings, artifact=MODEL):
    model = artifact['pilot']
    start = end-HOUR
    month = start.astimezone(PITTSBURGH).month
    season = int(month in (12,1,2))
    slots = [start+i*HOUR/4 for i in range(4)]
    inputs = {name: {'eligible': bool(gate) and month in (6,7,8,12,1,2), 'buckets': {}}
              for name, gate in zip(pilot_peers(artifact), model['gates'][season], strict=True)}
    for name, timestamp, value in readings:
        bucket = datetime.fromisoformat(timestamp)
        if name in inputs and bucket in slots:
            inputs[name]['buckets'][bucket.astimezone(timezone.utc).isoformat()] = value
    means = {}
    for name, entry in inputs.items():
        values = list(entry['buckets'].values())
        qualified = len(values)==4 and all(isinstance(v, (int, float)) and -40 <= v <= 185 for v in values)
        entry['hourly_mean'] = sum(values)/4 if qualified else None
        if entry['eligible'] and qualified:
            means[name] = entry['hourly_mean']
    return inputs, estimate(start, means, artifact)


async def issue(artifact=MODEL, digest=MODEL_SHA256, expected_end=None):
    end = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    if expected_end is not None and expected_end != end:
        raise ValueError('Only the current completed hour can be issued')
    key = (artifact['room'], end, artifact['version'])
    with connect() as conn:
        previous = conn.execute("""SELECT issued_at FROM platform_db.temperature_trial
            WHERE room_id=%s AND hour_end=%s AND model_version=%s""", key).fetchone()
    if previous:
        return {'status':'already recorded', 'issued_at':previous[0]}
    record, = await query(SNAPSHOT, end-HOUR, end, pilot_peers(artifact))
    observed = datetime.fromisoformat(record['snapshot_at'])
    if not end <= observed < end+HOUR:
        raise RuntimeError('Source snapshot outside the current issuance hour; retry')
    inputs, (value, reason) = freeze_inputs(end, record['readings'], artifact)
    with connect() as conn:
        inserted = conn.execute(INSERT, (*key,digest,observed,Jsonb(inputs),value,reason)).fetchone()
    return {'hour_end':end, 'status':'recorded' if inserted else 'already recorded',
            'issued_at':inserted[0] if inserted else None}


async def evaluate(start, end):
    if any(t.utcoffset() != timedelta(0) or t.minute or t.second or t.microsecond for t in (start,end)):
        raise ValueError('Expected whole UTC hours')
    if not start < end <= datetime.now(timezone.utc) or end-start > 31*24*HOUR:
        raise ValueError('Choose 1 hour to 31 days of completed hours')
    with connect() as conn:
        rows = conn.execute("""SELECT hour_end,temperature FROM platform_db.temperature_trial
            WHERE room_id=%s AND model_version=%s AND hour_end > %s AND hour_end <= %s""",
            (MODEL['room'],MODEL['version'],start,end)).fetchall()
    truth = {datetime.fromisoformat(r['hour'])+HOUR:r['value'] for r in
             await query(HOURLY,start,end,[MODEL['target']])}
    issued = [(t,v) for t,v in rows if v is not None]
    errors = [abs(v-truth[t]) for t,v in issued if t in truth]
    return {'expected_hours':(end-start)//HOUR,'unrecorded_hours':(end-start)//HOUR-len(rows),
            'unavailable_estimates':len(rows)-len(issued),'estimates':len(issued),
            'missing_target_for_estimate':len(issued)-len(errors),'matched':len(errors),
            'mae_f':sum(errors)/len(errors) if errors else None}


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action',required=True)
    sub.add_parser('issue')
    report = sub.add_parser('evaluate')
    for field in ['start','end']:
        report.add_argument(field,type=datetime.fromisoformat)
    args = parser.parse_args()
    operation = issue() if args.action=='issue' else evaluate(args.start,args.end)
    print(json.dumps(asyncio.run(operation),default=str))
