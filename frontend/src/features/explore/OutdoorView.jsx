import {useEffect,useState} from 'react';
import {Button} from '../../components/ui/Button.jsx';
import {StatePanel} from '../../components/ui/StatePanel.jsx';
import {ExploreSelect,SensorPicker,Coverage,MethodDisclosure,ChartCard} from './ExploreControls.jsx';
import {EvidenceTable} from './EvidenceTable.jsx';
import {dailyPreset,periods,seriesColors} from './exploreModel.js';
import {loadOutdoor} from './patternLoader.js';
import {outdoorSelection} from './outdoorModel.js';
import {outdoorChart} from './charts/patternCharts.js';
import {ReportChart} from './charts/ReportChart.jsx';
import {num} from './charts/reportCharts.js';
import calendarEvents from '../../data/explore/calendar-events.json';
import styles from './Explore.module.css';
export function OutdoorView({data,forcedState}){
 const preset={...dailyPreset,scale:'daily',week:'0'};
 const [selection,setSelection]=useState({...preset,selected:forcedState==='empty'?[]:[...preset.selected]});
 const [loaded,setLoaded]=useState(null),[attempt,setAttempt]=useState(0),[notice,setNotice]=useState('');
 useEffect(()=>{let active=true;loadOutdoor(selection.period).then(value=>{if(active)setLoaded({period:selection.period,value});}).catch(()=>{if(active)setLoaded({period:selection.period,error:true});});return ()=>{active=false;};},[selection.period,attempt]);
 const w=loaded?.period===selection.period?loaded.value:null;
 const result=w?outdoorSelection(w,selection.selected,selection.calendar,selection.scale,Number(selection.week)):null;
 const series=result?.series.map((s,i)=>({...s,name:s.outdoor?'Outdoor · ERA5-Land':data.sensors[s.id].name,color:s.outdoor?'#354651':seriesColors[i%seriesColors.length]}));
 const change=(key,value)=>setSelection(old=>{const next={...old,[key]:value};if(key==='period'){next.week='0';next.selected=old.selected.filter(id=>data.cohorts[value].includes(id));setNotice(next.selected.length!==old.selected.length?'Unavailable sensors were removed for this period; no replacement was selected.':'');}return next;});
 const select=(label,key,options)=><ExploreSelect label={label} value={selection[key]} onChange={e=>change(key,e.target.value)} options={options}/>;
 return <><div className={styles.filters}>
 <SensorPicker sensors={data.sensors} eligible={data.cohorts[selection.period]} selected={selection.selected} onChange={ids=>change('selected',ids)}/>
 {select('Historical period','period',periods)}{select('Calendar','calendar',[{value:'main',label:'Include breaks / closures'},{value:'calendar_regular',label:'Exclude breaks / closures'}])}
 {select('Time detail','scale',[{value:'daily',label:'Daily means · full period'},{value:'hourly',label:'Hourly detail · one week'}])}
 {selection.scale==='hourly'&&w&&select('Weekly window','week',result.segments.map((s,i)=>({value:String(i),label:`${w.hours[s.start].slice(0,10)} to ${w.hours[s.end-1].slice(0,10)}`})))}
 </div><div className={styles.selection}><p>Temperature only · °F · America/New_York · {selection.selected.length} selected {selection.selected.length===1?'sensor':'sensors'}</p><Button onClick={()=>{setSelection({...preset,selected:[...preset.selected]});setNotice('');}}>Reset view</Button></div>
 {notice&&<Coverage title="Selection changed">{notice}</Coverage>}
 {loaded?.period===selection.period&&loaded.error?<StatePanel title="Outdoor history could not be loaded" description="Local prepared output is unavailable."><Button onClick={()=>{setLoaded(null);setAttempt(n=>n+1);}}>Try again</Button></StatePanel>:!w?<StatePanel title="Loading outdoor history…" description="Reading the saved local cache."/>:!selection.selected.length||forcedState==='empty'?<StatePanel title="Select a sensor for the outdoor comparison" description="Missing data is not filled."/>:forcedState==='insufficient'?<StatePanel title="No complete matching dates" description="Insufficient-coverage test state. Neither indoor nor outdoor gaps are filled."/>:<>
 <ChartCard title={selection.scale==='daily'?'Daily temperature through the period':'One week in hourly detail'} subtitle={`${series[0].values.filter(Number.isFinite).length} ${selection.scale==='daily'?'complete dates':'matching hours'} shown · same dates and hours across every selected sensor`}>
 <div className={styles.legend}>{series.map(s=><span key={s.id}><span style={{color:s.color}}>{s.outdoor?'┄ ':'━ '}</span>{s.name}</span>)}</div>
 <p className={styles.secondary}>Calendar shading: blue = student recess · amber = closure · purple = staff recess. Calendar context is not measured occupancy.</p>
 {series[0].values.some(Number.isFinite)?<ReportChart label="Indoor outdoor temperature timeline" renderChart={width=>outdoorChart(result.rows,series,selection.scale,calendarEvents,width)}/>:<StatePanel title="No complete matching dates in this window" description="Try another sensor or source weekly window. Missing observations are not zero."/>}
 <p>Gaps break lines. Indoor points average observed minutes; outdoor hourly points are estimates at hour start. Daily points average 24 paired hours.</p>
 </ChartCard>
 <Coverage title={`${result.hours/24} of ${w.hours.length/24} calendar dates match`}>{result.hours.toLocaleString()} paired hours across the full period ({num(100*result.hours/w.hours.length,1)}% of nominal calendar-hour slots). The denominator includes DST and calendar exclusions. Adding sensors can reduce overlap.</Coverage>
 <ChartCard title="Full-period matched comparison" subtitle="This table keeps the full-period denominator when the chart shows one week."><EvidenceTable label="Indoor outdoor matched sample" headers={['Series','Mean over matching hours','Hours / dates','Retained valid minutes']} rows={series.map(s=>[s.name,`${num(s.fullMean)} °F`,`${result.hours} / ${result.hours/24}`,s.outdoor?'Weather cache':s.validMinutes.toLocaleString()])}/></ChartCard>
 <MethodDisclosure title="Exact retained dates, time alignment and weather provenance"><p>{result.dates.join(', ')||'No retained dates.'}</p><p>Every retained date has 24 hours, each with ≥54 valid observed minutes for every selected sensor and available outdoor data. March 9, 2025 and March 8, 2026 are excluded. Hourly tooltips preserve the source UTC join and Eastern display time.</p><p>Regional Open-Meteo ERA5-Land (Copernicus), approximately 11 km grid near Sennott Square. This is not an on-site measurement. Cached {w.provenance.retrieved_at_utc.slice(0,10)}. <a href="https://open-meteo.com/en/docs/historical-weather-api">Weather source</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p><p>No fitted correlation or lag is claimed. Similar trends do not establish outdoor causation, occupancy or HVAC performance. The original cached data is reused without networking or interpolation.</p></MethodDisclosure>
 </>}
 </>;
}
