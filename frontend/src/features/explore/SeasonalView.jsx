import {useState} from 'react';
import {Button} from '../../components/ui/Button.jsx';
import {StatePanel} from '../../components/ui/StatePanel.jsx';
import {ExploreSelect,SensorPicker,Coverage,MethodDisclosure,ChartCard} from './ExploreControls.jsx';
import {EvidenceTable} from './EvidenceTable.jsx';
import {metricOptions,seriesColors} from './exploreModel.js';
import {seasonalPreset,seasonNames} from './seasonalModel.js';
import {useSeasonalAnalysis} from './useSeasonalAnalysis.js';
import {seasonalCalculations} from './source/seasonalCalculations.js';
import {profileChart,units,num} from './charts/reportCharts.js';
import {seasonalDetailCharts} from './charts/seasonalDetailCharts.js';
import {ReportChart} from './charts/ReportChart.jsx';
import styles from './Explore.module.css';
const dayOptions=[{value:'all',label:'Observed mix'},{value:'standard',label:'Standard 5:2 mix'},{value:'weekday',label:'Weekdays only'},{value:'weekend',label:'Weekends only'}];
export function SeasonalView({data,forcedState}){
 const {catalog}=data;
 const [selection,setSelection]=useState({...seasonalPreset,selected:forcedState==='empty'?[]:[...seasonalPreset.selected]}),[attempt,setAttempt]=useState(0);
 const result=useSeasonalAnalysis(catalog,selection,attempt);
 const change=(key,value)=>setSelection(old=>({...old,[key]:value,...(key==='metric'&&value!=='temperature_f'?{outdoor:'off'}:{})}));
 const select=(label,key,options)=><ExploreSelect label={label} value={selection[key]} onChange={e=>change(key,e.target.value)} options={options}/>;
 const cohort=catalog.cohorts[selection.rule][selection.pair].sensors;
 return <>
 <div className={styles.filters}>
 <SensorPicker browse={false} sensors={catalog.sensors} eligible={Object.keys(catalog.sensors)} selected={selection.selected} onChange={ids=>change('selected',ids)}/>
 {select('Measurement','metric',[...metricOptions,{value:'dew_point_f',label:'Calculated dew point · °F'}])}
 {select('Comparison','pair',[{value:'spring_summer',label:'Spring → summer 2025'},{value:'summer_winter',label:'Summer 2025 → winter 2025–26'},{value:'four_seasons',label:'Four-season available history'}])}
 {select('Coverage rule','rule',Object.entries(catalog.rules).map(([value,r])=>({value,label:r.label})))}
 {select('Weekday / weekend mix','days',dayOptions)}
 {select('Academic calendar','calendar',[{value:'all',label:'Include verified events'},{value:'regular',label:'Exclude recesses & closures'}])}
 {select('Flatline sensitivity','quality',[{value:'retained',label:'Retain candidate flatlines'},{value:'masked',label:'Mask candidate flatlines'}])}
 {select('Outdoor overlay','outdoor',[{value:'off',label:'Off · regional cache'},{value:'on',label:'On · partial regional cache',disabled:selection.metric!=='temperature_f'}])}
 </div>
 <div className={styles.selection}><p>{selection.selected.length} selected {selection.selected.length===1?'room':'rooms'} · full source coverage available</p><Button disabled={!cohort.length} onClick={()=>change('selected',[...cohort])}>Use verified {cohort.length}-room cohort</Button><Button onClick={()=>setSelection({...seasonalPreset,selected:[...seasonalPreset.selected]})}>Reset view</Button></div>
 <p className={styles.secondary}>The verified preset uses all dates with flatlines retained; current controls recheck its support. No verified four-season cohort passes. Four-season history still shows supported seasons and withholds the others.</p>
 {select('Seasonal evidence','section',[{value:'overview',label:'Timeline, profiles and estimates'},{value:'distributions',label:'Daily distributions by season'},{value:'sensitivity',label:'Threshold and flatline sensitivity'}])}
 {!selection.selected.length?<StatePanel title="Select a seasonal sensor to begin" description="All 11 source rooms are available. No room is substituted automatically."/>:!result?<StatePanel title="Preparing seasonal comparison…" description="Loading selected local summaries and applying the report’s existing comparison calculations. No raw observations or live data are requested."/>:result.error?<StatePanel role="alert" title="Seasonal output could not be loaded" description={result.error}><Button onClick={()=>setAttempt(n=>n+1)}>Try again</Button></StatePanel>:<SeasonalEvidence result={result} selection={selection} forcedState={forcedState}/>}
 </>;
}
function SeasonalEvidence({result,selection,forcedState}){
 const {source,sample,seasons,rows,sensitivity,flatline}=result,api=seasonalCalculations(source),unit=units[selection.metric],delta=selection.metric==='relative_humidity_pct'?'RH points':unit;
 const supported=sample.month.filter(m=>m.eligible).length,dates=sample.good.filter(Boolean).length,unavailable=forcedState==='insufficient';
 const charts=width=>seasonalDetailCharts(source,{...selection,outdoor:selection.outdoor==='on'},api,width);
 const weatherDates=sample.good.filter((v,d)=>v&&source.weather.outdoor_f.slice(d*24,d*24+24).every(Number.isFinite)).length;
 const estimates=<ChartCard title="Season estimates" subtitle="Equal weights for the three months; every selected room uses common dates."><EvidenceTable label="Season estimates" headers={['Room / sensor',...seasons.map(k=>`${seasonNames[k]} (${unit})`),...(seasons.length===2?[`Later − earlier (${delta})`,'Exploratory 95% interval']:[])]} rows={rows.map(r=>[source.sensors[r.id].name,...r.means.map(v=>!unavailable&&Number.isFinite(v)?num(v):'Withheld'),...(seasons.length===2?[!unavailable&&r.means.every(Number.isFinite)?num(r.means[1]-r.means[0]):'Unavailable',!unavailable&&r.interval?`${num(r.interval[0])} to ${num(r.interval[1])} ${delta}`:'Unavailable · support insufficient']:[])])}/><p>A missing month withholds its season. A contrast between these periods does not establish a recurring annual pattern or its cause. Intervals describe sampling variation, not sensor accuracy.</p></ChartCard>;
 return <>
 {selection.section==='overview'&&<>
 <ChartCard title={`${rows.length===1?`Room ${source.sensors[rows[0].id].room}`:'Selected rooms'} · Available daily history`} subtitle={`Mar 1, 2025–Feb 28, 2026 · ${dates} shared complete dates · daily means in ${unit}`}>
 <div className={styles.legend}>{selection.selected.map(id=><span key={id}><span style={{color:seriesColors[Object.keys(source.sensors).indexOf(id)%seriesColors.length]}}>━ </span>{source.sensors[id].name}</span>)}{selection.outdoor==='on'&&<span>┄ Regional outdoor estimate</span>}</div>
 <p className={styles.secondary}>Blue = student recess · amber = closure · purple = staff recess. Gaps remain unfilled.</p>
 <ReportChart label="Seasonal daily history chart" renderChart={width=>charts(width).timeline(sample)}/><p>Available dates remain visible in unsupported months. Day-mix controls apply to seasonal comparisons below; the timeline always shows all retained dates.</p>
 </ChartCard>
 {rows.map(r=><ChartCard key={r.id} title={`Typical day by season · ${source.sensors[r.id].name}`} subtitle="Equal month weights · every curve uses all 24 clock hours">{unavailable||!r.curves.length?<StatePanel title="Insufficient seasonal coverage" description="No supported season profile is drawn. Available daily history remains visible."/>:<><div className={styles.legend}>{r.curves.map(c=><span key={c.name}><span style={{color:c.color}}>━ </span>{c.name}</span>)}</div><ReportChart label={`${source.sensors[r.id].name} seasonal profile`} renderChart={width=>profileChart(r.curves,selection.metric,{width})}/></>}</ChartCard>)}
 {estimates}
 </>}
 {selection.section==='distributions'&&<>{rows.map(r=><ChartCard key={r.id} title={`Daily variation by season · ${source.sensors[r.id].name}`} subtitle="Dots = daily means · box = middle 50% · diamond = equal-month estimate">{unavailable?<StatePanel title="Insufficient seasonal coverage" description="Distributions are withheld, not replaced by zero."/>:<ReportChart label={`${source.sensors[r.id].name} seasonal distribution`} renderChart={width=>charts(width).distribution(sample,r.id,seasons)}/>}<p>Boxes describe actual daily variation, not statistical uncertainty. The diamond respects the selected calendar mix; standard 5:2 weighting does not replace the observed distribution.</p></ChartCard>)}{estimates}</>}
 {selection.section==='sensitivity'&&<ChartCard title="Threshold and flatline sensitivity" subtitle="Same selected rooms; coverage rules may change retained dates."><EvidenceTable label="Seasonal threshold sensitivity" headers={['Rule / sensor','Retained year dates',`Requested season estimates (${unit})`]} rows={sensitivity.map(r=>[`${r.label} · ${source.sensors[r.id].name}`,r.dates,unavailable?'Withheld':r.means.map(v=>num(v)).join(' → ')])}/><h3>Flatline values on identical masked-qualified dates</h3><EvidenceTable label="Identical-date flatline sensitivity" headers={['Sensor','Dates','Retained values','Masked values']} rows={flatline.map(r=>[source.sensors[r.id].name,r.dates,unavailable?'Withheld':`${r.retained.map(v=>num(v)).join(' → ')} ${unit}`,unavailable?'Withheld':`${r.masked.map(v=>num(v)).join(' → ')} ${unit}`])}/><p>Both value estimates use the masked-qualified date set. This separates value changes from lost-date effects.</p></ChartCard>}
 <Coverage warning={supported<12} title={`Coverage · ${supported} of 12 months support seasonal estimates`}><p>{sample.month.filter(m=>!m.eligible).map(m=>m.month).join(', ')||'No months'} fail for this exact selection. No different room, month or weaker rule is substituted.</p><p>Outdoor cache overlaps {weatherDates} retained dates. {source.weather.limitation} Regional weather is not an on-site sensor.</p></Coverage>
 <MethodDisclosure title="Monthly coverage, exact dates and methods">
 <EvidenceTable label="Monthly support" headers={['Month','Common / required / calendar dates','Weekdays / weekends','Minimum minute coverage','Estimate']} rows={sample.month.map(m=>[m.month,`${m.days} / ${m.minimum} / ${m.calendar}`,`${m.wd} / ${m.we}`,`${num(m.fraction*100)}%`,m.eligible?'Supported':'Withheld'])}/>
 <p>{sample.rule.hour}/60 valid minutes in every hour; all 24 hours required. Each month needs ≥{sample.rule.monthly*100}% of full calendar minute slots, ≥{sample.rule.days*100}% of calendar dates{sample.rule.floor?`, at least ${sample.rule.floor} dates`:''}, ≥12 weekdays and ≥4 weekend dates. Denominators include excluded dates. Compared rooms share dates and hours, not necessarily minute timestamps.</p>
 <p>Original report calculations run on prepared hourly summaries in a local worker. No raw data, cleaning, interpolation or resampling occurs. Equal day weights within month and equal month weights within season. Standard mix uses fixed 5:2 weekday/weekend weights within each month. Intervals use 1,200 deterministic calendar-week block resamples within months, at least four blocks per month and 1,000 valid draws. Month boundaries split blocks; dependence can persist beyond a week.</p>
 <p>America/New_York; March 9 and November 2, 2025 are excluded entirely. Calendar shading is context, not measured occupancy. Dew point was calculated from paired temperature and humidity before averaging; it is not an independent measurement. RH=0 has no finite dew-point result and separate support is used.</p>
 <details><summary>Exact retained timeline dates · {dates} dates / {dates*24} hours</summary><p>{source.dates.filter((_,i)=>sample.good[i]).join(', ')||'None'}</p>{selection.selected.map(id=>{const values=source.data[id][selection.quality][selection.metric==='dew_point_f'?'dew_minutes':'valid_minutes'];return <p key={id}>{source.sensors[id].name}: {sample.good.reduce((n,good,i)=>n+(good?values.slice(i*24,i*24+24).reduce((a,b)=>a+b,0):0),0).toLocaleString()} retained valid minute observations.</p>;})}</details>
 {seasons.map(k=>{const ms=sample.month.filter(m=>source.seasons[k].includes(m.month)),ok=ms.every(m=>m.eligible),indices=ok?api.daySelection(ms.flatMap(m=>m.kept),selection.days):[];return <details key={k}><summary>{seasonNames[k]} · {ok?`${indices.length} dates used`:'withheld: month support fails'}</summary><p>{indices.map(i=>source.dates[i]).join(', ')||'No complete-season estimate, distribution or profile.'}</p></details>;})}
 <p>Weather: cached Open-Meteo ERA5-Land, approximately 11 km grid near Sennott Square. Hour-start estimates are compared with indoor hourly means; daily outdoor points require 24 matching hours. <a href="https://open-meteo.com/en/docs/historical-weather-api">Source and attribution</a> · Copernicus via Open-Meteo, CC BY 4.0. Cache dates: {source.weather.provenance.map(p=>p.retrieved_at_utc.slice(0,10)).join(', ')}.</p>
 </MethodDisclosure>
 </>;
}
