"""Build a local historical issue index. Never run from the live collector."""
import argparse
import csv
import hashlib
import asyncio
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
import os
import json
import re
from pathlib import Path

from backend.data_loader import connect
from backend.floor_issue_policy import (Bounds, Estimate, Finding, HOUR, HourMean, PITTSBURGH, Poll,
    QUARTER, Reading, Rule, Season, TARGETS, deviation, mapped, quarter_findings)
from backend.live_priorities import models, sensors
from backend.prediction.replay import estimate
from server.azure_readings import query

MIGRATION = Path(__file__).resolve().parents[1]/'database/migrations/006_local_historical_replay.sql'
APPROVED_MAPPINGS = {'confirmed_room','supported_room_medium_confidence'}


def demo_bounds(first, end):
    seasons = []
    for year in range(first.year-1,end.year+1):
        seasons.extend((Season(date(year,5,1),date(year,10,1),65,79),
                        Season(date(year,10,1),date(year+1,5,1),63,77)))
    return Bounds(tuple(seasons))


async def stage(conn, inventory, end, azure):
    conn.execute('CREATE TEMP TABLE samples(sid int,t timestamptz,v float8) ON COMMIT DROP')
    names = {s['govee_device_id']:s['id'] for s in inventory}
    # A valid humidity-only observation can establish presence even though temperature rules cannot use it.
    presence=dict(conn.execute('''SELECT sensor_id,min(timestamp) FROM platform_db.sensor_data
        WHERE sensor_id=ANY(%s) AND timestamp<%s AND mod(extract(epoch FROM timestamp),900)=0
        AND (temperature BETWEEN -40 AND 185 OR humidity BETWEEN 0 AND 100) GROUP BY sensor_id''',
        (list(names.values()),end)))
    firsts = {}
    if azure:
        # Transfer compact batches. Archive timestamps are quarter starts.
        rows = await query("""SELECT s.govee_device_id AS name,min(d.timestamp) FILTER(WHERE d.temperature BETWEEN -40 AND 185) AS first,
          min(d.timestamp) AS present
          FROM platform_db.sensor s JOIN platform_db.sensor_data d ON d.sensor_id=s.id
          WHERE s.govee_device_id=ANY({}::text[]) AND d.timestamp<{} AND (d.temperature BETWEEN -40 AND 185 OR d.humidity BETWEEN 0 AND 100)
          AND mod(extract(epoch FROM d.timestamp),900)=0 GROUP BY 1""",list(names),end)
        firsts = {names[r['name']]:datetime.fromisoformat(r['first']) for r in rows if r['first']}
        for row in rows:
            sid=names[row['name']]
            stamp=datetime.fromisoformat(row['present'])
            presence[sid]=min(presence.get(sid,stamp),stamp)
        left = min(firsts.values(),default=end)
        while left < end:
            right = min(end,left+timedelta(days=28))
            rows = await query("""SELECT s.govee_device_id AS name,
              json_agg(json_build_array(extract(epoch FROM d.timestamp)::bigint,d.temperature)) AS samples
              FROM platform_db.sensor s JOIN platform_db.sensor_data d ON d.sensor_id=s.id
              WHERE s.govee_device_id=ANY({}::text[]) AND d.timestamp>={} AND d.timestamp<{}
              AND d.temperature BETWEEN -40 AND 185 AND mod(extract(epoch FROM d.timestamp),900)=0 GROUP BY 1""",
              list(names),left,right)
            with conn.cursor().copy('COPY samples FROM STDIN') as cp:
                for row in rows:
                    for stamp,v in row['samples']:
                        cp.write_row((names[row['name']],datetime.fromtimestamp(stamp,timezone.utc),v))
            left=right
    # Preserve older local-only history, including device identities absent from Azure.
    for sid in names.values():
        conn.execute("""INSERT INTO samples SELECT sensor_id,timestamp,temperature FROM platform_db.sensor_data
            WHERE sensor_id=%s AND timestamp<%s AND temperature BETWEEN -40 AND 185
            AND mod(extract(epoch FROM timestamp),900)=0""",(sid,firsts.get(sid,end)))
    conn.execute('CREATE UNIQUE INDEX ON samples(t,sid)')
    conn.execute('ANALYZE samples')
    return presence


