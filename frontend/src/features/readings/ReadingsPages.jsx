import { useCallback, useRef, useState } from 'react';
import { appUrl } from '../../app/routes.js';
import { Button } from '../../components/ui/Button.jsx';
import { LiveIssueDetails, evidenceStatus } from './LiveIssueDetails.jsx';
import { Severity } from './DetailDrawer.jsx';
import live from './LiveIssues.module.css';
import { stamp } from './pittsburghTime.js';
import { useLiveRefresh, useRead } from './useRead.js';
import { FilterSelect } from '../../components/ui/FilterSelect.jsx';
import { SearchInput } from '../../components/ui/SearchInput.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import styles from '../priorities/Priorities.module.css';
import local from './Readings.module.css';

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

const episodeKey = i => i.id ?? [i.sensor_id, i.issue, i.opened_at].join('/');

export function IssueQueue({onNavigate, active = true}) {
  const [selection, setSelection] = useState(null);
  const opener = useRef(null);
  const close = useCallback(() => {
    setSelection(null);
    requestAnimationFrame(() => {
      const target = opener.current?.isConnected ? opener.current : document.getElementById('issue-search');
      target?.focus({preventScroll:true});
    });
  }, []);
  function openExplore(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    setSelection(null);
    onNavigate?.(event);
  }
  const [revision, refresh] = useLiveRefresh(active);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const result = useRead('/api/priorities/live', revision, true);
  const queue = result.data;
  const rows = queue?.issues.filter(i =>
    (type === 'all' || i.type === type) &&
    [i.room_id, i.sensor_name, i.sensor_id].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(b.severity === 'High') - Number(a.severity === 'High'));
  const selected = selection && queue?.issues.find(i => episodeKey(i) === episodeKey(selection));
  const stale = !!(queue?.evaluator_stale || result.error);
  const panelStatus = !queue?.live_monitoring ? 'Live evidence unavailable' : selected
    ? evidenceStatus(selected, stale) : 'This episode is no longer in the active queue.';
  return <section className={[styles.page, selection && live.withPanel].filter(Boolean).join(' ')}>
    <header className={styles.heading}><div className={styles.introduction}><h1>Priorities</h1><p>Active issues on the sixth floor. Raw readings are in Explore.</p>{queue?.replay_demo_enabled && <a href={appUrl('/priorities/replay')}>Open historical replay</a>}</div>
      <div className={styles.refresh}>{queue && <p>Last evaluation {stamp(queue.as_of)}</p>}
        <Button onClick={() => refresh(n => n + 1)}>Refresh</Button></div></header>
    {queue && result.error && <p role="alert">Refresh failed. Showing the last available evaluation.</p>}
    {queue?.test_settings && <p role="alert"><strong>LOCAL TEST SETTINGS — fictional verification data; ranges and dates are not Facilities approved.</strong></p>}
    {queue?.evaluator_stale && <p role="alert">Evaluation is stale. These are unresolved issues from the last successful cycle; missing evidence has not recovered them.</p>}
    {queue?.bounds_status && <p>Temperature bounds: {queue.bounds_status}.</p>}
    <section className={styles.queue} aria-labelledby="queue-heading">
      <div className={styles.queueHeading}><h2 id="queue-heading">Review queue</h2>{queue?.live_monitoring && <p role="status">{rows.length} of {queue.issues.length} active issues</p>}</div>
      {!queue ? <RequestState result={result} retry={() => refresh(n => n + 1)} /> :
        !queue.live_monitoring ? <StatePanel title="Live monitoring unavailable" description={queue.reason || 'No completed floor-wide evaluation is available. Missing evidence is not evidence of normal conditions.'} /> : <>
          <div className={styles.filters} role="search" aria-label="Filter review queue">
            <div className={styles.searchField}><SearchInput id="issue-search" label="Search by room or sensor" value={search} onChange={e => setSearch(e.target.value)} /></div>
            <div className={styles.typeField}><FilterSelect id="issue-type" label="Issue type" value={type} onChange={e => setType(e.target.value)}
              options={[{value:'temperature',label:'Temperature'},{value:'availability',label:'Data availability'},{value:'connectivity',label:'Connectivity'}]} /></div>
            {(search || type !== 'all') && <Button onClick={() => {setSearch(''); setType('all');}}>Clear filters</Button>}
          </div>
          {rows.length ? <table className={live.table} aria-label="Review queue">
            <thead><tr>{['Issue','Room','Latest evidence'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{rows.map(i => {
              const active = !!selection && episodeKey(i) === episodeKey(selection);
              return <tr key={episodeKey(i)} data-selected={active} onClick={event => {
                opener.current = event.currentTarget.querySelector('button');
                setSelection(i);
              }}>
                <td><button className={live.issueButton} aria-haspopup="dialog" aria-expanded={active}
                  aria-label={`${i.issue}, ${i.severity}, Room ${i.room_id}, Sensor ${i.sensor_id}`}>
                  {i.issue}<Severity value={i.severity}/>
                </button></td>
                <td>Room {i.room_id}</td><td>{evidenceStatus(i, stale)}</td>
              </tr>;
            })}</tbody>
          </table> : <p role="status">{queue.issues.length ? 'No issues match these filters.' : 'No active issues from available evidence. See coverage below for checks that could not be evaluated.'}</p>}
        </>}
    </section>
    {queue?.checks && <section className={styles.queue} aria-labelledby="coverage-heading">
      <h2 id="coverage-heading">Coverage and unsupported checks</h2>
      <p>{queue.checks.length} mapped sixth-floor sensor histories evaluated, {queue.unresolved_mappings.length} unresolved mappings, {queue.excluded_floor5.length} floor-five histories excluded{queue.retired_sensors?.length ? ', '+queue.retired_sensors.length+' retired histories excluded' : ''}. Unsupported checks do not mean healthy conditions.</p>
      <details><summary>Inspect every mapped sensor and check</summary>
        <Table label="Rule coverage" columns={['Room / sensor','Mapping confidence','Reporting expectation','Connectivity evidence','Temperature bounds','Temperature deviation']}>
          {queue.checks.map(s => <tr key={s.sensor_id}><td>{s.room_id}<br />{s.sensor_name}</td><td>{s.mapping_confidence || 'Unknown'}<br />{s.mapping_status}</td><td>{s.expectation}<br />{s.reporting}</td><td>{s.connectivity}</td><td>{s.bounds}</td><td>{s.deviation}</td></tr>)}
        </Table>
      </details>
      <details><summary>Inspect unresolved mappings ({queue.unresolved_mappings.length})</summary>
        {queue.unresolved_mappings.length ? <Table label="Unresolved mappings" columns={['Sensor','Mapping status','Confidence']}>
          {queue.unresolved_mappings.map(s => <tr key={s.sensor_id}><td>{s.sensor_name}</td><td>{s.mapping_status || 'Unresolved'}</td><td>{s.mapping_confidence || 'Unknown'}</td></tr>)}
        </Table> : <p>No unresolved mappings in this inventory.</p>}
      </details>
    </section>}
    {active && selection && <LiveIssueDetails key={episodeKey(selection)} issue={selected || selection}
      listed={!!selected && queue.live_monitoring} status={panelStatus}
      close={close} openExplore={openExplore}/>}
  </section>;
}
