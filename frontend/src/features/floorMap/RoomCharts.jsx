import { useState } from 'react';
import { useRead } from '../readings/useRead.js';
import { RequestState } from '../readings/ReadingsPages.jsx';
import { instants, localDate, stamp } from '../readings/pittsburghTime.js';
import styles from './floorMap.module.css';

const day = 86400000;

export function segments(readings, field, minutes) {
  const lines = [];
  let previous = null;
  for (const reading of readings) {
    const time = Date.parse(reading.timestamp);
    if (reading[field] == null) { previous = null; continue; }
    if (previous === null || time - previous !== minutes * 60000) lines.push([]);
    lines.at(-1).push([time, reading[field]]);
    previous = time;
  }
  return lines;
}

function Chart({ history, series, field, title, unit, estimates = [] }) {
  const lines = segments(series?.readings ?? [], field, history.bucket_minutes);
  const estimated = segments(estimates, 'temperature', 60);
  const values = [...lines, ...estimated].flat().map(point => point[1]);
  if (!values.length) return <section><h4>{title}</h4><p className={styles.muted}>No {title.toLowerCase()} readings in this range.</p></section>;
  const low = Math.floor(Math.min(...values)), high = Math.max(low + 1, Math.ceil(Math.max(...values)));
  const start = Date.parse(history.start), end = Date.parse(history.end);
  const x = t => 36 + (t-start)/(end-start)*250;
  const y = v => 75 - (v-low)/(high-low)*61;
  const summary = title + ', ' + Math.min(...values) + ' to ' + Math.max(...values) + ' ' + unit;
  return <figure className={styles.chart}><figcaption>{title} <small>{unit}</small></figcaption>
    <svg viewBox="0 0 292 88" role="img" aria-label={summary}>
      <title>{summary}</title>
      {[high,low].map(v => <g key={v}><line x1="36" x2="286" y1={y(v)} y2={y(v)} stroke="#d2dedb" /><text x="29" y={y(v)+4} textAnchor="end">{v}</text></g>)}
      {lines.map(line => line.length === 1
        ? <circle key={line[0][0]} cx={x(line[0][0])} cy={y(line[0][1])} r="2" fill="currentColor" />
        : <polyline key={line[0][0]} points={line.map(([t,v]) => x(t).toFixed(2)+','+y(v).toFixed(2)).join(' ')} stroke="currentColor" fill="none" strokeWidth="1.8"/>)}
      {estimated.map(line => line.length === 1
        ? <circle key={line[0][0]} cx={x(line[0][0])} cy={y(line[0][1])} r="2" fill="#a34f12"/>
        : <polyline key={line[0][0]} points={line.map(([t,v]) => x(t)+','+y(v)).join(' ')} stroke="#a34f12" strokeDasharray="4 2" strokeWidth="1.8" fill="none"/>)}
    </svg>
    {estimated.length > 0 && <p>Solid line shows measurements. Dashed line shows hourly estimates at hour end.</p>}
  </figure>;
}

