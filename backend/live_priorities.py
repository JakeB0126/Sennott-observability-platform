"""Opt-in floor-wide live evaluator. Never writes measurements, trials or replay.

Run after ingestion, or --azure as a local read-only Azure adapter. Persisted
first-seen evidence and episodes survive process/browser restarts.
"""
import argparse
import asyncio
from datetime import datetime, timezone
import hashlib
import json
import logging
import os
from pathlib import Path
import time

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

if __package__:
    from .data_loader import connect
    from .floor_issue_policy import (Bounds, Estimate, Finding, HOUR, HourMean,
        PITTSBURGH, Poll, QUARTER, Reading, Rule, TARGETS, deviation, mapped,
        quarter_findings, utc, valid_f)
    from .prediction.pipeline import predict
else:
    from data_loader import connect
    from floor_issue_policy import (Bounds, Estimate, Finding, HOUR, HourMean,
        PITTSBURGH, Poll, QUARTER, Reading, Rule, TARGETS, deviation, mapped,
        quarter_findings, utc, valid_f)
    from prediction.pipeline import predict

ROOT = Path(__file__).resolve().parents[1]
LOG = logging.getLogger(__name__)
VERIFIED_HASHES = {
    '6105':'d2268773210f37291c651669170d4251f1b759c5c6a25d817b413b8ef3137fb1',
    '6107':'9487358ea541c97f0f2ed706c47910e1626a22a6cd46ce345567cf01a1055c3c',
}


def models(strict=True):
    result = {}
    for name in ('model.json', 'model-6107.json'):
        try:
            content = (Path(__file__).parent / 'prediction' / name).read_bytes()
            artifact = json.loads(content)
            room = artifact['room']
            target, version, _ = TARGETS[room]
            if hashlib.sha256(content).hexdigest() != VERIFIED_HASHES[room]:
                raise ValueError('Model artifact changed; independent verification required')
            if (artifact['target'] != target or artifact['version'] != version
                    or room in artifact['pilot']['rooms'] or target in artifact['pilot']['peers']):
                raise ValueError('Unverified target or target leakage')
            result[room] = (artifact, hashlib.sha256(content).hexdigest())
        except (OSError, ValueError, KeyError, TypeError):
            if strict:
                raise
            LOG.warning('Verified model unavailable: %s; other rules continue',name)
    return result


def sensors(conn):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute('SELECT * FROM platform_db.sensor ORDER BY id')
        return cur.fetchall()


