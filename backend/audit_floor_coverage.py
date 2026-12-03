"""Read-only floor audit. Run as python backend/audit_floor_coverage.py DATA_REPO UTC_END."""
import argparse
import asyncio
from collections import Counter
import csv
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re

from psycopg.rows import dict_row

from backfill_archive import REGISTRY, read_inventory
from prediction.replay import HOURLY, HOUR, PITTSBURGH, connect, estimate, query
from floor_issue_policy import TARGETS, Estimate, Finding, HourMean, deviation


def inventory(root):
    entries, _ = read_inventory(root)
    with (root / REGISTRY).open() as file:
        registry = {r['sensor_name']: r for r in csv.DictReader(file)}
    evidence = root / 'analyses/phase-2/data-correction-2026-11-18/evidence'
    snapshots = {}
    for name in ('preferred_registry', 'room_confirmations'):
        snapshot = json.loads((evidence / (name+'.json')).read_text())
        snapshots[name] = snapshot
        if hashlib.sha256(Path(snapshot['source']).read_bytes()).hexdigest() != snapshot['sha256']:
            raise ValueError(f'Private deployment input differs from {name}')
    for device in snapshots['preferred_registry']['sensors']:
        key = f"{device['model']}-{device['device']}"
        claims = [r['registry_room_claim'] for r in registry.values() if r['registry_device_key']==key]
        if claims != [str(device['room'])]:
            raise ValueError(f'Deployment claim disagrees with corrected registry for {key}')
    for confirmation in snapshots['room_confirmations']['content']['sensors']:
        key = '-'+confirmation['device']
        rooms = [r['room_number'] for r in registry.values() if r['registry_device_key'].endswith(key)
                 and (not confirmation.get('model') or r['model']==confirmation['model'])]
        if rooms != [confirmation['room']]:
            raise ValueError('Confirmation does not match exactly one corrected assignment')
    return {e['sensor_name']:registry[e['sensor_name']] for e in entries
            if not (e['room_number'] or '').startswith('5')}


def local_inventory(start):
    with connect() as db, db.cursor(row_factory=dict_row) as cursor:
        cursor.execute('SET TRANSACTION READ ONLY')
        cursor.execute("""SELECT s.id,s.govee_device_id AS name,s.room_number,s.mapping_status,s.mapping_confidence,
            s.last_poll_at,s.reported_online,count(d.timestamp) AS archive
            FROM platform_db.sensor s LEFT JOIN platform_db.sensor_data d ON d.sensor_id=s.id
            AND d.timestamp<%s AND d.temperature BETWEEN -40 AND 185 AND mod(extract(epoch FROM d.timestamp),900)=0
            WHERE coalesce(s.room_number,'') NOT LIKE '5%%' AND s.govee_device_id !~* '^F5[_-]'
            GROUP BY s.id ORDER BY s.room_number NULLS LAST,s.id""",(start,))
        return cursor.fetchall()


