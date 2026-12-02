import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { stamp } from './pittsburghTime.js';
import { useLiveRefresh, useRead } from './useRead.js';
import { FilterSelect } from '../../components/ui/FilterSelect.jsx';
import { SearchInput } from '../../components/ui/SearchInput.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import styles from '../priorities/Priorities.module.css';
import local from './Readings.module.css';

const latest = '/api/floor/latest';

export function RequestState({ result, retry }) {
  return result.error
    ? <StatePanel role="alert" title="Readings unavailable" description="The readings service could not complete this request."><Button onClick={retry}>Try again</Button></StatePanel>
    : <StatePanel title="Loading readings" description="Retrieving stored sensor observations." />;
}

export function Table({ label, columns, children }) {
  return <div className={styles.tableFrame}><div className={styles.tableScroll} tabIndex={0} role="region" aria-label={label}>
    <table className={local.table} aria-label={label}><thead><tr>{columns.map(c => <th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{children}</tbody></table>
  </div></div>;
}

export function IssueQueue() {
  const [revision, refresh] = useLiveRefresh();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const result = useRead(latest, revision);
  const queue = result.data?.review_queue;
  const rows = queue?.issues.filter(i =>
    (type === 'all' || i.type === type) &&
    [i.room_id, i.sensor_name, i.sensor_id].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <section className={styles.page}>
    <header className={styles.heading}><div className={styles.introduction}><h1>Priorities</h1><p>Review sensor issues on the sixth floor.</p>{result.data?.replay_demo_enabled && <a href="/priorities/replay">Open historical replay</a>}</div>
      <div className={styles.refresh}>{result.data && <p>Last refresh · {stamp(result.data.as_of)}</p>}
        <Button onClick={() => refresh(n => n + 1)}>Refresh</Button></div></header>
    <section className={styles.queue} aria-labelledby="queue-heading">
      <div className={styles.queueHeading}><h2 id="queue-heading">Review queue</h2>{queue?.live_monitoring && <p role="status">{rows.length} of {queue.issues.length} issues</p>}</div>
      {!result.data ? <RequestState result={result} retry={() => refresh(n => n + 1)} /> :
        !queue?.live_monitoring ? <StatePanel title={result.data.recent_readings ? "Sensor status unavailable" : "Live monitoring unavailable"} description={result.data.recent_readings ? "Explore has recent Azure readings. A recent local collector poll is needed to classify connectivity issues." : "No recent collector status is available for mapped sixth-floor sensors. Explore shows the stored readings."} /> : <>
          {result.data.connectivity_source === 'local_collector' && <p>Readings from Azure · status from the local Govee collector. Each row shows the latest poll. The collector does not record issue start times.</p>}
          <div className={styles.filters} role="search" aria-label="Filter review queue">
            <div className={styles.searchField}><SearchInput id="issue-search" label="Search by room or sensor" value={search} onChange={e => setSearch(e.target.value)} /></div>
            <div className={styles.typeField}><FilterSelect id="issue-type" label="Issue type" value={type} onChange={e => setType(e.target.value)}
              options={[{value:'availability',label:'Data availability'},{value:'connectivity',label:'Connectivity'}]} /></div>
            {(search || type !== 'all') && <Button onClick={() => {setSearch(''); setType('all');}}>Clear filters</Button>}
          </div>
          {rows.length ? <Table label="Review queue" columns={['Issue','Severity','Room / sensor','Latest evidence','Last reading']}>
            {rows.map(i => <tr key={i.id ?? i.sensor_id}><td>{i.issue}</td><td>{i.severity}</td><td>{i.room_id}<br />{i.sensor_name}</td><td>{i.reason}<br />{stamp(i.evidence_at)}</td><td>{stamp(i.last_reading)}</td></tr>)}
          </Table> : <p role="status">{queue.issues.length ? 'No issues match these filters.' : 'No data availability or connectivity issues recorded for recently polled sensors.'}</p>}
        </>}
    </section>
  </section>;
}
