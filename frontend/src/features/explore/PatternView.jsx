import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { ExploreSelect, SensorPicker, Coverage, ChartCard } from './ExploreControls.jsx';
import { EvidenceTable } from './EvidenceTable.jsx';
import { PatternEvidence } from './PatternEvidence.jsx';
import { dailyPreset, metricOptions, periods, seriesColors } from './exploreModel.js';
import { profileChart, names, units, num } from './charts/reportCharts.js';
import { patternCharts } from './charts/patternCharts.js';
import { ReportChart } from './charts/ReportChart.jsx';
import styles from './Explore.module.css';

export const effects=[{value:'daily_amplitude',label:'Daily swing'},{value:'weekday_minus_weekend',label:'Weekday − weekend'},{value:'working_minus_outside',label:'Working − outside'}];
const calendars=[{value:'main',label:'Include breaks / closures'},{value:'calendar_regular',label:'Exclude breaks / closures'}];
export function intervalText(stat,key,unit){return stat[key+'_weeks']>=4&&Number.isFinite(stat[key+'_low'])?`95% interval: ${num(stat[key+'_low'])} to ${num(stat[key+'_high'])} ${unit}`:stat[key+'_weeks']===0?'No qualifying weeks':'Fewer than 4 weeks; no interval';}
export function weeklyScale(data,selection){
 const values=selection.selected.flatMap(id=>{const q=data.series[selection.period][selection.calendar][id].metrics[selection.metric].weekly;return q.mean.flatMap((row,d)=>row.filter((v,h)=>q.dates[d][h]>=3&&Number.isFinite(v)).map(v=>selection.mode==='deviation'?v-q.baseline:v));});
 if(selection.mode==='deviation'){const max=Math.max(.1,...values.map(Math.abs));return [-max,max];}
 const scale=values.length?[Math.min(...values),Math.max(...values)]:[0,1];if(scale[0]===scale[1])scale[1]+=.1;return scale;
}
export function PatternView({data,view,forcedState}){
 const preset={...dailyPreset,mode:'absolute',effect:'daily_amplitude'};
 const [selection,setSelection]=useState({...preset,selected:forcedState==='empty'?[]:[...preset.selected]});
 const [notice,setNotice]=useState('');
 const repeat=view==='repeatability',ids=repeat?data.shared:selection.selected;
 const metric=selection.metric,unit=units[metric],delta=metric==='temperature_f'?'°F':'RH points';
 const record=id=>data.series[selection.period][selection.calendar][id];
 const color=id=>seriesColors[Object.keys(data.sensors).indexOf(id)%seriesColors.length];
 const state={analysis:selection.calendar,period:selection.period,effect:selection.effect,weeklyMode:selection.mode};
 const change=(key,value)=>{setSelection(old=>{const next={...old,[key]:value};if(key==='period'){next.selected=old.selected.filter(id=>data.cohorts[value].includes(id));setNotice(next.selected.length!==old.selected.length?'Some selected sensors are unavailable in this period and were removed. No replacement was selected.':'');}return next;});};
 const select=(label,key,options)=><ExploreSelect label={label} value={selection[key]} onChange={e=>change(key,e.target.value)} options={options}/>;
 const scale=view==='weekly'?weeklyScale(data,selection):null;
 const series=view==='weekend'?ids.flatMap(id=>['weekday','weekend'].map(group=>({name:data.sensors[id].name,color:color(id),values:record(id).metrics[metric].comparison[group],group,dash:group==='weekend',support:`${record(id).metrics[metric].statistics.weekday_minus_weekend_weeks} matching weeks; ${record(id).metrics[metric].comparison[group+'Days']} ${group} dates`}))):[];
 return <>
 <div className={styles.filters}>
 {!repeat&&<SensorPicker sensors={data.sensors} eligible={data.cohorts[selection.period]} selected={ids} onChange={value=>change('selected',value)}/>}
 {!repeat&&select('Historical period','period',periods)}
 {select('Measurement','metric',metricOptions)}{select('Calendar','calendar',calendars)}
 {view==='weekly'&&select('Color shows','mode',[{value:'absolute',label:'Actual values'},{value:'deviation',label:'Difference from sensor average'}])}
 {repeat&&select('Compare','effect',effects)}
 </div>
 <div className={styles.selection}><p>{repeat?'8 shared sensors · 7 rooms · 2025 versus 2026':`${ids.length} selected ${ids.length===1?'sensor':'sensors'} · ${periods.find(p=>p.value===selection.period).label}`}</p><Button onClick={()=>{setSelection({...preset,selected:[...preset.selected]});setNotice('');}}>Reset view</Button></div>
 {notice&&<Coverage title="Selection changed">{notice}</Coverage>}
 {!ids.length||forcedState==='empty'?<StatePanel title="Select a sensor to begin" description="No selected output. Missing observations are not filled."/>:forcedState==='insufficient'?<StatePanel title="Insufficient comparison support" description="Development evidence state: no qualifying comparison is drawn. Missing estimates are not zero."/>:<>
 {view==='weekly'&&<><Coverage title="How to read the color">{selection.mode==='deviation'?'Blue is below the sensor’s average; orange is above it.':'Darker color means a higher actual value.'} The scale is shared by all selected sensors. Gray means fewer than three contributing dates. Dashed boundaries mark assumed 09:00–17:00 hours.</Coverage>{ids.map(id=><ChartCard key={id} title={`${data.sensors[id].name} · ${names[metric]} by weekday and hour`} subtitle={selection.mode==='deviation'?`Difference from ${num(record(id).metrics[metric].weekly.baseline)} ${unit} sensor average`:`Actual values · ${unit} · America/New_York`}><ReportChart label={`${data.sensors[id].name} weekly heatmap`} renderChart={width=>patternCharts(data,state,width).heatmap(record(id).metrics[metric].weekly,metric,scale)}/><div className={styles.colorScale} aria-hidden="true" style={{background:`linear-gradient(90deg,${patternCharts(data,state).heatColor(scale[0],...scale,selection.mode==='deviation')},${selection.mode==='deviation'?'#f5f6f3,':''}${patternCharts(data,state).heatColor(scale[1],...scale,selection.mode==='deviation')})`}}/><div className={styles.legend}><span>Scale: {num(scale[0],1)} to {num(scale[1],1)} {selection.mode==='deviation'?delta:unit}</span><span>{selection.mode==='deviation'?'Zero = sensor average':'Shared across selected sensors'}</span></div></ChartCard>)}</>}
 {view==='weekend'&&<><ChartCard title={`${names[metric]} · Weekdays versus weekends`} subtitle="Solid = weekdays · dashed = weekends · matching calendar weeks"><div className={styles.legend}>{ids.map(id=><span key={id}><span style={{color:color(id)}}>━ </span>{data.sensors[id].name}</span>)}</div><ReportChart label="Weekday weekend profiles" renderChart={width=>profileChart(series,metric,{width})}/><p>Each eligible week has equal weight. Fewer than four weeks is descriptive only.</p></ChartCard><ChartCard title="Weekday − weekend"><EvidenceTable label="Weekday weekend effects" headers={['Sensor',`Difference (${delta})`,'Exploratory interval','Matching weeks']} rows={ids.map(id=>{const s=record(id).metrics[metric].statistics;return [data.sensors[id].name,num(s.weekday_minus_weekend),intervalText(s,'weekday_minus_weekend',delta),s.weekday_minus_weekend_weeks];})}/><p>Positive means higher on weekdays. A missing estimate is unavailable, not zero. Differences do not establish an occupancy effect.</p></ChartCard></>}
 {view==='working'&&ids.map(id=>{const q=record(id).metrics[metric],s=q.statistics;return <ChartCard key={id} title={`${data.sensors[id].name} · ${names[metric]}`} subtitle={`${q.working.pairedDays} paired weekdays across ${s.working_minus_outside_weeks} qualifying weeks`}><EvidenceTable label={`${data.sensors[id].name} working hours`} headers={['Assumed schedule',`Mean (${unit})`]} rows={[["Working · 09:00–17:00",num(q.working.working)],["Outside · remaining 16 hours",num(q.working.outside)]]}/>{s.working_minus_outside_weeks?<ReportChart label="Working minus outside interval" renderChart={width=>patternCharts(data,state,width).intervalChart(s.working_minus_outside,s.working_minus_outside_low,s.working_minus_outside_high,metric)}/>:<p>No qualifying weeks. At least three paired weekdays in one week are required.</p>}<p>{intervalText(s,'working_minus_outside',delta)}. Positive means higher during assumed working hours. The schedule does not establish attendance or equipment operation.</p></ChartCard>;})}
 {repeat&&<><ChartCard title={`${effects.find(e=>e.value===selection.effect).label} · ${names[metric]}`} subtitle="Horizontal = 2025 · vertical = 2026 · dashed line = equal estimates"><ReportChart label="Cross-period repeatability scatter" renderChart={width=>patternCharts(data,state,width).scatter(metric)}/><p>{selection.effect==='daily_amplitude'?'Daily swing is the highest minus lowest point of the average hourly profile, not the overall mean. These amplitudes have no uncertainty interval.':'Points have at least four qualifying weeks in both periods; crosses have limited support.'} Numbers match sensors below.</p></ChartCard><ChartCard title="Same sensors, two supported windows"><EvidenceTable label="Repeatability values" headers={['Sensor',`2025 (${delta})`,`2026 (${delta})`,'Support: 2025 / 2026']} rows={ids.map((id,i)=>{const a=data.series.primary[selection.calendar][id].metrics[metric].statistics,b=data.series.repeat[selection.calendar][id].metrics[metric].statistics,key=selection.effect==='daily_amplitude'?'complete_days':selection.effect+'_weeks';return [`${i+1} · ${data.sensors[id].name}`,num(a[selection.effect]),num(b[selection.effect]),`${a[key]} / ${b[key]} ${key==='complete_days'?'dates':'weeks'}`];})}/><p>Dates are not matched between years. Similar estimates do not prove equivalence or recurring seasonality. Weather, operating changes and differing supported dates remain possible explanations.</p></ChartCard></>}
 <PatternEvidence data={data} selection={selection} view={view}/>
 </>}
 </>;
}
