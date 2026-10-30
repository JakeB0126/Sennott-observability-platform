import { PriorityRow } from './PriorityRow.jsx';
import styles from './Priorities.module.css';

export function PrioritiesTable({ records, total, direction, onSort, asOf }) {
  return (
    <div className={styles.tableFrame}>
      <p className={styles.scrollHint}>Scroll the table horizontally to see readings and freshness →</p>
      <div className={styles.tableScroll} role="region" aria-label="Review queue table. Scroll horizontally on narrow screens." tabIndex={0}>
        <table className={styles.table}>
          <caption className="sr-only">Illustrative review queue. All measurement times are Eastern Time. Priority order is supplied by the mock data.</caption>
          <colgroup>{['priority', 'issue', 'location', 'reading', 'duration', 'freshness'].map(name => <col key={name} className={styles[`col_${name}`]} />)}</colgroup>
          <thead><tr>
            <th scope="col" aria-sort={direction === 'highest-first' ? 'descending' : 'ascending'}>
              <button type="button" onClick={onSort} className={styles.sortButton} aria-label={`Priority: ${direction === 'highest-first' ? 'highest' : 'lowest'} first. Reverse sort order`}>
                Priority <span aria-hidden="true">{direction === 'highest-first' ? '↓' : '↑'}</span>
              </button>
            </th>
            <th scope="col">Issue / next check</th><th scope="col">Location</th><th scope="col">Latest reading</th><th scope="col">Observed duration</th><th scope="col">Reading freshness</th>
          </tr></thead>
          <tbody>{records.map(record => <PriorityRow key={record.id} record={record} asOf={asOf} />)}</tbody>
        </table>
      </div>
      <div className={styles.tableFooter}>
        <p>{records.length === total ? `Showing all ${total} illustrative items` : `Showing ${records.length} of ${total} illustrative items`}</p>
        <p id="detail-unavailable">Issue Detail is not implemented yet</p>
      </div>
    </div>
  );
}
