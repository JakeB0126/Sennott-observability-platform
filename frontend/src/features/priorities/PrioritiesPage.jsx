import { useRef, useState } from 'react';
import { snapshot } from '../../mocks/priorities.js';
import { formatTime } from '../../utils/formatReadings.js';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { usePriorities } from './usePriorities.js';
import { defaultFilters, selectPriorities } from './prioritiesModel.js';
import { PrioritiesFilters } from './PrioritiesFilters.jsx';
import { PrioritiesTable } from './PrioritiesTable.jsx';
import styles from './Priorities.module.css';

export function PrioritiesPage() {
  const { status, records, retry, initialSearch } = usePriorities();
  const [filters, setFilters] = useState(() => ({ ...defaultFilters, search: initialSearch }));
  const [direction, setDirection] = useState('highest-first');
  const queue = useRef(null);
  const visibleRecords = selectPriorities(records, filters, direction);

  function clearFilters() {
    setFilters({ ...defaultFilters });
    setDirection('highest-first');
    // The Clear button disappears; return focus to a predictable surviving control.
    queue.current.querySelector('input[type="search"]').focus();
  }

  const count = status === 'ready'
    ? `${visibleRecords.length} illustrative ${visibleRecords.length === 1 ? 'item' : 'items'} · Draft priority order`
    : status === 'loading' ? 'Loading illustrative items…' : 'Queue unavailable';

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <div className={styles.introduction}><h1>Priorities</h1><p>See what needs attention, where it is happening, and what to check next.</p></div>
        <div className={styles.refresh} aria-label="Page refresh information for the illustrative snapshot">
          <p>Last successful refresh · <time dateTime={snapshot.lastSuccessfulRefreshAt}>{formatTime(snapshot.lastSuccessfulRefreshAt)}</time></p>
          <p>Planned refresh every 10 minutes</p>
          <p>Reading freshness is shown per sensor</p>
        </div>
      </div>
      <div className={styles.notice}>
        <strong>ILLUSTRATIVE DATA</strong>
        <p>Fictional rooms and readings. Rules and priority order await mentor review.</p>
        <time dateTime={snapshot.asOf} title="Fixed local mock snapshot · 22 October 2026">22 Oct · 10:42 AM ET</time>
      </div>
      <section className={styles.queue} aria-labelledby="queue-heading" ref={queue}>
        <div className={styles.queueHeading}><h2 id="queue-heading">Review queue</h2><p role="status" aria-live="polite" aria-atomic="true">{count}</p></div>
        <PrioritiesFilters filters={filters} onChange={setFilters} onClear={clearFilters} disabled={status !== 'ready'} />
        {status === 'loading' && <StatePanel eyebrow="Local mock data" title="Loading review queue…" description="Waiting for the illustrative snapshot. No conclusions can be drawn while readings are unavailable." />}
        {status === 'error' && <StatePanel role="alert" eyebrow="Snapshot unavailable" title="The review queue could not be loaded" description="Readings are unavailable. This does not mean there are no issues or that sensors are offline."><Button onClick={retry}>Try again</Button></StatePanel>}
        {status === 'ready' && records.length === 0 && <StatePanel eyebrow="Available readings" title="No qualifying issues" description="Available observations do not meet the draft examples. Missing coverage may still need review; this is not confirmation of normal conditions everywhere." />}
        {status === 'ready' && records.length > 0 && visibleRecords.length === 0 && <StatePanel eyebrow="Search and filters" title="No matching results" description="No illustrative items match this combination. Change the room, sensor, priority or issue type, or clear all filters."><Button onClick={clearFilters}>Clear all filters</Button></StatePanel>}
        {status === 'ready' && visibleRecords.length > 0 && <PrioritiesTable records={visibleRecords} total={records.length} direction={direction} onSort={() => setDirection(direction === 'highest-first' ? 'lowest-first' : 'highest-first')} asOf={snapshot.asOf} />}
      </section>
      <footer className={styles.caveats}>
        <div><h3>How to read duration</h3><p>Derived from stored observations. Conditions between samples are unconfirmed; gaps are never counted as continuous evidence.</p></div>
        <div><h3>Draft examples · Pending mentor review</h3><p>Temperature outside 70–74 °F for at least 30 min; humidity above 60% RH for at least 1 h. These illustrate the interface, not approved operational rules.</p></div>
      </footer>
      <p className={styles.mockNote}>Local mock snapshot · no live connection or automatic refresh. Reading ages are relative to the illustrative time above.</p>
    </div>
  );
}
