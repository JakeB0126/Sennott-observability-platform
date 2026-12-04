import { useCallback, useRef, useState } from 'react';
import { appUrl } from '../../app/routes.js';
import { Button } from '../../components/ui/Button.jsx';
import { Table } from './ReadingsPages.jsx';
import { instants, stamp, wallTime } from './pittsburghTime.js';
import { useRead } from './useRead.js';
import page from '../priorities/Priorities.module.css';
import { Severity } from './DetailDrawer.jsx';
import { ReplayEpisode, visibleInterval } from './ReplayEpisode.jsx';
import detail from './LiveIssues.module.css';
import styles from './Replay.module.css';

const initial = { start: '2026-12-01T18:00', end: '2026-12-02T18:00' };
const rules = ['Temperature outside bounds', 'Temperature deviation', 'Sensor offline', 'Not reporting'];
const number = v => v.toLocaleString('en-US', { maximumFractionDigits: 3 });
const checked = (sensor, rule) => sensor.checks[rule]?.evaluated ?? 0;

function quantity(count, label, plural = label+'s') {
  return count+' '+(count===1 ? label : plural);
}

function boundary(range,key) {
  const options=instants(range[key]);
  return options[range[key+'Fold']==='second' && options.length===2 ? 1 : 0];
}

function rangeUrl(range) {
  const start=boundary(range,'start'), end=boundary(range,'end');
  return '/api/replays/floor?' + new URLSearchParams({start,end});
}

function rangeError(range) {
  const {start,end}=range;
  if (!start || !end) return 'Select a start and an end.';
  if ([start,end].some(t => instants(t).length === 0)) return 'This local time does not exist on the spring clock-change day.';
  if (boundary(range,'start') >= boundary(range,'end')) return 'End must follow Start.';
  if (Date.parse(end+'Z')-Date.parse(start+'Z')>31*86400000) return 'Choose up to 31 days.';
  return '';
}

