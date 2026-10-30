import { MethodDisclosure, Coverage } from './ExploreControls.jsx';
import { EvidenceTable } from './EvidenceTable.jsx';
import { num } from './charts/reportCharts.js';
export function PatternEvidence({data,selection,view='daily'}){
 const ids=view==='repeatability'?data.shared:selection.selected;
 const periods=view==='repeatability'?['primary','repeat']:[selection.period];
 const rows=periods.flatMap(period=>ids.map(id=>{
  const d=data.series[period][selection.calendar][id],s=d.metrics[selection.metric].statistics;
  return [data.sensors[id].name,period==='primary'?'2025':'2026',d.days,`${d.weekdays} / ${d.weekends}`,s.weekly_cv_weeks,`${d.breakDays} / ${d.closureDays}`];
 }));
 const checks=['daily','weekly'].includes(view)?ids.map(id=>{
  const stat=data.series[selection.period][selection.calendar][id].metrics[selection.metric].statistics;
  const gain=stat[view==='weekly'?'weekly_cv_gain':'daily_cv_gain'];
  return `${data.sensors[id].name}: ${Number.isFinite(gain)?`${num(gain*100,1)}% omitted-week error reduction`:'insufficient weeks for a shape check'}`;
 }):[];
 return <>{checks.length>0&&<Coverage title="Does this shape repeat across weeks?"><p>{checks.join(' · ')}.</p><p>{view==='weekly'?'Tests whether day of week adds information beyond hour of day.':'Compares a learned daily shape with a flat daily shape.'} Positive reduction means lower omitted-week error. Exploratory checks, not forecasts or causal tests.</p></Coverage>}
 <MethodDisclosure title="Sample support, exact dates and methods">
 <EvidenceTable label="Sensor sample support" headers={['Sensor','Period','Complete dates','Weekdays / weekends','Complete weeks','Break / closure dates']} rows={rows}/>
 <p>Each retained date has 24 hours with ≥54 joint-valid minutes. Sensors may use different dates; only Indoor versus outdoor explicitly intersects their dates. Calendar exclusion removes recesses and closures, not ordinary weekends. March 9, 2025 and March 8, 2026 are excluded. America/New_York uses date-specific EST/EDT offsets from the original report.</p>
 <p>Matched weekday/weekend weeks need ≥3 complete weekdays and ≥1 weekend date. Working-hour comparisons pair 09:00–17:00 with the other 16 hours on the same weekdays, with ≥3 dates per week. Weeks receive equal weight. The schedule is assumed, not measured occupancy. Exploratory intervals use 5,000 whole-week bootstrap draws; fewer than four weeks means no interval. Multiple comparisons are unadjusted.</p>
 {periods.flatMap(period=>ids.map(id=>{
 const key=view==='repeatability'?(selection.effect==='daily_amplitude'?'daily':selection.effect==='working_minus_outside'?'working':'comparison'):view==='weekend'?'comparison':view;
 const q=data.methodsSupport[period][selection.calendar][id][key];
 return q&&<details key={`${period}-${id}`}><summary>{data.sensors[id].name} · {period==='primary'?'2025':'2026'} · {q.dates.length} dates / {q.hours} hours</summary><p>{q.validMinutes.toLocaleString()} valid minute observations; minimum {q.minimumMinutesPerHour??'—'}/60 per hour.</p><p>{q.dates.join(', ')||'No qualifying dates.'}</p></details>;
 }))}
 <p>Historical prepared outputs; no interpolation, sensor cleaning or resampling occurs here. Coverage is completeness, not calibration. These observations do not establish HVAC, occupancy or causal effects.</p>
 </MethodDisclosure></>;
}
