import { DetailDrawer, Fact, Severity } from './DetailDrawer.jsx';
import { appUrl } from '../../app/routes.js';
import { localDate, preciseStamp } from './pittsburghTime.js';
import styles from './LiveIssues.module.css';

const zone = 'America/New_York';
const time = new Intl.DateTimeFormat('en-US', {timeZone: zone, hour: 'numeric', minute: '2-digit'});
const date = new Intl.DateTimeFormat('en-US', {timeZone: zone, month: 'short', day: 'numeric', year: 'numeric'});
const hourBoundary = new Intl.DateTimeFormat('en-US', {
  timeZone: zone, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});
const degrees = value => Number.isFinite(value) ? `${Number(value.toFixed(3))}°F` : 'Unavailable';

function shortTime(value) {
  const day = new Date(value);
  const clock = time.format(day).replace('AM', 'a.m.').replace('PM', 'p.m.');
  return localDate(day) === localDate(Date.now()) ? clock : `${date.format(day)}, ${clock}`;
}

export function evidenceStatus(issue, stale) {
  if (!issue.evidence_at) return 'Current evidence is missing';
  const when = shortTime(issue.evidence_at);
  if (issue.evidence_gap) return 'Current evidence is missing (last evidence: ' + when + ')';
  if (stale) return 'Evidence may be stale (last evidence: ' + when + ')';
  switch (issue.issue) {
    case 'Sensor offline': return 'Confirmed at ' + when;
    case 'Temperature deviation': return 'Hour ending ' + when;
    case 'Not reporting': return 'Missing as of ' + when;
    default: return 'Measured at ' + when;
  }
}

function Reason({issue}) {
  if (issue.issue === 'Sensor offline') return <p>The collector explicitly returned Offline.</p>;
  if (issue.issue === 'Not reporting') return <p>A valid temperature was expected every 15 minutes. The reporting check found no fresh reading. The exact missed quarter is unavailable.</p>;
  if (issue.issue === 'Temperature deviation') {
    const end = Date.parse(issue.evidence_at);
    return <dl className={styles.facts}>
      <Fact label="Completed hour">{Number.isFinite(end) ? `${hourBoundary.format(end - 3600000)} to ${hourBoundary.format(end)}` : 'Unavailable'}</Fact>
      <Fact label="Measured">{degrees(issue.measured_f)}</Fact>
      <Fact label="Expected">{degrees(issue.expected_f)}</Fact>
      <Fact label="Measured minus expected">{issue.residual_f > 0 && '+'}{degrees(issue.residual_f)}</Fact>
    </dl>;
  }
  if (issue.issue === 'Temperature outside bounds') {
    // Existing persisted episodes carry their applicable limits in the evaluator's reason.
    const range = issue.reason?.match(/\brange (-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\s*°F/i);
    const low = range && Number(range[1]), high = range && Number(range[2]);
    const measured = issue.temperature_f;
    let departure = 'Unavailable';
    if (range && Number.isFinite(measured)) {
      if (measured > high) departure = degrees(measured - high) + ' above the upper limit';
      if (measured < low) departure = degrees(low - measured) + ' below the lower limit';
    }
    return <><dl className={styles.facts}>
      <Fact label="Measured">{degrees(measured)}</Fact>
      <Fact label="Applicable range">{range ? `${low}–${high}°F` : 'Unavailable'}</Fact>
      <Fact label="Outside the range">{departure}</Fact>
    </dl>{!range && issue.reason && <p>{issue.reason}</p>}</>;
  }
  return <p>{issue.reason || 'Supporting details unavailable.'}</p>;
}

export function LiveIssueDetails({issue, status, listed, close, openExplore}) {
  const sameReading = issue.issue === 'Temperature outside bounds' && issue.evidence_at &&
    preciseStamp(issue.last_reading) === preciseStamp(issue.evidence_at);
  const params = new URLSearchParams({room:issue.room_id});
  if (issue.sensor_id != null) params.set('sensor',issue.sensor_id);
  return <DetailDrawer title={issue.issue} badge={<Severity value={issue.severity}/>} closeLabel="Close issue details" close={close}>
    <p className={styles.room}>Room {issue.room_id}</p>
    <p className={styles.status} role="status">{status}</p>
    {listed && <section><h3>Why this was flagged</h3><Reason issue={issue}/>
        <dl className={`${styles.facts} ${styles.times}`}>
        <Fact label="Opened">{preciseStamp(issue.opened_at)}</Fact>
        <Fact label={sameReading ? 'Latest evidence and last valid reading' : 'Latest evidence'}>{preciseStamp(issue.evidence_at)}</Fact>
        {!sameReading && <Fact label="Last valid reading">{preciseStamp(issue.last_reading)}</Fact>}
      </dl></section>}
    <section><h3>Sensor</h3><dl className={styles.facts}>
      <Fact label="Name">{issue.sensor_name || 'Unavailable'}</Fact>
      <Fact label="ID">{issue.sensor_id ?? 'Unavailable'}</Fact>
    </dl></section>
    <a className={styles.explore} href={appUrl('/explore?'+params)} onClick={openExplore}>Open room in Explore</a>
  </DetailDrawer>;
}