function Series({url, sensorId, start, end}) {
  const [revision, refresh] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const result = useRead(url, revision);
  const pilot = url.startsWith('/api/rooms/6105/');
  const predictions = useRead(pilot ? url.replace('/history?', '/estimates?') : null, revision);
  const estimates = predictions.data?.estimates ?? [];
  if (!result.data) return <RequestState result={result} retry={() => refresh(n => n+1)} />;
  const history = result.data;
  const series = history.sensors.find(s => s.sensor_id === sensorId);
  const withheld = estimates.filter(row => row.temperature == null);
  const reasons = [...new Set(withheld.map(row => row.unavailable_reason?.replaceAll('_',' ')))];
  const loading = pilot && !predictions.data && !predictions.error;
  return <div className={styles.charts}>
    {!series?.readings.length && <p role="status">No readings in this range for sensor #{sensorId}.</p>}
    <Chart history={history} series={series} field="temperature" title="Temperature" unit="°F" estimates={estimates}/>
    {!estimates.some(row => row.temperature != null) && <p role="status">{loading ? 'Loading estimates…' :
      'Estimate unavailable: '+(!pilot ? (url.startsWith('/api/rooms/6107/') ? '6107 estimates are in the local February replay' : 'unsupported room') : predictions.error ? 'estimate service unavailable' :
      (predictions.data?.reason ?? estimates[0]?.unavailable_reason ?? 'missing inputs').replaceAll('_',' '))}</p>}
    {withheld.length > 0 && withheld.length < estimates.length && <p>Estimate unavailable for {withheld.length} hours: {reasons.join(', ')}</p>}
    <Chart history={history} series={series} field="humidity" title="Humidity" unit="% RH"/>
    <div className={styles.axis}><span>{start} 00:00</span><span>{end} 24:00</span></div>
    <p className={styles.muted}>Pittsburgh time. Gaps indicate missing readings.</p>
    {!!series?.readings.length && <details onToggle={event => setShowValues(event.currentTarget.open)}><summary>Reading values ({series.readings.length})</summary>
      {showValues && <div className={styles.values} tabIndex={0}><table><thead><tr><th>Reading time</th><th>°F</th><th>% RH</th></tr></thead>
        <tbody>{series.readings.map(r => <tr key={r.timestamp}><td>{stamp(r.timestamp)}</td><td>{r.temperature ?? 'Missing'}</td><td>{r.humidity ?? 'Missing'}</td></tr>)}</tbody></table></div>}</details>}
  </div>;
}

function shiftDate(date, days) {
  return new Date(Date.parse(date) + days * day).toISOString().slice(0,10);
}

export function RoomCharts({roomId, sensor, range, setRange}) {
  const [draft, setDraft] = useState(range);
  const duration = Date.parse(draft.end) - Date.parse(draft.start);
  const first = sensor.first_available && localDate(sensor.first_available);
  const last = sensor.last_available && localDate(sensor.last_available);
  const error = !draft.start || !draft.end ? 'Enter a start and end date.' :
    duration < 0 ? 'End must be on or after Start.' :
    duration >= 31 * day ? 'Choose at most 31 consecutive days.' : '';
  const url = '/api/rooms/'+roomId+'/history?' + new URLSearchParams({
    start: instants(range.start+'T00:00')[0], end: instants(shiftDate(range.end,1)+'T00:00')[0],
  });
  return <section className={styles.history}><h3>Room history</h3>
    <p>Date range: up to 31 consecutive days. Dates can cross month boundaries.</p>
    <p className={styles.muted}>{first && last ? 'Available span: '+first+' through '+last+' (Pittsburgh).' : 'No known coverage for this sensor.'}</p>
    <form className={styles.history} onSubmit={e => { e.preventDefault(); if (!error) setRange({...draft}); }}>
      <div className={styles.dates}>
        <label>Start<input type="date" value={draft.start} onChange={e => setDraft({...draft,start:e.target.value})}/></label>
        <label>End<input type="date" value={draft.end} onChange={e => setDraft({...draft,end:e.target.value})}/></label>
      </div>
      <div className={styles.rangeActions}>{[7,30].map(days =>
        <button type="button" className={styles.action} key={days} disabled={!last}
          onClick={() => setDraft({start:shiftDate(last,1-days),end:last})}>Last {days} days</button>)}
         {roomId === '6105' && <button type="button" className={styles.action} onClick={() => setDraft({start:'2026-02-01',end:'2026-02-28'})}>February pilot replay</button>}
        <button className={styles.action} type="submit" disabled={!!error}>Apply</button>
      </div>
      {error && <p role="status">{error}</p>}
    </form>
    <p className={styles.muted}>Showing {range.start} through {range.end}</p>
    <Series url={url} sensorId={sensor.sensor_id} start={range.start} end={range.end}/>
  </section>;
}