async def audit(root, end):
    if end.utcoffset()!=timedelta(0) or end.minute or end.second or end.microsecond or end>datetime.now(timezone.utc):
        raise ValueError('Use a completed whole UTC hour')
    start = end-timedelta(days=1)
    reg = inventory(root)
    local = local_inventory(start)
    names = [r['name'] for r in local]
    if set(reg)-set(names):
        raise ValueError('Corrected records absent from the local inventory')
    for s in local:
        record = reg.get(s['name'])
        if record:
            room = record['room_number'] if record['room_number']!='N/A' else None
            if (room,record['mapping_status'],record['mapping_confidence']) != (
                    s['room_number'],s['mapping_status'],s['mapping_confidence']):
                raise ValueError(f"Mapping mismatch at local sensor {s['id']}")
        elif s['room_number']:
            raise ValueError('A new room assignment requires evidence')
    remote_only = await query("""SELECT govee_device_id AS name FROM platform_db.sensor
        WHERE NOT (govee_device_id=ANY({}::text[])) AND govee_device_id !~* '^F5[_-]'""",names)
    excluded = {r['sensor_name'] for r in csv.DictReader((root/REGISTRY).read_text().splitlines())
                if r['room_number'].startswith('5')}
    if {r['name'] for r in remote_only}-excluded:
        raise ValueError('Azure-only devices require review before publishing the table')
    stats = await query("""SELECT s.govee_device_id AS name,
        min(d.timestamp) FILTER(WHERE d.timestamp<{}) AS first, max(d.timestamp) FILTER(WHERE d.timestamp<{}) AS last,
        count(d.timestamp) FILTER(WHERE d.timestamp<{}) AS historical, count(d.timestamp) FILTER(WHERE d.timestamp>={}) AS recent
        FROM platform_db.sensor s LEFT JOIN platform_db.sensor_data d ON s.id=d.sensor_id AND d.timestamp<{}
        AND d.temperature BETWEEN -40 AND 185 AND mod(extract(epoch FROM d.timestamp),900)=0
        WHERE s.govee_device_id=ANY({}::text[]) GROUP BY s.govee_device_id""",start,start,start,start,end,names)
    stats = {r['name']:r for r in stats}
    hours = {}
    for r in await query(HOURLY,start,end,names):
        hours.setdefault(datetime.fromisoformat(r['hour']),{})[r['name']] = r['value']
    print('# Sixth-floor temperature coverage')
    print(f'\nWindow [{start.astimezone(PITTSBURGH):%Y-%m-%d %H:%M}, {end.astimezone(PITTSBURGH):%Y-%m-%d %H:%M}) Pittsburgh. '
          'Recent counts are valid aligned quarter-hours out of 96. Historical columns count valid buckets before the window, '
          'separately for Azure and local PostgreSQL. Azure date spans use Pittsburgh dates and can contain gaps. '
          'Stable IDs belong to the local mapping registry. Status is the latest explicit local poll as of the audit.')
    print('\n| Sensor ID | Device key | Room / assignment | Recent | Azure history (span) | Local history | Poll (Pittsburgh) | Verified target |')
    print('|---:|---|---|---:|---|---:|---|---|')
    recent_rooms = set()
    mapped_counts = Counter()
    for s in local:
        name = s['name']
        record = reg.get(name,{})
        key = record.get('registry_device_key')
        if not key or key=='N/A':
            match = re.match(r'^(H51[01]0)[_-]([0-9A-Z]{4})(?:[_-]|$)',name)
            key = ' / '.join(match.groups())+' (export)' if match else '—'
        a = stats.get(name,{})
        if a.get('first'):
            span = [datetime.fromisoformat(a[k]).astimezone(PITTSBURGH).date() for k in ('first','last')]
            history = f"{a['historical']:,} ({span[0]}–{span[1]})"
        else:
            history = '0' if a else 'No Azure identity'
        room = s['room_number']
        if room:
            label = f"{room} · {s['mapping_confidence']}"
            if a.get('recent'):
                recent_rooms.add(room)
                mapped_counts['histories'] += 1
                mapped_counts['quarters'] += a['recent']
        else:
            label = (s['mapping_status'] or 'outside registry').replace('_',' ')
        poll = s['reported_online']
        status = ('Online' if poll else 'Offline')+' '+s['last_poll_at'].astimezone(PITTSBURGH).strftime('%m-%d %H:%M') if poll is not None and s['last_poll_at'] else 'Unknown'
        target = 'Yes · '+room if room in TARGETS and name==TARGETS[room][0] else '—'
        print(f"| {s['id']} | {key} | {label} | {a.get('recent',0)} | {history} | {s['archive']:,} | {status} | {target} |")
    print(f"\nRecent mapped coverage: {mapped_counts['quarters']:,} valid quarters, {mapped_counts['histories']} sensor histories, {len(recent_rooms)} rooms.")
    for file in ('model.json','model-6107.json'):
        model = json.loads((Path(__file__).parent/'prediction'/file).read_text())
        room = model['room']
        issued = matched = over = 0
        for i in range(24):
            h = start+i*HOUR
            h_end = h+HOUR
            readings = hours.get(h,{})
            peers = {p:readings[p] for p in model['pilot']['peers'] if p in readings}
            if model['target'] in peers or room in model['pilot']['rooms']:
                raise ValueError('Target room appears among predictors')
            value, _ = estimate(h,peers,model)
            issued += value is not None
            # Retrospective bucket-close convention; historical arrival times are unavailable.
            truth = readings.get(model['target'])
            m = HourMean(model['target'],h_end,truth,4,h_end) if truth is not None else None
            e = Estimate(room,model['version'],h_end,value,h_end)
            verdict = deviation(room,h_end,m,e)
            matched += verdict is not Finding.UNKNOWN
            over += verdict is Finding.OPEN
        print(f"\n{room}: {issued}/24 reconstructed, {matched}/24 qualified comparisons, {over} hours strictly above 1°F absolute deviation.")


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('data_repo',type=Path)
    parser.add_argument('end',type=datetime.fromisoformat)
    args=parser.parse_args()
    asyncio.run(audit(args.data_repo,args.end))
