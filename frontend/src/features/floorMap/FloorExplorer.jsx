import { useCallback, useRef, useState } from 'react';
import geometry from './geometry.json';
import { useLiveRefresh, useRead } from '../readings/useRead.js';
import { RequestState } from '../readings/ReadingsPages.jsx';
import { instants, localDate, preciseStamp, stamp, wallTime } from '../readings/pittsburghTime.js';
import { FloorPlan, displayedSensor, readingState } from './FloorPlan.jsx';
import { RoomCharts } from './RoomCharts.jsx';
import { ExportButton } from './ExportButton.jsx';
import { DetailDrawer, Fact } from '../readings/DetailDrawer.jsx';
import detail from '../readings/LiveIssues.module.css';
import styles from './floorMap.module.css';

const planIds = geometry.rooms.map(shape => shape.id);
const dateRange = instant => ({start: localDate(instant), end: localDate(instant)});

function RoomPanel({id, room, sensor, choose, close, ready, loading, historical, asOf, range, setRange, openHistory}) {
  const internalPreview = window.location.hostname === '127.0.0.1';
  const roster = useRead(internalPreview ? '/internal/room-label/' + id : null);
  const freshness = sensor?.state === 'stale' ? (historical ? 'Reading was stale at this snapshot' : 'Last reading is stale')
    : sensor?.state === 'fresh' ? (historical ? 'Fresh at this snapshot' : 'Fresh reading')
    : (historical ? 'No reading available at this snapshot' : 'No reading available');
  return <DetailDrawer title={'Room ' + id} close={close} closeLabel="Close room details">
    {roster.data?.label && <p className={detail.room}>{roster.data.label}</p>}
    {!ready ? <p role="status">{loading ? 'Loading room readings…' : 'Room readings unavailable for this selection.'}</p>
      : !room?.sensors.length ? <p>No sensor assigned</p> : <>
        <section><h3>{historical ? 'Historical snapshot' : 'Latest reading'}</h3>
          <div className={styles.metrics}>{[['Temperature',sensor.temperature,'°F'],['Humidity',sensor.humidity,'% RH']].map(([label,value,unit]) =>
            <div key={label}>{label}<strong>{value == null ? 'Missing' : <>{value} <small>{unit}</small></>}</strong></div>)}</div>
          <p className={styles.freshness}>{freshness}</p>
          {historical && <p className={styles.muted}>As of {stamp(asOf)}</p>}
        </section>
        <section><h3>Sensor details</h3>
          {room.sensors.length > 1 && <label className={styles.field}>Sensor history<select value={sensor.sensor_id} onChange={e => choose(Number(e.target.value))}>
            {room.sensors.map(s => <option value={s.sensor_id} key={s.sensor_id}>Sensor #{s.sensor_id}</option>)}</select></label>}
          <dl className={detail.facts}>
            <Fact label="Sensor">Sensor #{sensor.sensor_id}</Fact>
            <Fact label="Reading time">{preciseStamp(sensor.timestamp)}</Fact>
            {!historical && <Fact label="Collector status">{sensor.reported_online == null ? 'Unknown' :
              (sensor.reported_online ? 'Online' : 'Offline') + ' at ' + preciseStamp(sensor.last_poll_at)}</Fact>}
            {sensor.mapping_confidence && <Fact label="Mapping confidence">{sensor.mapping_confidence}</Fact>}
          </dl>
        </section>
        {historical ? <RoomCharts key={id + '/' + sensor.sensor_id} roomId={id} sensor={sensor} range={range} setRange={setRange}/> :
          <button className={styles.historyAction} onClick={openHistory}>View room history</button>}
      </>}
  </DetailDrawer>;
}

export function FloorExplorer() {
  const [openedAt] = useState(() => Date.now());
  const [historical, setHistorical] = useState(false);
  const [at, setAt] = useState(''), [fold, setFold] = useState(0);
  const [revision, refresh] = useLiveRefresh(!historical);
  const [search, setSearch] = useState('');
  const [linked] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room'), sensor = Number(params.get('sensor'));
    return {room: /^6\d{3}$/.test(room) ? room : null, sensor};
  });
  const [selected, setSelected] = useState(linked.room);
  const [choices, setChoices] = useState(() =>
    linked.room && Number.isSafeInteger(linked.sensor) && linked.sensor > 0 ? {[linked.room]:linked.sensor} : {});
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
  }
  const closeRoom = useCallback(() => {
    setSelected(null);
    requestAnimationFrame(() => {
      const source = trigger.current?.isConnected ? trigger.current : document.getElementById('shape-' + linked.room);
      (source ?? document.getElementById('room-search'))?.focus({preventScroll:true});
    });
  }, [linked.room]);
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
  const context = <div className={styles.context}>{!historical && data && !data.review_queue?.live_monitoring && !data.recent_readings && <strong>Live monitoring unavailable</strong>}
        <span>{data?.reading_source === 'observability_t13' && 'Azure readings. '}{historical ? 'Historical snapshot' : 'Latest floor reading'}{data ? ' at '+stamp(historical ? data.as_of : newest) : ''}</span></div>;
  return <section className={styles.page}>
    <header className={styles.heading}><div><h1>Explore</h1><p className={styles.muted}>Sennott Square, sixth floor</p></div>
      <div className={styles.mode} role="group" aria-label="Reading mode">
        <button aria-pressed={!historical} onClick={() => setHistorical(false)}>Latest</button>
        <button aria-pressed={historical} onClick={() => {if (!historical) startHistory();}}>Historical</button></div>
      <button className={styles.action} onClick={() => refresh(n => n+1)}>Refresh</button>
      <ExportButton />
    </header>
    {historical && <div className={styles.toolbar}>
      <label className={styles.field}>As of (Pittsburgh)<input type="datetime-local" value={at} onChange={e => {setAt(e.target.value);setFold(0);}}/></label>
        {instants(at).length === 2 && <label className={styles.field}>Repeated hour<select value={fold} onChange={e => setFold(Number(e.target.value))}><option value={0}>First (EDT)</option><option value={1}>Second (EST)</option></select></label>}
    </div>}
    {historical && !instant ? <p role="status">Choose a valid Pittsburgh date and time.</p> :
      !data && <RequestState result={result} retry={() => refresh(n => n+1)}/>}
    <div className={styles.workspace}>
      <FloorPlan context={context} rooms={rooms} choices={choices} selected={selected} openRoom={openRoom} ready={!!data}/>
      <aside className={styles.side} inert={!!selected && ids.includes(selected)}>
        <section className={styles.directory}><div className={styles.directoryHead}><h2>Rooms</h2><span>{visibleIds.length}</span></div>
          <input id="room-search" type="search" aria-label="Search room number" placeholder="Search room number" value={search} onChange={e => setSearch(e.target.value)}/>
          <div className={styles.roomList}>{visibleIds.map(id => {
            const room = rooms.get(id), s = displayedSensor(room, choices[id]);
            const label = !data ? (result.error ? 'Read failed' : url ? 'Awaiting data' : 'Select a time') : !room?.sensors.length ? 'No sensor assigned' :
              room.sensors.length > 1 ? room.sensors.length+' sensor histories' : readingState(s);
            return <button key={id} aria-label={'Room '+id+', '+label} aria-pressed={selected === id} onClick={e => openRoom(id,e.currentTarget)}>
              <strong>{id}</strong><span>{label}{!planIds.includes(id) && ' (no outline)'}</span><b aria-hidden="true">›</b></button>;
          })}{!visibleIds.length && <p>No matching rooms.</p>}</div>
        </section>
        {!!data?.unmapped_sensors.length && <details className={styles.diagnostics}><summary>Unassigned sensors ({data.unmapped_sensors.length})</summary>
          <ul>{data.unmapped_sensors.map(s => <li key={s.sensor_id}>Sensor #{s.sensor_id}, {s.mapping_status?.replaceAll('_',' ') ?? 'Unassigned'}</li>)}</ul></details>}
      </aside>
    </div>
    {selected && ids.includes(selected) && <RoomPanel key={selected} id={selected} room={rooms.get(selected)} sensor={sensor} ready={!!data} loading={!result.error && !!url} asOf={data?.as_of} historical={historical}
          range={range} setRange={setRange} choose={id => setChoices(prev => ({...prev,[selected]:id}))} close={closeRoom} openHistory={startHistory}/>}
  </section>;
}
