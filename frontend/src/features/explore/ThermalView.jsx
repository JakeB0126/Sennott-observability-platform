import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { ExploreSelect, Coverage, MethodDisclosure, ChartCard } from './ExploreControls.jsx';
import { metricOptions } from './exploreModel.js';
import { units, num } from './charts/reportCharts.js';
import { thermalProfile, thermalSupport } from './charts/thermalCharts.js';
import { ReportChart } from './charts/ReportChart.jsx';
import styles from './Explore.module.css';
import { ThermalDetails } from './ThermalDetails.jsx';
export const thermalPreset={dataset:'main36',metric:'temperature_f',basis:'observed',zone:'all',level:'room',section:'overview'};
export function ThermalView({data,forcedState}) {
  const [selection,setSelection]=useState({...thermalPreset});
  const d=data.datasets[selection.dataset],b=d.bases[selection.basis],m=selection.metric==='temperature_f'?0:1;
  const zones=selection.zone==='all'?data.zones:[selection.zone];
  const change=(key,value)=>setSelection(old=>({...old,[key]:value}));
  const select=(label,key,options)=><ExploreSelect label={label} value={selection[key]} onChange={e=>change(key,e.target.value)} options={options}/>;
  return <>
    <div className={styles.filters}>
      {select('Comparison cohort','dataset',[{value:'main36',label:'Main · 36 sensors / 34 rooms'},{value:'matched32',label:'Matched · 32 sensors / 30 rooms'},{value:'long32',label:'Longer · 32 sensors / 30 rooms'}])}
      {select('Measurement','metric',metricOptions)}
      {select('Minute basis','basis',[{value:'observed',label:'Observed minutes'},{value:'exact',label:'Exact shared minutes'}])}
      {select('Display zones','zone',[{value:'all',label:'All six zones'},...data.zones.map(z=>({value:z,label:z}))])}
    </div>
    <ExploreSelect label="Zone evidence" value={selection.section} onChange={e=>change('section',e.target.value)} options={[{value:'overview',label:'Profiles and support'},{value:'distributions',label:'Room / sensor distributions'},{value:'peers',label:'Within-zone peer comparison'},{value:'between',label:'Between-zone matrix'},{value:'sensitivity',label:'Membership and minute sensitivity'}]}/>
    <div className={styles.selection}><p>{d.start}–{d.end} · March 8 excluded · recorded calendar events included</p><Button onClick={()=>setSelection({...thermalPreset})}>Reset view</Button></div>
    {forcedState==='empty'||forcedState==='insufficient'?<StatePanel title={forcedState==='empty'?'No saved zone output':'Insufficient shared hours'} description="Development test fixture: matched zone results are unavailable. Missing observations are not zero, and zones are not compared on different hours."/>:<>
      {selection.section==='overview'&&<>
      <ChartCard title="Daily profiles on matched hours" subtitle={`${d.sensorCount} sensors · ${d.roomCount} rooms · ${d.hourCount} shared hours across ${d.dateCount} dates · ${d.completeDays} complete dates`}>
        <div className={styles.legend}>{zones.map(z=><span key={z}><span style={{color:data.colors[z]}} aria-hidden="true">━ </span>{z} · {b.zones[z].rooms.length} {b.zones[z].rooms.length===1?'room':'rooms'}</span>)}</div>
        <ReportChart label="Matched zone profiles" renderChart={width=>thermalProfile(d,b,{...selection,colors:data.colors,width})}/>
        <p>At each clock hour, every zone uses the same dates. Adjacent points may use different dates; this is an average profile, not a continuous day.</p>
        <p className={styles.secondary}>Matched dates contributing to each clock hour</p>
        <ReportChart label="Zone clock-hour support" renderChart={width=>thermalSupport(d,width)}/>
        <p className={styles.secondary}>Support ranges from {Math.min(...d.clockCounts)} to {Math.max(...d.clockCounts)} matched dates by clock hour. Summary estimates balance all 24 clock hours; extra nighttime data do not dominate.</p>
      </ChartCard>
      <ChartCard title="Zone membership and balanced means" subtitle="Room weights are equal within each zone; clock-hour weights are equal in the summary.">
        <div className={styles.tableScroll} role="region" aria-label="Zone membership table; scroll horizontally when needed" tabIndex={0}><table className={styles.dataTable} aria-label="Zone membership and balanced means"><thead><tr><th>Zone</th><th>Sensors / rooms</th><th>Shared hours</th><th>Balanced mean</th></tr></thead><tbody>{zones.map(z=><tr key={z}><td>{z}{z==='Orange'?' · one room':''}</td><td>{b.zones[z].sensors.length} / {b.zones[z].rooms.length}</td><td>{d.hourCount}</td><td>{num(b.zones[z].mean[m])} {units[selection.metric]}</td></tr>)}</tbody></table></div>
      </ChartCard>
      </>}
      <ThermalDetails data={data} selection={selection} change={change} section={selection.section}/>
      {zones.includes('Orange')&&<Coverage warning title="Orange has one mapped room">Within-zone peer comparison is unavailable for Orange. Source-clock timezone and historical placement remain assumptions; these differences do not identify an HVAC or occupancy cause.</Coverage>}
    </>}
    <MethodDisclosure title="Membership, coverage and calculation details"><p>Direct saved outputs from the report’s Thermal Zones analysis. Each sensor-hour has at least 54 unique observed valid minutes. Sensors are averaged within room, then rooms receive equal weight within zone. The summaries balance all 24 clock hours.</p><p>Main and Matched cohorts use the identical 620 hours and the same 36-sensor minute intersection. Longer uses 918 hours. Exact shared-minute sensitivity retains the same hours even if the intersection has fewer than 54 minutes. Minimum shared minutes for this cohort: {d.minimumSharedMinutes}.</p><p>Display-zone selection is a visual filter and never redefines the analysis cohort or shared support. March 8 (the clock-change date) is excluded. Pittsburgh source-clock timezone interpretation and applying room mappings to historical dates remain assumptions.</p><p>Mapped rooms in this display: {zones.map(z=>`${z}: ${b.zones[z].rooms.join(', ')}`).join(' · ')}.</p></MethodDisclosure>
  </>;
}