class Episodes:
    """Fold evidence in source time, before applying any display filter."""
    def __init__(self):
        self.previous = {}
        self.active = {}
        self.events = []

    def apply(self,sid,rule,slot,step,finding):
        if finding is Finding.UNKNOWN:
            return None
        key = (sid,rule)
        previous = self.previous.get(key)
        self.previous[key] = slot
        if finding is Finding.CLEAR:
            event = self.active.pop(key,None)
            if event is not None:
                event[-1] = slot
            return None
        if key not in self.active:
            continuous = previous == slot-step
            if rule is Rule.OFFLINE and previous is not None:
                continuous = timedelta(0) < slot - previous <= step
            event = [sid,rule.value,slot,continuous,None]
            self.events.append(event)
            self.active[key] = event
        return self.active[key][2]


def confirmed_replacements(root, inventory):
    """The confirmation date is an upper bound on service, never an estimated removal instant."""
    snapshot = json.loads((root/'analyses/phase-2/data-correction-2026-11-18/evidence/room_confirmations.json').read_text())
    if hashlib.sha256(Path(snapshot['source']).read_bytes()).hexdigest() != snapshot['sha256']:
        raise ValueError('The reviewed room confirmations have changed')
    with (root/'metadata/phase2_sensor_registry_20261118.csv').open() as file:
        names = {r['registry_device_key']:r['sensor_name'] for r in csv.DictReader(file)}
    by_name = {s['govee_device_id']:s for s in inventory}
    review = snapshot['content']
    cutoff = datetime.combine(date.fromisoformat(review['confirmed_on'])+timedelta(days=1),
                              datetime.min.time(),PITTSBURGH)
    result = {}
    for series in review['room_series']:
        old,new = [by_name[names[key]] for key in series['sensors']]
        if old['room_number'] != series['room'] or new['room_number'] != series['room']:
            raise ValueError('Reviewed replacement conflicts with the local assignment')
        result[old['id']] = cutoff
    return result


