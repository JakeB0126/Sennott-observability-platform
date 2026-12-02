"""Bounded local prospective 6107 trial. All window arguments are input-hour starts in UTC."""
import argparse
import asyncio
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path

from backend.prediction.replay import HOUR, HOURLY, connect, query
from backend.prediction.trial import issue, pilot_peers

UTC = timezone.utc
SPAN = 72 * HOUR
DELAY = timedelta(minutes=2)
ON_TIME = timedelta(minutes=5)
CUTOFF = timedelta(minutes=10)
DIGEST = '9487358ea541c97f0f2ed706c47910e1626a22a6cd46ce345567cf01a1055c3c'
raw = Path(__file__).with_name('model-6107.json').read_bytes()
if hashlib.sha256(raw).hexdigest() != DIGEST:
    raise ValueError('6107 model digest mismatch')
MODEL = json.loads(raw)
pilot_peers(MODEL)


def slot_ends(start):
    return [start + i * HOUR for i in range(1, 73)]


def attempt_path(folder, end):
    return folder / f"{end:%Y%m%dT%H}Z.attempt"


def write_json(path, data):
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(data, default=str, indent=2) + '\n')
    temporary.replace(path)


def summarize(ends, attempts, rows, truth, now):
    due = [t for t in ends if now >= t + DELAY]
    expired = {t for t in due if now > t + CUTOFF}
    issued = {t: temp for t, (temp, _, _) in rows.items() if temp is not None}
    errors = {t: abs(v-truth[t]) for t,v in issued.items() if t in truth}
    worst = max(errors, key=errors.get) if errors else None
    mae = sum(errors.values()) / len(errors) if errors else None
    late = {t for t, began in attempts.items() if began > t + ON_TIME}
    late.update(t for t, (_, issued_at, _) in rows.items() if issued_at > t + ON_TIME)
    matched_on_time = len(errors.keys() - late)
    finished = now > ends[-1] + CUTOFF
    return dict(
        room=MODEL['room'], model_version=MODEL['version'], model_sha256=DIGEST,
        input_start_utc=ends[0]-HOUR, input_end_utc=ends[-1], scored_at_utc=now,
        planned_hours=len(ends), due_hours=len(due), attempted_hours=len(attempts),
        missed_hours=len(expired - attempts.keys()), late_attempts=len(late),
        attempts_without_record=len(attempts.keys() - rows.keys()),
        missing_peer_inputs=sum(reason=='no_qualified_peer_hour' for _,_,reason in rows.values()),
        estimates_issued=len(issued), missing_target_for_issued=len(issued)-len(errors),
        matched_hours=len(errors), on_time_matched_hours=matched_on_time, mae_f=mae,
        worst_absolute_error_f=errors.get(worst), worst_hour_end_utc=worst,
        meets_1f_on_matches=None if mae is None else mae <= 1,
        decision=('collecting' if not finished else 'insufficient prospective coverage'
                  if matched_on_time < 65 else 'accuracy target missed' if mae > 1
                  else 'supports Step 2 evaluation for 6107 in winter'),
    )


async def score(start, folder):
    now = datetime.now(UTC)
    ends = slot_ends(start)
    attempts = {}
    for end in ends:
        path = attempt_path(folder, end)
        if path.exists():
            attempts[end] = datetime.fromisoformat(path.read_text().strip())
    with connect() as db:
        data = db.execute("""SELECT hour_end, temperature, issued_at, unavailable_reason
            FROM platform_db.temperature_trial WHERE room_id=%s AND model_version=%s AND
            model_sha256=%s AND hour_end > %s AND hour_end <= %s""",
            (MODEL['room'], MODEL['version'], DIGEST, start, ends[-1])).fetchall()
    rows = {t:(temp, issued_at, reason) for t,temp,issued_at,reason in data if t in attempts}
    truth = {}
    if rows:
        for r in await query(HOURLY, start, max(rows), [MODEL['target']]):
            truth[datetime.fromisoformat(r['hour'])+HOUR] = r['value']
    return summarize(ends, attempts, rows, truth, now)


async def take_slot(end, folder):
    now = datetime.now(UTC)
    if not end+DELAY <= now <= end+CUTOFF:
        return
    try:
        with attempt_path(folder,end).open('x') as marker:
            marker.write(now.isoformat())
    except FileExistsError:
        return
    result = await issue(MODEL, DIGEST, expected_end=end)
    print(json.dumps(result,default=str), flush=True)


async def wait_until(when):
    while True:
        seconds = (when-datetime.now(UTC)).total_seconds()
        if seconds <= 0:
            return
        await asyncio.sleep(min(seconds, 60))


async def collect(start, folder):
    if (folder/'final.json').exists() or (folder/'scoring-pending.json').exists():
        return
    # Probe the exact worker environment, including its SSH agent, before the first slot.
    try:
        with connect() as db:
            db.execute('SELECT issued_at FROM platform_db.temperature_trial LIMIT 0')
        source, = await query('SELECT statement_timestamp() AS checked_at, current_database() AS database')
        print(json.dumps({'preflight':source}), flush=True)
    except Exception as exc:
        print(f'Preflight failed: {exc}', flush=True)
    for end in slot_ends(start):
        await wait_until(end+DELAY)
        try:
            await take_slot(end, folder)
        except Exception as exc:
            print(f'{end.isoformat()} attempt failed: {exc}', flush=True)
    await wait_until(start+SPAN+CUTOFF+timedelta(seconds=1))
    try:
        report = await score(start, folder)
    except Exception as exc:
        # Collection is over. Ground truth can be queried manually when access returns.
        write_json(folder/'scoring-pending.json', {'checked_at':datetime.now(UTC), 'error':str(exc)})
        return
    write_json(folder/'final.json', report)
    print(json.dumps(report, default=str), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('collect','score'))
    parser.add_argument('start', type=datetime.fromisoformat)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    if args.start.utcoffset()!=timedelta(0) or args.start.minute or args.start.second or args.start.microsecond:
        parser.error('start must be a whole UTC hour')
    if args.action=='collect':
        asyncio.run(collect(args.start, args.folder))
    else:
        print(json.dumps(asyncio.run(score(args.start, args.folder)),default=str,indent=2))
