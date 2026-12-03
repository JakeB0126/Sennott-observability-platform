import { DetailDrawer, Fact, Severity } from './DetailDrawer.jsx';
import { localDate, preciseStamp } from './pittsburghTime.js';
import detail from './LiveIssues.module.css';

const zone = 'America/New_York';
const date = new Intl.DateTimeFormat('en-US', {timeZone:zone, month:'short', day:'numeric', year:'numeric'});
const clock = new Intl.DateTimeFormat('en-US', {timeZone:zone, hour:'numeric', minute:'2-digit', timeZoneName:'short'});

export function visibleInterval(start, end) {
  const left = new Date(start), right = new Date(end);
  // Preserve sub-minute precision whenever an interval begins or ends at an actual poll.
  if ([start,end].some(value => !value || Number(value.match(/T\d{2}:\d{2}:([\d.]+)/)?.[1]) > 0)) {
    return preciseStamp(start) + ' to ' + preciseStamp(end);
  }
  const rightDate = localDate(left) === localDate(right) ? '' : date.format(right) + ', ';
  return date.format(left) + ', ' + clock.format(left) + ' to ' + rightDate + clock.format(right);
}

const temperature = n => Number.isFinite(n) ? Number(n.toFixed(3))+'°F' : 'Unavailable';

function Evidence({episode:e, bounds}) {
  if (e.rule === 'Temperature outside bounds') {
    let departure = 'Unavailable';
    if (Number.isFinite(e.measured) && Number.isFinite(e.high_f) && e.measured > e.high_f) {
      departure = temperature(e.measured-e.high_f)+' above the upper limit';
    } else if (Number.isFinite(e.measured) && Number.isFinite(e.low_f) && e.measured < e.low_f) {
      departure = temperature(e.low_f-e.measured)+' below the lower limit';
    }
    return <>
    <p>{bounds}</p><dl className={detail.facts}>
      <Fact label="Measured">{temperature(e.measured)}</Fact>
      <Fact label="Applicable limits">{e.low_f != null && e.high_f != null ? e.low_f+'–'+e.high_f+'°F' : 'Unavailable'}</Fact>
      <Fact label="Outside the range">{departure}</Fact>
    </dl></>;
  }
  if (e.rule === 'Temperature deviation') {
    const delta = Number.isFinite(e.measured) && Number.isFinite(e.estimated) ? e.measured-e.estimated : null;
    return <><p>The measured average differed from the model estimate by more than 1°F for the same completed hour.</p>
      <dl className={detail.facts}>
        <Fact label="Hour starting">{preciseStamp(e.latest_slot)}</Fact>
        <Fact label="Measured">{temperature(e.measured)}</Fact>
        <Fact label="Estimated">{temperature(e.estimated)}</Fact>
        <Fact label="Difference">{delta > 0 && '+'}{temperature(delta)}</Fact>
      </dl></>;
  }
  if (e.rule === 'Sensor offline') return <p>The archived collector response explicitly reported Offline.
    {e.legacy_poll_bucket && ' The archive retained the batch completion time. The individual device response time is unavailable.'}</p>;
  return <p>A reading was expected during this period. The reporting check found a missing or stale temperature.</p>;
}

export function ReplayEpisode({episode:e, bounds, close, pending, error}) {
  const offline = e?.rule === 'Sensor offline';
  const evidenceTime = offline ? (e.legacy_poll_bucket ? 'Batch completed' : 'Exact poll time') : 'Period ending';
  return <DetailDrawer title={e?.rule ?? 'Episode details'} badge={e && <Severity value={e.severity}/>}
    close={close} closeLabel="Close episode details">
    {!e ? <p role="status">{pending ? 'Loading the selected period…' : error ? 'Replay unavailable.' : 'No episode with this ID in the selected period.'}</p> :
      <><p className={detail.room}>Room {e.room_id}, sensor #{e.sensor_id}</p>
        <p className={detail.status}>{e.evidence_in_window ? 'Historical episode' : 'Earlier episode. No supporting evidence in this window.'}</p>
        <section><h3>Why this was flagged</h3><Evidence episode={e} bounds={bounds}/></section>
        <section><h3>Episode timeline</h3><dl className={detail.facts}>
          {e.known_start ? <Fact label="Known onset">{preciseStamp(e.first_slot)}</Fact> : <>
            <Fact label="Onset">Already in progress</Fact>
            <Fact label="First supporting evidence">{preciseStamp(e.first_slot)}</Fact></>}
          <Fact label="Visible interval">{visibleInterval(e.visible_start,e.visible_end)}</Fact>
          <Fact label={'Latest supporting evidence ('+evidenceTime.toLowerCase()+')'}>{preciseStamp(e.evidence_at)}</Fact>
          <Fact label="Evidence in range">{e.supported_slots} supporting {offline ? 'polls' : e.rule==='Temperature deviation' ? 'hours' : 'quarter-hour checks'}</Fact>
          <Fact label="Gaps">{e.has_gap ? 'Gap in evidence' : 'No gap flagged in the visible interval'}</Fact>
          <Fact label="Recovery">{e.recovery_slot ? 'Recovery observed. '+(e.rule==='Temperature deviation' ? 'Hour starting ' : e.rule==='Temperature outside bounds' ? 'Quarter starting ' : '')+preciseStamp(e.recovery_slot) : 'Recovery unverified'}</Fact>
        </dl></section></>}
  </DetailDrawer>;
}
