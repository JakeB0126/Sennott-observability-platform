import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { stamp } from './pittsburghTime.js';
import { Table } from './ReadingsPages.jsx';
import { useRead } from './useRead.js';
import { appUrl } from '../../app/routes.js';
import styles from '../priorities/Priorities.module.css';

function duration(minutes) {
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`;
}

function ReplayTable({ events, residual }) {
  if (!events.length) return <p>No episodes met this rule.</p>;
  return <Table label={residual ? 'Unusual for this room' : 'Demo bounds'} columns={['Severity', 'Interval (Pittsburgh)', 'Duration', 'Latest evidence']}>
    {events.map(event => <tr key={event.id}>
      <td>{event.severity}</td>
      <td>{stamp(event.start)}<br />to {stamp(event.end)}</td>
      <td>{duration(event.duration_minutes)}</td>
      <td>{event.evidence.measured_f.toFixed(residual ? 3 : 2)}°F measured
        {residual && <> and {event.evidence.estimated_f.toFixed(3)}°F estimated<br />
          {event.evidence.residual_f > 0 ? '+' : ''}{event.evidence.residual_f.toFixed(2)}°F difference</>}</td>
    </tr>)}
  </Table>;
}

export function ReplayQueue() {
  const [revision, refresh] = useState(0);
  const { data, error } = useRead('/api/replays/6107-winter', revision);
  return <section className={styles.page}>
    <header className={styles.introduction}><a href={appUrl('/priorities')}>Return to live Priorities</a>
      <h1>Historical issue replay</h1><p>Room 6107, February 2026 (Pittsburgh time)</p></header>
    {!data ? <StatePanel title={error ? 'Replay unavailable' : 'Loading replay'} role={error ? 'alert' : 'status'}
      description={error ? 'Check the local replay service and stored February report.' : 'Reading the stored February report.'}>
      {error && <Button onClick={() => refresh(n => n + 1)}>Try again</Button>}</StatePanel> : <>
      <section className={styles.queue}>
        <h2>Unusual for this room</h2>
        <p>Two consecutive completed hours with an absolute measured–estimated difference above {data.rule.threshold_f.toFixed(3)}°F. A gap breaks the streak.</p>
        <p>{data.coverage.matched} of {data.coverage.hours} hours could be compared. {data.coverage.missing_target} lacked a qualified room measurement. These flags await incident verification.</p>
        <ReplayTable events={data.events.filter(e => e.type === 'residual')} residual />
      </section>
      <details className={styles.queue}><summary>Demo bounds (15-minute replay)</summary>
        <p>Illustrative limits of {data.demo_bounds_f.join('–')}°F for this replay only. Each episode groups consecutive outside readings. Facilities approval is pending.</p>
        <ReplayTable events={data.events.filter(e => e.type === 'demo_bounds')} />
      </details>
    </>}
  </section>;
}