function RangeForm({range, apply, cutoff}) {
  const [draft,set] = useState(range);
  const error=rangeError(draft) || (cutoff && draft.end>wallTime(cutoff) ? 'End is after the replay archive cutoff.' : '');
  return <form className={styles.controls} onSubmit={e=>{e.preventDefault(); if (!error) apply(draft);}}>
    <div className={styles.fields}>
      {['start','end'].map(k=><label key={k}>{k==='start' ? 'Start' : 'End (exclusive)'}
        <input id={'replay-'+k} type="datetime-local" step="60" value={draft[k]} onChange={e=>set({...draft,[k]:e.target.value,[k+'Fold']:'first'})} />
        </label>)}
      {['start','end'].filter(k=>draft[k] && instants(draft[k]).length===2).map(k=><label key={k}>{k} clock occurrence
        <select value={draft[k+'Fold'] ?? 'first'} onChange={e=>set({...draft,[k+'Fold']:e.target.value})}>
          <option value="first">First (daylight time)</option><option value="second">Second (standard time)</option>
        </select></label>)}
      <Button type="submit" disabled={!!error}>Apply range</Button>
    </div>
    <small>Pittsburgh time. Up to 31 days.{cutoff && ' Archive ends '+stamp(cutoff)}</small>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function Events({events, selection, open, earlier = false}) {
  const [limit,more] = useState(30);
  if (!events.length) return <p>No episodes with matching evidence in this selection.</p>;
  return <>
    <table className={detail.table} aria-label={earlier ? 'Earlier episodes' : 'Historical episodes'}>
      <thead><tr>{['Issue','Room','Visible interval'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{events.slice(0,limit).map(e => <tr key={e.id} data-episode-id={e.id} data-selected={selection===e.id}
        onClick={event => open(e.id, event.currentTarget.querySelector('button'))}>
        <td><button id={'episode-'+encodeURIComponent(e.id)} className={detail.issueButton} aria-haspopup="dialog" aria-expanded={selection===e.id}
          aria-label={e.rule+', '+e.severity+', Room '+e.room_id+', Sensor '+e.sensor_id}>
          {e.rule}<Severity value={e.severity}/></button></td>
        <td>Room {e.room_id}</td><td>{visibleInterval(e.visible_start,e.visible_end)}</td>
      </tr>)}</tbody></table>
    {limit<events.length && <Button onClick={()=>more(limit+30)}>Show more episodes</Button>}
  </>;
}

function Coverage({sensors}) {
  return <details><summary>Coverage and unsupported checks ({quantity(sensors.length,'sensor')})</summary>
    <p>Usable temperatures count valid measured quarters. An offline check requires a poll from the selected period. A reporting check requires dated evidence that the device was expected to report.</p>
    <ul>{rules.map(rule=>{
      const count=sensors.reduce((n,s)=>n+checked(s,rule),0);
      return <li key={rule}>{rule}: {count ? number(count)+' evaluated checks' : 'Could not evaluate in this selection'}</li>;
    })}</ul>
    <Table label="Replay coverage" columns={['Room / sensor','Known presence','Valid temperature quarters','Bounds checks','Matched deviation hours','Historical poll / reporting checks']}>
      {sensors.map(s=><tr key={s.sensor_id}><td>{s.room_id} / #{s.sensor_id}</td>
        <td>{stamp(s.present_from)}<br/><small>{s.presence_source}</small></td>
        <td>{s.checks[rules[0]]?.slots ?? 0} / {s.quarters}</td>
        <td>{checked(s,rules[0]) || 'Could not evaluate'}</td>
        <td>{!s.model ? 'Unsupported target' : !s.model_hours ? 'No supported completed hours' :
          (checked(s,rules[1]) || 'No qualified match: 0')+' / '+s.model_hours}</td>
        <td>{checked(s,rules[2]) ? checked(s,rules[2])+' explicit polls' : 'No period poll'}<br/>
          {checked(s,rules[3]) ? checked(s,rules[3])+' reporting checks' : 'Reporting could not be evaluated'}</td>
      </tr>)}
    </Table>
  </details>;
}

function Results({data, filters, setFilters, selection, open, bounds}) {
  const rule=filters.rule;
  const rooms=[...new Set(data.sensors.map(s=>s.room_id))].sort();
  const room=rooms.includes(filters.room) ? filters.room : '';
  const inRoom=data.sensors.filter(s=>!room || room===s.room_id);
  const sensor=inRoom.some(s=>String(s.sensor_id)===filters.sensor) ? filters.sensor : '';
  const selected=inRoom.filter(s=>!sensor || String(s.sensor_id)===sensor);
  const ids=new Set(selected.map(s=>s.sensor_id));
  const usable=selected.filter(s=>(s.checks[rules[0]]?.slots ?? 0)>0);
  const rows=data.episodes.filter(e=>ids.has(e.sensor_id) && (!rule || e.rule===rule))
    .sort((a,b) => Number(b.severity==='High') - Number(a.severity==='High'));
  const confirmed=rows.filter(e=>e.evidence_in_window);
  const carried=rows.filter(e=>!e.evidence_in_window);
  return <>
    <div className={styles.fields} role="group" aria-label="Episode filters">
      <label>Room<select value={room} onChange={e=>setFilters({...filters,room:e.target.value,sensor:''})}>
        <option value="">All rooms</option>{rooms.map(r=><option key={r}>{r}</option>)}</select></label>
      <label>Sensor<select value={sensor} onChange={e=>setFilters({...filters,room,sensor:e.target.value})}>
        <option value="">All sensors</option>{inRoom.map(s=><option key={s.sensor_id} value={s.sensor_id}>#{s.sensor_id}, Room {s.room_id}</option>)}</select></label>
      <label>Issue type<select value={rule} onChange={e=>setFilters({room,sensor,rule:e.target.value})}>
        <option value="">All issues</option>{rules.map(r=><option key={r}>{r}</option>)}</select></label>
    </div>
    <section className={styles.results}><h2>Episodes <small>({confirmed.length})</small></h2>
      <p>{quantity(usable.length,'sensor')} in {quantity(new Set(usable.map(s=>s.room_id)).size,'room')} supplied temperatures.
        {' '}{quantity(selected.length,'eligible sensor history','eligible sensor histories')}.</p>
      <p className={styles.note}>{bounds}</p>
      <Events key={room+'/'+sensor+'/'+rule} events={confirmed} selection={selection} open={open}/>
    </section>
    {carried.length>0 && <details><summary>Unresolved earlier episodes with no evidence in this window ({carried.length})</summary>
      <Events key={room+'/'+sensor+'/'+rule} events={carried} selection={selection} open={open} earlier/></details>}
    <Coverage sensors={selected}/>
    <details><summary>Unresolved mappings with period presence ({data.unresolved.length})</summary>
      {data.unresolved.length ? <ul>{data.unresolved.map(s=><li key={s.sensor_id}>Sensor #{s.sensor_id}, {(s.mapping_status ?? 'outside registry').replaceAll('_',' ')}</li>)}</ul>
        : <p>No unresolved sensor had dated presence by this period.</p>}</details>
  </>;
}

export function FloorReplay() {
  const [range,setRange]=useState(initial), [revision,retry]=useState(0);
  const [filters,setFilters]=useState({room:'',sensor:'',rule:''});
  const url=rangeUrl(range);
  const {data,error}=useRead(url,revision);
  const [selection, select] = useState(null);
  const opener = useRef(null);
  const open = (id,button) => { opener.current = button; select(id); };
  const close = useCallback(() => {
    const id = opener.current?.id;
    select(null);
    requestAnimationFrame(() => {
      const button = document.getElementById(id);
      const target = button?.closest('details:not([open])')?.querySelector('summary') ?? button;
      (target ?? document.getElementById('replay-start'))?.focus({preventScroll:true});
    });
  }, []);
  const episode = data?.episodes.find(e => e.id===selection);
  const bounds = data?.bounds_source?.replaceAll(' · ', ': ') ?? 'Limit source unavailable';
  return <section className={[page.page, selection && styles.withDrawer].filter(Boolean).join(' ')}>
    <header className={page.introduction}><h1>Historical Replay</h1><p>Sixth-floor episodes from the archive.</p>
      <nav className={styles.links} aria-label="Replay navigation"><a href={appUrl('/priorities')}>Return to live Priorities</a>
        <a href={appUrl('/priorities/replay/6107')}>February 6107 baseline</a></nav></header>
    <RangeForm range={range} apply={setRange} cutoff={data?.through_time}/>
    {data ? <Results key={url} data={data} filters={filters} setFilters={next => {setFilters(next); select(null);}} bounds={bounds} selection={selection} open={open}/> : error ? <section role="alert"><h2>Replay unavailable</h2>
      <p>Check that the selected period is within the local replay archive and the service is available.</p>
      <Button onClick={()=>retry(revision+1)}>Try again</Button></section> :
      <p role="status">Loading historical replay…</p>}
    {selection && <ReplayEpisode key={selection} episode={episode} pending={!data && !error} error={error} bounds={bounds} close={close}/>}
  </section>;
}
