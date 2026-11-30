import { useState } from 'react';
import { useRead } from '../readings/useRead.js';
import { RequestState } from '../readings/ReadingsPages.jsx';
import { instants, stamp } from '../readings/pittsburghTime.js';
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

function Chart({ history, series, field, title, unit }) {
  const lines = segments(series?.readings ?? [], field, history.bucket_minutes);
  const values = lines.flat().map(point => point[1]);
  if (!values.length) return <section><h4>{title}</h4><p className={styles.muted}>No {title.toLowerCase()} readings in this range.</p></section>;
  const low = Math.floor(Math.min(...values)), high = Math.max(low + 1, Math.ceil(Math.max(...values)));
  const start = Date.parse(history.start), end = Date.parse(history.end);
  const x = t => 36 + (t-start)/(end-start)*250;
  const y = v => 75 - (v-low)/(high-low)*61;
  const summary = title + ' · ' + values.length + ' observations · ' + Math.min(...values) + ' to ' + Math.max(...values) + ' ' + unit;
  return <figure className={styles.chart}><figcaption>{title} <small>{unit}</small></figcaption>
    <svg viewBox="0 0 292 88" role="img" aria-label={summary}>
      <title>{summary}</title>
      {[high,low].map(v => <g key={v}><line x1="36" x2="286" y1={y(v)} y2={y(v)} stroke="#d2dedb" /><text x="29" y={y(v)+4} textAnchor="end">{v}</text></g>)}
      {lines.map(line => line.length === 1
        ? <circle key={line[0][0]} cx={x(line[0][0])} cy={y(line[0][1])} r="2" fill="currentColor" />
        : <polyline key={line[0][0]} points={line.map(([t,v]) => x(t).toFixed(2)+','+y(v).toFixed(2)).join(' ')} stroke="currentColor" fill="none" strokeWidth="1.8"/>)}
    </svg>
  </figure>;
}

function Series({url, sensorId, start, end}) {
  const [revision, refresh] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const result = useRead(url, revision);
  if (!result.data) return <RequestState result={result} retry={() => refresh(n => n+1)} />;
  const history = result.data;
  const series = history.sensors.find(s => s.sensor_id === sensorId);
  return <div className={styles.charts}>
    <Chart history={history} series={series} field="temperature" title="Temperature" unit="°F"/>
    <Chart history={history} series={series} field="humidity" title="Humidity" unit="% RH"/>
    <div className={styles.axis}><span>{start} 00:00</span><span>{end} 24:00</span></div>
    <p className={styles.muted}>Pittsburgh time · Gaps indicate missing readings.</p>
    {!!series?.readings.length && <details onToggle={event => setShowValues(event.currentTarget.open)}><summary>Reading values ({series.readings.length})</summary>
      {showValues && <div className={styles.values} tabIndex={0}><table><thead><tr><th>Reading time</th><th>°F</th><th>% RH</th></tr></thead>
        <tbody>{series.readings.map(r => <tr key={r.timestamp}><td>{stamp(r.timestamp)}</td><td>{r.temperature ?? 'Missing'}</td><td>{r.humidity ?? 'Missing'}</td></tr>)}</tbody></table></div>}</details>}
  </div>;
}

export function RoomCharts({roomId, sensorId, range, setRange}) {
  const {start, end} = range;
  const duration = Date.parse(end) - Date.parse(start);
  const valid = duration >= 0 && duration < 31 * day;
  const after = valid ? new Date(Date.parse(end) + day).toISOString().slice(0,10) : null;
  const url = valid && '/api/rooms/'+roomId+'/history?' + new URLSearchParams({
    start: instants(start+'T00:00')[0], end: instants(after+'T00:00')[0],
  });
  return <section className={styles.history}><h3>Date range</h3><div className={styles.dates}>
    <label>First date<input type="date" value={start} onChange={e => setRange({...range, start: e.target.value})}/></label>
    <label>Last date<input type="date" value={end} onChange={e => setRange({...range, end: e.target.value})}/></label></div>
    {valid ? <Series url={url} sensorId={sensorId} start={start} end={end}/> : <p role="status">Select 1–31 consecutive dates.</p>}
  </section>;
}