def build_index(conn, inventory, end, bounds_file, presence, replacements):
    first_by_id = dict(conn.execute('SELECT sid,min(t) FROM samples GROUP BY sid'))
    if not first_by_id:
        raise ValueError('No valid historical temperatures')
    first = min(first_by_id.values())
    bounds = Bounds.from_file(bounds_file) if bounds_file else demo_bounds(first,end)
    artifacts = models(strict=False)
    by_name = {s['govee_device_id']:s for s in inventory}
    for room,(artifact,_) in list(artifacts.items()):
        target=by_name.get(artifact['target'],{})
        if (target.get('room_number')!=room or target.get('mapping_status') not in APPROVED_MAPPINGS
                or any(by_name.get(n,{}).get('room_number')==room for n in artifact['pilot']['peers'])):
            del artifacts[room]
    scopes = {}
    if conn.execute("SELECT to_regclass('platform_db.live_priority_expectation')").fetchone()[0]:
        scopes = {sid:(at,expected) for sid,at,expected in conn.execute("""SELECT sensor_id,established_at,expected FROM platform_db.live_priority_expectation
            WHERE scope='live' AND established_at<%s""",(end,))}
    services={r[0]:r[1:] for r in conn.execute('SELECT sensor_id,deployed_at,retired_at,source FROM floor_replay.service')}
    for s in inventory:
        if s['last_poll_at']:
            conn.execute('INSERT INTO floor_replay.poll VALUES (%s,%s,%s,NULL) ON CONFLICT DO NOTHING',
                         (s['id'],s['last_poll_at'],s['reported_online']))
    polls=defaultdict(dict)
    # Older collectors stored the measurement bucket in last_poll_at. Without a
    # dated completion record, those snapshots cannot establish a time of status.
    query_polls = """
        WITH source AS (
            SELECT *, coalesce(exact_time, mod(extract(epoch FROM polled_at),900)<>0) AS precise
            FROM floor_replay.poll WHERE polled_at<%s
        )
        SELECT p.sensor_id,p.online,CASE WHEN p.precise THEN p.polled_at ELSE b.completed_at END AS available_at,
               CASE WHEN NOT p.precise THEN p.polled_at END AS legacy_bucket
        FROM source p LEFT JOIN floor_replay.legacy_batch b ON b.bucket_start=p.polled_at
        ORDER BY available_at,p.polled_at
    """
    for sid, online, available, legacy_bucket in conn.execute(query_polls,(end,)):
        if available and available < end:
            polls[sid][available] = (online, legacy_bucket)
    eligible = {}
    for s in inventory:
        sid,room,name=s['id'],s['room_number'],s['govee_device_id']
        room=room if mapped(room) and s['mapping_status'] in APPROVED_MAPPINGS else None
        dates=[(t,source) for t,source in ((presence.get(sid),'First reliable stored reading'),
               (min(polls[sid],default=None),'Dated collector discovery'),(scopes[sid][0] if sid in scopes and scopes[sid][1] else None,'Dated live expectation')) if t]
        present,basis=min(dates,default=(None,None))
        retired=replacements.get(sid)
        if sid in services:
            present,retired,basis=services[sid]
        target=TARGETS.get(room)
        version=target[1] if room in artifacts and name==target[0] else None
        conn.execute('INSERT INTO floor_replay.inventory VALUES (%s,%s,%s,%s,%s,%s,%s)',
                     (sid,room,s['mapping_status'],present,basis,retired,version))
        if room and present:
            eligible[sid]=(room,name,present,retired)
    episodes=Episodes()
    def in_service(sid,t):
        if sid not in eligible:
            return False
        _,_,present,retired=eligible[sid]
        return present<=t and (retired is None or t<retired)
    # Keep only one hour of input values in memory. Use server-side cursors while writing derived rows.
    hourly=defaultdict(list)
    def finish_hour(cp,h):
        means={eligible[sid][1]:sum(vals)/4 for sid,vals in hourly.items() if len(vals)==4}
        for room,(artifact,_) in artifacts.items():
            name=artifact['target']
            if name not in means:
                continue
            sid=by_name[name]['id']
            v,_=estimate(h,{p:means[p] for p in artifact['pilot']['peers'] if p in means},artifact)
            at=h+HOUR
            m=HourMean(name,at,means[name],4,at)
            e=Estimate(room,artifact['version'],at,v,at)
            f=deviation(room,at,m,e)
            if f is not Finding.UNKNOWN:
                ep=episodes.apply(sid,Rule.DEVIATION,h,HOUR,f)
                cp.write_row((sid,Rule.DEVIATION.value,h,at,ep,means[name],v,None,None,True))
    # A named cursor cannot fetch during COPY on the same connection. Stage a bounded batch first.
    copy_evidence = '''COPY floor_replay.evidence
        (sensor_id,rule,slot,until_time,episode,measured,estimated,low_f,high_f,evaluated) FROM STDIN'''
    last_hour=None
    with conn.cursor(name='replay_samples') as cursor:
        cursor.execute('SELECT sid,t,v FROM samples ORDER BY t,sid')
        while batch:=cursor.fetchmany(12000):
            with conn.cursor().copy(copy_evidence) as cp:
                for sid,t,v in batch:
                    if not in_service(sid,t):
                        continue
                    h=t.replace(minute=0)
                    if last_hour!=h:
                        if last_hour is not None:
                            finish_hour(cp,last_hour)
                        hourly.clear()
                        last_hour=h
                    hourly[sid].append(v)
                    room=eligible[sid][0]
                    f=quarter_findings(room,t+QUARTER,expected=False,reading=Reading(t,t+QUARTER,v),
                                       bounds=bounds,mode='replay')[Rule.BOUNDS]
                    band=bounds.at(t,'replay')
                    ep=episodes.apply(sid,Rule.BOUNDS,t,QUARTER,f)
                    cp.write_row((sid,Rule.BOUNDS.value,t,t+QUARTER,ep,v,None,
                                  band.low_f if band else None,band.high_f if band else None,f is not Finding.UNKNOWN))
    if last_hour is not None:
        with conn.cursor().copy(copy_evidence) as cp:
            finish_hour(cp,last_hour)
    def status_row(sid, rule, slot, evidence_at, finding, legacy_bucket=None):
        if finding is Finding.UNKNOWN:
            return
        episode = episodes.apply(sid, rule, evidence_at, QUARTER, finding)
        conn.execute('INSERT INTO floor_replay.evidence VALUES (%s,%s,%s,%s,%s,NULL,NULL,NULL,NULL,true,%s)',
                     (sid, rule.value, slot, evidence_at, episode, legacy_bucket))

    for sid,(room,_,present,retired) in eligible.items():
        # Connectivity is a point observation. A quarter may contain multiple transitions.
        # Only the reporting check below aggregates polls and measurements by quarter.
        slot_polls = {}
        for at, (online, legacy_bucket) in polls[sid].items():
            if not in_service(sid, at) or (sid in services and legacy_bucket and legacy_bucket < present):
                continue
            poll = Poll(at, online)
            finding = quarter_findings(room, at, expected=False, poll=poll, mode='replay')[Rule.OFFLINE]
            status_row(sid, Rule.OFFLINE, at, at, finding, legacy_bucket)
            slot = at.replace(minute=at.minute//15*15, second=0, microsecond=0)
            slot_polls[slot] = poll
        times=set(slot_polls)
        expectation=scopes.get(sid)
        if expectation and expectation[1]:
            t=max(present,expectation[0])
            slot=t.replace(minute=t.minute//15*15,second=0,microsecond=0)
            if slot<t:
                slot+=QUARTER
            while slot+QUARTER<=min(end,retired or end):
                times.add(slot)
                slot+=QUARTER
        for t in sorted(times):
            report=slot_polls.get(t)
            if not in_service(sid,report.at if report else t) or t+QUARTER>end:
                continue
            if retired and t+QUARTER>retired:
                continue
            expected=expectation[1] if expectation and expectation[0]<=t else report is not None
            r=conn.execute('SELECT t,v FROM samples WHERE sid=%s AND t=%s',(sid,t)).fetchone()
            reading=Reading(r[0],t+QUARTER,r[1]) if r and in_service(sid,r[0]) else None
            findings=quarter_findings(room,t+QUARTER,expected=expected,reading=reading,poll=report,mode='replay')
            if findings[Rule.OFFLINE] is not Finding.OPEN or reading:
                # A missing quarter can first be established when it closes.
                status_row(sid, Rule.ABSENT, max(t, present), t+QUARTER, findings[Rule.ABSENT])
    with conn.cursor().copy('COPY floor_replay.episode FROM STDIN') as cp:
        for row in episodes.events:
            cp.write_row(row)
    conn.execute('INSERT INTO floor_replay.build (singleton,first_slot,through_time,bounds_source,format_version) VALUES (true,%s,%s,%s,3)',(first,end,
        'Demo only · May–September 65–79°F; October–April 63–77°F' if not bounds_file else
        ('Demo only · configured dates' if bounds.demo_only else bounds.facilities_reference)))


def import_poll_inventory(conn, path, inventory):
    # Optional previously captured real PostgreSQL sensor-inventory snapshot. Require identity agreement.
    by_id={s['id']:s['govee_device_id'] for s in inventory}
    for row in json.loads(Path(path).read_text())['local']:
        sid=row['id']
        if sid not in by_id:
            continue
        if by_id[sid]!=row['name']:
            raise ValueError(f'Historical poll identity mismatch at sensor {sid}')
        if row['last_poll_at']:
            value=row['reported_online']
            if value is not None and type(value) is not bool:
                raise ValueError('Expected an explicit boolean or unknown')
            exact = row.get('exact_time')
            if exact is not None and type(exact) is not bool:
                raise ValueError('Expected boolean poll precision or unknown')
            conn.execute('INSERT INTO floor_replay.poll VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING',
                         (sid,datetime.fromisoformat(row['last_poll_at']),value,exact))


def import_batch_log(conn, path):
    """Retain upper bounds on legacy poll receipt from this collector's Pittsburgh-time log."""
    pattern = re.compile(r'^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,\d{3}) INFO Govee bucket (\S+): \d+ discovered,')
    with path.open() as log:
        for line in log:
            match = pattern.match(line)
            if not match:
                continue
            bucket = datetime.fromisoformat(match[2])
            local = datetime.strptime(match[1], '%Y-%m-%d %H:%M:%S,%f')
            # The logged UTC bucket disambiguates the repeated Pittsburgh autumn hour.
            options = [local.replace(tzinfo=PITTSBURGH,fold=fold).astimezone(timezone.utc) for fold in (0,1)]
            completed = min((t for t in options if t >= bucket), default=None)
            if completed is not None:
                conn.execute("""INSERT INTO floor_replay.legacy_batch VALUES (%s,%s)
                    ON CONFLICT (bucket_start) DO UPDATE SET completed_at=greatest(
                        floor_replay.legacy_batch.completed_at,excluded.completed_at)""",(bucket,completed))


async def build(end,azure,bounds_file,poll_inventories=(),data_repo=None,collector_log=None,*,deployment=False):
    if end.utcoffset()!=timedelta(0) or end.minute or end.second or end.microsecond or end>datetime.now(timezone.utc):
        raise ValueError('Use a completed UTC hour as the exclusive archive cutoff')
    if not os.getenv('POSTGRES_HOST','').startswith('/') and not deployment:
        raise ValueError('Use a local PostgreSQL Unix socket, or explicitly select --deployment')
    with connect() as conn:
        conn.execute("SET LOCAL work_mem='4MB'")
        conn.execute("SET LOCAL maintenance_work_mem='16MB'")
        conn.execute("SELECT pg_advisory_xact_lock(hashtext('floor_replay_build'))")
        conn.execute(MIGRATION.read_text())
        inventory=[s for s in sensors(conn) if not str(s['room_number'] or '').startswith('5')
                   and s['govee_device_id']!='5390'
                   and not s['govee_device_id'].upper().startswith(('F5_','F5-'))]
        for snapshot in poll_inventories:
            import_poll_inventory(conn,snapshot,inventory)
        if collector_log:
            import_batch_log(conn, collector_log)
        replacements=confirmed_replacements(data_repo,inventory) if data_repo else {}
        presence=await stage(conn,inventory,end,azure)
        for table in ('inventory','evidence','episode','build'):
            conn.execute('DELETE FROM floor_replay.'+table)
        build_index(conn,inventory,end,bounds_file or os.getenv('SENNOTT_BOUNDS_FILE'),presence,replacements)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--through',required=True,type=datetime.fromisoformat)
    parser.add_argument('--azure',action='store_true')
    parser.add_argument('--bounds-file')
    parser.add_argument('--poll-inventory',action='append',default=[],help='Previously captured PostgreSQL inventory JSON with local sensor IDs and dated polls')
    parser.add_argument('--data-repo',type=Path,help='Research checkout with reviewed room-series confirmations')
    parser.add_argument('--deployment',action='store_true',help='Explicitly build derived replay tables in the configured deployment DB using its reviewed registry and service roster')
    parser.add_argument('--collector-log',type=Path,help='Matching local collector log in Pittsburgh time for legacy bucket-stamped poll snapshots')
    args=parser.parse_args()
    if not args.data_repo and not args.deployment:
        parser.error('--data-repo is required unless --deployment uses the prepared database registry')
    asyncio.run(build(args.through,args.azure,args.bounds_file,args.poll_inventory,args.data_repo,args.collector_log,deployment=args.deployment))
