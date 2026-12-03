"""Read a bounded slice of the locally prepared replay. No live status reads."""
from backend.floor_issue_policy import HOUR, QUARTER, PITTSBURGH, TARGETS

from fastapi import HTTPException


async def fetch_replay(request,start,end):
    async with request.app.state.pool.connection() as db:
        async with db.transaction():
            await db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
            async def rows(sql,params=()):
                return await (await db.execute(sql,params)).fetchall()
            if not (await rows("SELECT to_regclass('floor_replay.build') AS name"))[0]['name']:
                raise HTTPException(503,'Build the local historical replay first')
            builds=await rows("SELECT first_slot,through_time,bounds_source FROM floor_replay.build b WHERE to_jsonb(b)->>'format_version'='3'")
            if not builds:
                raise HTTPException(503,'Rebuild the local historical replay with exact poll timestamps')
            build=builds[0]
            if end>build['through_time']:
                raise HTTPException(422,'The range ends after the archive cutoff')
            inventory=await rows("""SELECT sensor_id,room_id,mapping_status,present_from,presence_source,
                retired_at,model FROM floor_replay.inventory
                WHERE present_from<%s AND (retired_at IS NULL OR retired_at>%s)
                ORDER BY room_id NULLS LAST,sensor_id""",(end,start))
            counts=await rows("""SELECT sensor_id,rule,count(*) AS slots,count(*) FILTER(WHERE evaluated) AS checks
                FROM floor_replay.evidence WHERE slot>=%s AND until_time<=%s AND slot<%s GROUP BY 1,2""",(start,end,end))
            # Evidence rows are indexed by the canonical episode key. Evidence beyond end is never displayed.
            events=await rows("""WITH visible AS (
                SELECT e.*, CASE
                    WHEN rule='Sensor offline' AND recovered<%(end)s THEN recovered
                    WHEN rule='Not reporting' AND recovered<=%(end)s THEN recovered
                    WHEN rule='Temperature deviation' AND recovered+interval '1 hour'<=%(end)s THEN recovered
                    WHEN rule='Temperature outside bounds' AND recovered+interval '15 minutes'<=%(end)s THEN recovered
                    END AS recovery_slot
                FROM floor_replay.episode e WHERE first_slot<%(end)s)
                SELECT e.sensor_id,i.room_id,e.rule,e.first_slot,e.known_start,e.recovery_slot,
                       q.slot AS latest_slot,q.until_time AS evidence_end,q.until_time AS evidence_at,
                       q.legacy_poll_bucket,
                       coalesce(q.legacy_poll_bucket,date_bin(interval '15 minutes',q.slot,timestamptz '2000-01-01 00:00Z')) AS bucket_start,
                       q.measured,q.estimated,q.low_f,q.high_f,covered.slots AS supported_slots
                FROM visible e JOIN floor_replay.inventory i USING(sensor_id)
                JOIN LATERAL (SELECT * FROM floor_replay.evidence q WHERE
                    (q.sensor_id,q.rule,q.episode)=(e.sensor_id,e.rule,e.first_slot)
                    AND q.slot<%(end)s AND q.until_time<=%(end)s ORDER BY q.slot DESC LIMIT 1) q ON true
                CROSS JOIN LATERAL (SELECT count(*) AS slots FROM floor_replay.evidence c WHERE
                    (c.sensor_id,c.rule,c.episode)=(e.sensor_id,e.rule,e.first_slot)
                    AND c.slot>=%(start)s AND c.slot<%(end)s AND c.until_time<=%(end)s) covered
                WHERE (e.recovery_slot IS NULL OR e.recovery_slot>%(start)s)
                AND i.present_from<%(end)s AND (i.retired_at IS NULL OR i.retired_at>%(start)s)
                ORDER BY (e.rule='Temperature outside bounds') DESC,
                    q.until_time DESC,
                    i.room_id,e.sensor_id,e.rule""",
                {'start':start,'end':end})
    by_sensor={s['sensor_id']:s for s in inventory if s['room_id']}
    for s in by_sensor.values():
        s['checks']={}
        since=max(start,s['present_from'])
        until=min(end,s['retired_at'] or end)
        aligned=since.replace(minute=since.minute//15*15,second=0,microsecond=0)
        if aligned<since:
            aligned+=QUARTER
        s['quarters']=max(0,(until-aligned)//QUARTER)
        h=aligned.replace(minute=0)
        if h<aligned:
            h+=HOUR
        s['model_hours']=0
        if s['model']:
            while h+HOUR<=until:
                if h.astimezone(PITTSBURGH).month in TARGETS[s['room_id']][2]:
                    s['model_hours']+=1
                h+=HOUR
    for row in counts:
        s=by_sensor.get(row['sensor_id'])
        if s:
            s['checks'][row['rule']]={'slots':row['slots'],'evaluated':row['checks']}
    for e in events:
        sid=e['sensor_id']
        e['id']=f"{sid}/{e['rule']}/{e['first_slot'].isoformat()}"
        e['severity']='High' if e['rule']=='Temperature outside bounds' else 'Review'
        e['visible_start']=max(start,by_sensor[sid]['present_from'],e['first_slot'])
        e['visible_end']=min(e['recovery_slot'] or end,by_sensor[sid]['retired_at'] or end,end)
        e['evidence_in_window']=bool(e['supported_slots'])
        step=HOUR if e['rule']=='Temperature deviation' else QUARTER
        e['has_gap']=e['supported_slots']*step < e['visible_end']-e['visible_start']
    # A connectivity or expected-report claim needs supporting evidence inside this period.
    events=[e for e in events if e['evidence_in_window'] or e['rule'] in
            ('Temperature outside bounds','Temperature deviation')]
    return {'start':start,'end':end,**build,'sensors':list(by_sensor.values()),
            'unresolved':[s for s in inventory if not s['room_id']],'episodes':events}