def read_local(conn, at, start):
    """One MVCC statement: latest reading plus all candidate live hours, including peers."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute('''SELECT s.govee_device_id AS name, d.timestamp, d.temperature
            FROM platform_db.sensor s JOIN LATERAL (
                SELECT timestamp,temperature FROM platform_db.sensor_data
                WHERE sensor_id=s.id AND timestamp >= %s AND timestamp <= %s
                UNION
                (SELECT timestamp,temperature FROM platform_db.sensor_data
                 WHERE sensor_id=s.id AND timestamp <= %s ORDER BY timestamp DESC LIMIT 1)
            ) d ON true ORDER BY name,timestamp''', (start,at,at))
        return cur.fetchall()


async def read_azure(at, start):
    from server.azure_readings import query
    rows = await query('''SELECT s.govee_device_id AS name,d.timestamp,d.temperature
        FROM platform_db.sensor s JOIN LATERAL (
            SELECT timestamp,temperature FROM platform_db.sensor_data
            WHERE sensor_id=s.id AND timestamp >= {} AND timestamp <= {}
            UNION
            (SELECT timestamp,temperature FROM platform_db.sensor_data
             WHERE sensor_id=s.id AND timestamp <= {} ORDER BY timestamp DESC LIMIT 1)
        ) d ON true ORDER BY name,timestamp''', start,at,at)
    for row in rows:
        row['timestamp'] = datetime.fromisoformat(row['timestamp'])
    return rows


def transition(conn, scope, sensor, rule, finding, at, evidence):
    """Unknown never closes or splits an episode. Only newer positive recovery does.

    A later-arriving old hour cannot recover an issue supported by newer evidence.
    Unknown checks do not move the evidence watermark, so late data can qualify.
    """
    if finding is Finding.UNKNOWN:
        return
    key = (scope, sensor['id'], rule.value)
    old = conn.execute('''SELECT evidence_at FROM platform_db.live_priority_check
        WHERE scope=%s AND sensor_id=%s AND rule=%s''', key).fetchone()
    if old and at <= old[0]:
        return
    conn.execute('''INSERT INTO platform_db.live_priority_check VALUES (%s,%s,%s,%s,%s)
        ON CONFLICT(scope,sensor_id,rule) DO UPDATE SET
        evidence_at=excluded.evidence_at,finding=excluded.finding''', (*key,at,finding.value))
    if finding is Finding.OPEN:
        conn.execute('''INSERT INTO platform_db.live_priority_episode
            (scope,sensor_id,rule,opened_at,evidence_at,evidence) VALUES (%s,%s,%s,%s,%s,%s)
            ON CONFLICT(scope,sensor_id,rule) WHERE closed_at IS NULL
            DO UPDATE SET evidence_at=excluded.evidence_at,evidence=excluded.evidence''',
            (*key,at,at,Jsonb(evidence)))
    else:
        conn.execute('''UPDATE platform_db.live_priority_episode SET closed_at=%s
            WHERE scope=%s AND sensor_id=%s AND rule=%s AND closed_at IS NULL
            AND evidence_at < %s''', (at,*key,at))


def qualified(rows, end):
    slots = {end-HOUR+i*QUARTER for i in range(4)}
    values = {r['timestamp']:r['temperature'] for r in rows if r['timestamp'] in slots}
    return sum(values.values())/4 if set(values)==slots and all(valid_f(v) for v in values.values()) else None


def evaluate(conn, at, *, bounds=Bounds(), local_test=False, source='local_postgresql', observations=None):
    """Read all registry identities. Transaction/lock makes duplicate runs harmless."""
    at = utc(at)
    scope = 'local-test' if local_test else 'live'
    if local_test and not conn.info.dbname.startswith('sennott_step2_test'):
        raise ValueError('Test settings require a separate sennott_step2_test* database')
    with conn.transaction():
        conn.execute("SELECT pg_advisory_xact_lock(hashtext('floor-live-priorities'))")
        prior = conn.execute('SELECT started_at,evaluated_at,report FROM platform_db.live_priority_run WHERE scope=%s', (scope,)).fetchone()
        if prior and prior[2]['source'] != source:
            raise ValueError('Do not mix measurement sources in one persisted scope')
        if prior and at <= prior[1]:
            return prior[2]
        started = prior[0] if prior else at.replace(minute=0,second=0,microsecond=0)
        start = max(started-HOUR,at.replace(minute=0,second=0,microsecond=0)-24*HOUR)
        inventory = sensors(conn)
        records = read_local(conn,at,start) if observations is None else observations
        by_name = {}
        for record in records:
            if record['timestamp'] <= at:
                by_name.setdefault(record['name'], []).append(record)
        for rows in by_name.values():
            rows.sort(key=lambda r:r['timestamp'])
        previous = at.replace(minute=at.minute//15*15,second=0,microsecond=0)-QUARTER
        artifacts = models(strict=False)
        checks, unresolved, excluded, retired = [], [], [], []
        retired_ids = set()
        if conn.execute("SELECT to_regclass('floor_replay.service')").fetchone()[0]:
            retired_ids = {row[0] for row in conn.execute(
                'SELECT sensor_id FROM floor_replay.service WHERE retired_at <= %s', (at,))}
        mode = 'replay' if local_test else 'live'  # pure demo limits only; no replay job/state
        for sensor in inventory:
            name, room, sid = sensor['govee_device_id'], sensor['room_number'], sensor['id']
            identity = dict(sensor_id=sid,sensor_name=name,room_id=room,
                            mapping_status=sensor['mapping_status'],mapping_confidence=sensor['mapping_confidence'])
            if sid in retired_ids:
                retired.append(identity)
                continue
            if (room and str(room).startswith('5')) or name.upper().startswith(('F5_','F5-')):
                excluded.append(identity)
                continue
            if not mapped(room) or sensor['mapping_status'] not in ('confirmed_room','supported_room_medium_confidence'):
                unresolved.append(identity)
                continue
            rows = by_name.get(name, [])
            last = rows[-1] if rows else None
            poll = Poll(sensor['last_poll_at'],sensor['reported_online']) if sensor['last_poll_at'] else None
            valid_rows = [r for r in rows if r['timestamp'].minute%15==0
                          and not r['timestamp'].second and not r['timestamp'].microsecond
                          and valid_f(r['temperature'])]
            fresh_rows = [r for r in valid_rows if previous <= r['timestamp'] <= at]
            selected = fresh_rows[-1] if fresh_rows else None
            last_valid = valid_rows[-1] if valid_rows else None
            recent_poll = poll is not None and previous <= poll.at <= at
            # A live observation/discovery establishes continued expectation, not an old archive.
            if fresh_rows or recent_poll:
                conn.execute('''INSERT INTO platform_db.live_priority_expectation VALUES (%s,%s,true,%s,%s)
                    ON CONFLICT DO NOTHING''', (scope,sid,'Observed in a live cycle' if fresh_rows else 'Discovered by recent collector poll',at))
            expectation = conn.execute('SELECT expected,reason FROM platform_db.live_priority_expectation WHERE scope=%s AND sensor_id=%s', (scope,sid)).fetchone()
            expected = bool(expectation and expectation[0])
            # A newer invalid attempt must not displace still-fresh measured evidence.
            reading = Reading(selected['timestamp'],at,selected['temperature']) if selected else None
            findings = quarter_findings(room,at,expected=expected,reading=reading,poll=poll,bounds=bounds,mode=mode)
            # A poll can suppress Not reporting but cannot count as its recovery.
            if findings[Rule.OFFLINE] is Finding.OPEN and not fresh_rows:
                findings[Rule.ABSENT] = Finding.UNKNOWN
            band = bounds.at(selected['timestamp'] if selected else at,mode)
            detail = {**identity,'last_reading':last_valid['timestamp'].isoformat() if last_valid else None,
                      'latest_attempt_at':last['timestamp'].isoformat() if last else None,
                      'temperature_f': selected['temperature'] if selected else None,
                      'source':source,'test_settings':local_test}
            for record in fresh_rows:
                f = quarter_findings(room,at,expected=expected,reading=Reading(record['timestamp'],at,record['temperature']),bounds=bounds,mode=mode)[Rule.BOUNDS]
                season = bounds.at(record['timestamp'],mode)
                evidence = {**detail,'temperature_f':record['temperature'],
                    'reason':f"Measured {record['temperature']:.2f}°F; range {season.low_f}–{season.high_f}°F (Pittsburgh dates {season.start} to {season.end}, exclusive)." if season else 'Seasonal bounds disabled or unavailable.'}
                transition(conn,scope,sensor,Rule.BOUNDS,f,record['timestamp'],evidence)
            for rule in (Rule.OFFLINE,Rule.ABSENT):
                reason = ('Collector explicitly reported offline.' if rule is Rule.OFFLINE else
                          'Expected quarter-hour temperature is missing, stale, or invalid; connectivity is not inferred.')
                when = poll.at if rule is Rule.OFFLINE and recent_poll else at
                transition(conn,scope,sensor,rule,findings[rule],when,{**detail,'reason':reason})
            check = {**identity,'last_reading':detail['last_reading'],
                'latest_attempt_at':detail['latest_attempt_at'],
                'offline_confirmed':findings[Rule.OFFLINE] is Finding.OPEN,
                'expected':expected,'expectation':expectation[1] if expectation else 'No live expectation established; archive alone is insufficient.',
                'fresh_valid_temperature': selected is not None,
                'bounds':'Enabled' if band else 'Disabled pending Facilities approval or no applicable season',
                'connectivity':'explicit collector status' if recent_poll and type(poll.online) is bool else 'No recent explicit collector status',
                'reporting':findings[Rule.ABSENT].value,
                'deviation':'Unsupported room/sensor model'}
            if room in TARGETS and name == TARGETS[room][0] and room not in artifacts:
                check['deviation'] = 'Verified model unavailable; artifact missing or changed'
            if room in artifacts and name == TARGETS[room][0]:
                artifact,digest = artifacts[room]
                if (at.replace(minute=0,second=0,microsecond=0)-HOUR).astimezone(PITTSBURGH).month not in TARGETS[room][2]:
                    check['deviation'] = 'Unsupported season'
                else:
                    end = max(started,start+HOUR)
                    while end <= at.replace(minute=0,second=0,microsecond=0):
                        target_value = qualified(rows,end)
                        peers = {p:(qualified(by_name.get(p,[]),end),None) for p in artifact['pilot']['peers']}
                        # Reject a same-room peer even if registry mappings later change.
                        same_room = {s['govee_device_id'] for s in inventory if s['room_number']==room}
                        if same_room.intersection(peers):
                            check['deviation'] = 'Model unsupported: current registry introduces target-room peer leakage'
                            break
                        value, reason = predict(artifact['pilot'],(end-HOUR).astimezone(PITTSBURGH),peers)
                        if value is not None:
                            conn.execute('''INSERT INTO platform_db.live_priority_prediction VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
                                ON CONFLICT DO NOTHING''', (scope,room,end,artifact['version'],digest,at,value,Jsonb(peers)))
                        frozen = conn.execute('''SELECT temperature,available_at FROM platform_db.live_priority_prediction
                            WHERE scope=%s AND room_id=%s AND hour_end=%s AND model_version=%s''', (scope,room,end,artifact['version'])).fetchone()
                        measurement = HourMean(name,end,target_value,4 if target_value is not None else 0,at)
                        estimate = Estimate(room,artifact['version'],end,*frozen) if frozen else None
                        finding = deviation(room,at,measurement,estimate)
                        check['deviation'] = ('Matched qualified hour' if finding is not Finding.UNKNOWN else
                            'Missing qualified measured hour' if target_value is None else 'Prediction unavailable: '+str(reason))
                        if finding is not Finding.UNKNOWN:
                            residual = target_value-frozen[0]
                            transition(conn,scope,sensor,Rule.DEVIATION,finding,end,{**detail,
                                'measured_f':target_value,'expected_f':frozen[0],'residual_f':residual,
                                'model_version':artifact['version'],'model_sha256':digest,
                                'reason':f"Completed hour ending {end.astimezone(PITTSBURGH):%b %d, %Y %I:%M %p %Z}: measured {target_value:.3f}°F, expected {frozen[0]:.3f}°F; measured − expected {residual:+.3f}°F. Opens only when |difference| > 1°F; four valid quarters."})
                        end += HOUR
            if band and not check['fresh_valid_temperature']:
                check['bounds'] = 'Enabled; no fresh valid measured temperature'
            checks.append(check)
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute('''SELECT id,sensor_id,rule,opened_at,evidence_at,evidence
                FROM platform_db.live_priority_episode WHERE scope=%s AND closed_at IS NULL''', (scope,))
            active = cur.fetchall()
        by_id = {s['sensor_id']:s for s in checks}
        # An unresolved episode is history, not fresh connectivity confirmation.
        offline = {s['sensor_id'] for s in checks if s['offline_confirmed']}
        issues = []
        for row in active:
            if row['sensor_id'] not in by_id:
                continue
            rule = Rule(row['rule'])
            current = by_id[row['sensor_id']]
            if ((rule is Rule.OFFLINE and row['sensor_id'] not in offline)
                    or (rule is Rule.ABSENT and row['sensor_id'] in offline)):
                continue
            issues.append({**row['evidence'], 'id':row['id'],'issue':rule.value,'severity':rule.severity,
                'type':'temperature' if rule in (Rule.BOUNDS,Rule.DEVIATION) else 'connectivity' if rule is Rule.OFFLINE else 'availability',
                'opened_at':row['opened_at'].isoformat(),'evidence_at':row['evidence_at'].isoformat(),
                'last_reading':current['last_reading'],
                'latest_attempt_at':current['latest_attempt_at'],
                'evidence_gap':current['deviation'] != 'Matched qualified hour' if rule is Rule.DEVIATION else
                    current['connectivity'] != 'explicit collector status' if rule is Rule.OFFLINE else
                    findings_gap(current,rule,previous)})
        issues.sort(key=lambda r:(r['severity']!='High',-datetime.fromisoformat(r['evidence_at']).timestamp(),r['room_id'],r['sensor_id'],r['issue']))
        report = dict(as_of=at.isoformat(),live_monitoring=True,test_settings=local_test,source=source,
                      issues=issues,checks=checks,unresolved_mappings=unresolved,excluded_floor5=excluded,retired_sensors=retired,
                      bounds_status='LOCAL TEST SETTINGS — not Facilities approved' if local_test else
                        'Facilities-approved configuration' if not bounds.demo_only else 'Disabled pending Facilities approval of ranges and season dates')
        conn.execute('''INSERT INTO platform_db.live_priority_run VALUES (%s,%s,%s,%s)
            ON CONFLICT(scope) DO UPDATE SET evaluated_at=excluded.evaluated_at,report=excluded.report''', (scope,started,at,Jsonb(report)))
        return report


def findings_gap(check,rule,previous):
    if rule is Rule.ABSENT:
        return check['reporting'] == Finding.UNKNOWN.value
    return (not check['last_reading'] or datetime.fromisoformat(check['last_reading']) < previous
            or not check['fresh_valid_temperature'] or check['bounds'] != 'Enabled')


def run_cycle(*, azure=False, bounds=None, local_test=False):
    bounds = bounds or (Bounds.from_file(os.environ['SENNOTT_BOUNDS_FILE']) if os.getenv('SENNOTT_BOUNDS_FILE') else Bounds())
    at = datetime.now(timezone.utc)
    observations = asyncio.run(read_azure(at,at.replace(minute=0,second=0,microsecond=0)-25*HOUR)) if azure else None
    at = datetime.now(timezone.utc)  # evidence is only available after the source read completes
    with connect() as conn:
        return evaluate(conn,at,bounds=bounds,local_test=local_test,
                        source='Azure PostgreSQL (read-only)' if azure else 'local_postgresql',observations=observations)


def after_ingestion():
    if os.getenv('SENNOTT_LIVE_PRIORITIES') == '1':
        run_cycle()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--once',action='store_true')
    parser.add_argument('--azure',action='store_true',help='Read Azure only; persist local derived priorities')
    parser.add_argument('--local-test',action='store_true',help='Demo bounds, separate test database only')
    args = parser.parse_args()
    if os.getenv('SENNOTT_LIVE_PRIORITIES') != '1':
        parser.error('Explicit SENNOTT_LIVE_PRIORITIES=1 opt-in required; production remains disabled')
    while True:
        try:
            report = run_cycle(azure=args.azure,local_test=args.local_test)
            print(json.dumps({k:report[k] for k in ('as_of','source','bounds_status')}),flush=True)
        except Exception:
            LOG.exception('Live evaluation failed; existing issues retained; heartbeat will become stale')
            if args.once:
                raise
        if args.once:
            break
        time.sleep(900-time.time()%900+30)


if __name__ == '__main__':
    main()
