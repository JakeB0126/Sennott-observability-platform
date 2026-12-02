import { useEffect, useRef, useState } from 'react';
import geometry from './geometry.json';
import { useLiveRefresh, useRead } from '../readings/useRead.js';
import { RequestState } from '../readings/ReadingsPages.jsx';
import { instants, localDate, stamp, wallTime } from '../readings/pittsburghTime.js';
import { FloorPlan, displayedSensor, readingState } from './FloorPlan.jsx';
import { RoomCharts } from './RoomCharts.jsx';
import styles from './floorMap.module.css';

const planIds = geometry.rooms.map(shape => shape.id);
const dateRange = instant => ({start: localDate(instant), end: localDate(instant)});

function RoomPanel({id, room, sensor, choose, close, ready, historical, range, setRange, openHistory}) {
  const dialog = useRef(null);
  const internalPreview = window.location.hostname === '127.0.0.1';
  const roster = useRead(internalPreview ? '/internal/room-label/' + id : null);
  let description = 'Sixth-floor room';
  if (internalPreview) {
    if (roster.error) description = 'Room directory unavailable';
    else if (!roster.data) description = 'Loading room details…';
    else description = roster.data.label;
  }
  useEffect(() => {
    const panel = dialog.current;
    const mobile = window.matchMedia('(max-width: 760px)');
    function show() {
      panel.close();
      if (mobile.matches) panel.showModal(); else panel.show();
      panel.querySelector('button').focus({preventScroll:true});
    }
    show();
    mobile.addEventListener('change', show);
    return () => {mobile.removeEventListener('change', show); panel.close();};
  }, [id]);
  const reported = !historical && sensor?.reported_online != null;
  return <dialog ref={dialog} className={styles.panel} aria-labelledby="room-heading"
    onCancel={e => {e.preventDefault(); close();}} onKeyDown={e => {if (e.key === 'Escape') {e.preventDefault(); close();}}}>
    <div className={styles.panelHead}><div><h2 id="room-heading">Room {id}</h2>{description && <p className={styles.muted}>{description}</p>}</div><button onClick={close} aria-label="Close room details">×</button></div>
    {!ready ? <p role="status">Room readings unavailable for this selection.</p> :
      !room?.sensors.length ? <p>No sensor assigned</p> : <>
        {room.sensors.length > 1 ? <label className={styles.field}>Sensor history<select value={sensor.sensor_id} onChange={e => choose(Number(e.target.value))}>
          {room.sensors.map(s => <option value={s.sensor_id} key={s.sensor_id}>Sensor #{s.sensor_id}</option>)}</select></label> :
          <p className={styles.muted}>Sensor #{sensor.sensor_id}</p>}
        <div className={styles.metrics}><div>Temperature<strong>{sensor.temperature ?? '—'} <small>°F</small></strong></div>
          <div>Humidity<strong>{sensor.humidity ?? '—'} <small>% RH</small></strong></div></div>
        <dl className={styles.facts}><dt>Reading time</dt><dd>{stamp(sensor.timestamp)}</dd>
          <dt>Freshness</dt><dd>{sensor.state === 'stale' ? 'Last reading is stale' : sensor.state}</dd>
          <dt>Sensor status</dt><dd>{reported ? (sensor.reported_online ? 'Online' : 'Offline') + ' at '+stamp(sensor.last_poll_at) : 'Unknown'}</dd>
          {sensor.mapping_confidence && <><dt>Mapping confidence</dt><dd>{sensor.mapping_confidence}</dd></>}
        </dl>
        {historical ? <RoomCharts key={id + '/' + sensor.sensor_id} roomId={id} sensor={sensor} range={range} setRange={setRange}/> :
          <button className={styles.action} onClick={openHistory}>View room history</button>}
      </>}
  </dialog>;
}

export function FloorExplorer() {
  const [openedAt] = useState(() => Date.now());
  const [historical, setHistorical] = useState(false);
  const [at, setAt] = useState(''), [fold, setFold] = useState(0);
  const [revision, refresh] = useLiveRefresh(!historical);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null), [choices, setChoices] = useState({});
  const [range, setRange] = useState(() => dateRange(openedAt));
  const trigger = useRef(null);
  const instant = instants(at)[fold];
  const url = historical ? (instant ? '/api/floor/snapshot?' + new URLSearchParams({at:instant}) : null) : '/api/floor/latest';
  const result = useRead(url, revision);
  const data = result.data;
  const rooms = new Map((data?.rooms ?? []).filter(r => /^6\d{3}$/.test(r.room_id)).map(r => [r.room_id,r]));
  const ids = [...new Set([...planIds, ...rooms.keys()])].sort();
  const sensor = displayedSensor(rooms.get(selected), choices[selected]);
  const latestTimes = [...rooms.values()].flatMap(r => r.sensors).map(s => s.timestamp).filter(Boolean).map(Date.parse);
  const newest = latestTimes.length ? Math.max(...latestTimes) : null;
  function openRoom(id, button) {
    trigger.current = button;
    setSelected(id);
    if (!choices[id] && rooms.get(id)?.sensors.length > 1) {
      setChoices(prev => ({...prev,[id]:rooms.get(id).sensors[0].sensor_id}));
    }
    setRange(dateRange(historical && instant ? instant : displayedSensor(rooms.get(id), choices[id])?.timestamp ?? openedAt));
  }
  function closeRoom() {
    setSelected(null);
    requestAnimationFrame(() => trigger.current?.focus({preventScroll:true}));
  }
  function startHistory() {
    const last = sensor?.timestamp ? Date.parse(sensor.timestamp) : newest;
    const time = last == null ? (data ? Date.parse(data.as_of) : openedAt) : last + (data?.bucket_minutes ?? 15)*60000;
    const wall = wallTime(time);
    setAt(wall);
    setFold(Math.max(0,instants(wall).indexOf(new Date(Math.floor(time/60000)*60000).toISOString())));
    setRange(dateRange(last ?? time));
    setHistorical(true);
  }
  const visibleIds = ids.filter(id => id.includes(search.trim()));
  return <section className={styles.page}>
    <header className={styles.heading}><div><p className={styles.breadcrumb}>Explore / Sennott Square</p><h1>Sixth-floor map</h1></div>
      <div className={styles.mode} role="group" aria-label="Reading mode">
        <button aria-pressed={!historical} onClick={() => setHistorical(false)}>Latest</button>
        <button aria-pressed={historical} onClick={() => {if (!historical) startHistory();}}>Historical</button></div>
    </header>
    <div className={styles.toolbar}>
      {historical && <><label className={styles.field}>As of (Pittsburgh)<input type="datetime-local" value={at} onChange={e => {setAt(e.target.value);setFold(0);}}/></label>
        {instants(at).length === 2 && <label className={styles.field}>Repeated hour<select value={fold} onChange={e => setFold(Number(e.target.value))}><option value={0}>First · EDT</option><option value={1}>Second · EST</option></select></label>}</>}
      <div className={styles.context}>{!historical && data && !data.review_queue?.live_monitoring && !data.recent_readings && <strong>Live monitoring unavailable</strong>}
        <span>{data?.reading_source === 'observability_t13' && 'Azure · '}{historical ? 'Historical snapshot' : 'Latest stored reading'}{data ? ' · '+stamp(historical ? data.as_of : newest) : ''}</span></div>
      <button className={styles.action} onClick={() => refresh(n => n+1)}>Refresh</button>
    </div>
    {historical && !instant ? <p role="status">Choose a valid Pittsburgh date and time.</p> :
      !data && <RequestState result={result} retry={() => refresh(n => n+1)}/>}
    <div className={styles.workspace}>
      <FloorPlan rooms={rooms} choices={choices} selected={selected} openRoom={openRoom} ready={!!data}/>
      <aside className={styles.side}>
        {selected && <RoomPanel id={selected} room={rooms.get(selected)} sensor={sensor} ready={!!data} historical={historical}
          range={range} setRange={setRange} choose={id => setChoices(prev => ({...prev,[selected]:id}))} close={closeRoom} openHistory={startHistory}/>}
        <section className={styles.directory}><div className={styles.directoryHead}><h2>Rooms</h2><span>{visibleIds.length}</span></div>
          <input type="search" aria-label="Search room number" placeholder="Search room number" value={search} onChange={e => setSearch(e.target.value)}/>
          <div className={styles.roomList}>{visibleIds.map(id => {
            const room = rooms.get(id), s = displayedSensor(room, choices[id]);
            const label = !data ? (result.error ? 'Read failed' : url ? 'Awaiting data' : 'Select a time') : !room?.sensors.length ? 'No sensor assigned' :
              room.sensors.length > 1 ? room.sensors.length+' sensor histories' : readingState(s);
            return <button key={id} aria-label={'Room '+id+' · '+label} aria-pressed={selected === id} onClick={e => openRoom(id,e.currentTarget)}>
              <strong>{id}</strong><span>{label}{!planIds.includes(id) && ' · No outline'}</span><b aria-hidden="true">›</b></button>;
          })}{!visibleIds.length && <p>No matching rooms.</p>}</div>
        </section>
        {!!data?.unmapped_sensors.length && <details className={styles.diagnostics}><summary>Unassigned sensors ({data.unmapped_sensors.length})</summary>
          <ul>{data.unmapped_sensors.map(s => <li key={s.sensor_id}>Sensor #{s.sensor_id} · {s.mapping_status?.replaceAll('_',' ') ?? 'Unassigned'}</li>)}</ul></details>}
      </aside>
    </div>
  </section>;
}
