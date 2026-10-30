import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { readingLabels, freshnessLabels } from '../../utils/formatReadings.js';
import { priorityOptions, issueTypeOptions } from './prioritiesModel.js';
import styles from './Priorities.module.css';

export function PriorityRow({ record, asOf }) {
  const priority = priorityOptions.find(option => option.value === record.priority);
  const issueType = issueTypeOptions.find(option => option.value === record.type);
  const reading = readingLabels(record);
  const freshness = freshnessLabels(record, asOf);
  return (
    <tr>
      <td><StatusBadge tone={priority.tone}>{priority.label}</StatusBadge></td>
      <td>
        <button type="button" className={styles.issueTitle} aria-disabled="true" aria-describedby="detail-unavailable" title="Issue Detail is not implemented yet">
          {record.title} <span aria-hidden="true">→</span><span className="sr-only"> · {record.room}</span>
        </button>
        <span className={styles.secondary}>{issueType.label} · {record.nextCheck}</span>
      </td>
      <td><span>{record.room}</span><span className={styles.secondary}>{record.sensorId} · {record.connectionStatus}</span></td>
      <td><span className={styles.reading}>{reading.primary}</span><span className={styles.secondary}>{reading.secondary}</span></td>
      <td><span>{record.duration.label}</span><span className={styles.secondary}>{record.duration.context}</span></td>
      <td>
        <span className={record.readingState === 'stale' ? styles.stale : undefined}>{freshness.label}</span>
        <span className={styles.secondary}>{record.observedAt ? <time dateTime={record.observedAt}>{freshness.context}</time> : freshness.context}</span>
      </td>
    </tr>
  );
}
