"""Build the bounded February 6107 demo from stored estimates and PostgreSQL measurements."""
import asyncio
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path

from psycopg.types.json import Jsonb
from backend.prediction.winter_trial import MODEL, DIGEST, HOURLY, HOUR, connect, query
from backend.prediction.replay import local_query

RULE = json.loads(Path(__file__).with_name('anomaly-6107.json').read_text())
START = datetime(2026, 2, 1, 5, tzinfo=timezone.utc)
END = datetime(2026, 3, 1, 5, tzinfo=timezone.utc)
QUARTER = HOUR/4
DEMO_LOW, DEMO_HIGH = 63, 77


def episodes(samples, step, minimum, issue_type):
    """Each sample is (exclusive end, evidence or None). A missing interval breaks the run."""
    events = []
    count = 0
    previous = None
    for end, evidence in samples:
        if previous != end-step or evidence is None:
            count = 0
        previous = end
        if evidence is None:
            continue
        count += 1
        if count < minimum:
            continue
        if count == minimum:
            start = end-count*step
            events.append(dict(id=f'6107/{issue_type}/{start.isoformat()}',room_id='6107',
                               type=issue_type,start=start.isoformat(),detected_at=end.isoformat(),
                               severity='Review' if issue_type=='residual' else 'Informational'))
        events[-1].update(end=end.isoformat(),duration_minutes=count*step//timedelta(minutes=1),
                          evidence=evidence)
    return events


def residual_replay(estimates, truth, threshold):
    samples, errors = [], []
    issued = qualified = 0
    end = START+HOUR
    while end <= END:
        value, measured = estimates.get(end), truth.get(end)
        issued += value is not None
        qualified += measured is not None
        evidence = None
        if value is not None and measured is not None:
            error = measured-value
            errors.append(abs(error))
            if abs(error)>threshold:
                evidence = dict(measured_f=measured,estimated_f=value,residual_f=error)
        samples.append((end,evidence))
        end += HOUR
    counts = dict(hours=len(samples),estimates=issued,
                  qualified_target_hours=qualified,matched=len(errors),
                  missing_target=len(samples)-qualified, missing_estimate=len(samples)-issued,
                  exceeded=sum(e is not None for _,e in samples),
                  mae_f=sum(errors)/len(errors) if errors else None)
    return counts, episodes(samples,HOUR,2,'residual')


async def run(*, source_query=None):
    source_query = source_query or query
    if RULE['model_sha256'] != DIGEST or RULE['model_version'] != MODEL['version']:
        raise ValueError('Threshold and replay model differ')
    with connect() as db:
        estimates = dict(db.execute("""SELECT timestamp,temperature FROM platform_db.temperature_estimate
            WHERE room_id=%s AND model_version=%s AND timestamp>%s AND timestamp<=%s ORDER BY timestamp""",
            (MODEL['room'],MODEL['version'],START,END)).fetchall())
    if len(estimates)!=(END-START)//HOUR:
        raise ValueError('Complete the 6107 February platform replay first, including unavailable hours')
    truth = {datetime.fromisoformat(r['hour'])+HOUR:r['value']
             for r in await source_query(HOURLY,START,END,[MODEL['target']])}
    counts, events = residual_replay(estimates,truth,RULE['threshold_f'])
    buckets = await source_query("""SELECT d.timestamp,d.temperature FROM platform_db.sensor_data d
        JOIN platform_db.sensor s ON s.id=d.sensor_id WHERE s.govee_device_id={}
        AND d.timestamp >= {} AND d.timestamp < {} AND mod(extract(epoch FROM d.timestamp),900)=0
        AND d.temperature BETWEEN -40 AND 185 ORDER BY d.timestamp""",MODEL['target'],START,END)
    quarters = [(datetime.fromisoformat(r['timestamp'])+QUARTER,
                 {'measured_f':r['temperature']} if not DEMO_LOW<=r['temperature']<=DEMO_HIGH else None)
                for r in buckets]
    bounds = episodes(quarters,QUARTER,1,'demo_bounds')
    report = dict(mode='historical_replay',room_id='6107',start=START.isoformat(),end=END.isoformat(),
                  rule=RULE,coverage=counts,demo_bounds_f=[DEMO_LOW,DEMO_HIGH],
                  events=sorted(events+bounds,key=lambda e:(e['type']!='residual',-datetime.fromisoformat(e['end']).timestamp())))
    with connect() as db:
        db.execute("""INSERT INTO platform_db.issue_replay (replay_id,report) VALUES (%s,%s)
            ON CONFLICT (replay_id) DO UPDATE SET report=excluded.report""",
            ('6107-winter',Jsonb(report)))
    print(json.dumps(dict(coverage=counts,anomaly_events=len(events),bounds_events=len(bounds),
                          first_anomaly=next(iter(events),None)),indent=2))


if __name__=='__main__':
    asyncio.run(run())
