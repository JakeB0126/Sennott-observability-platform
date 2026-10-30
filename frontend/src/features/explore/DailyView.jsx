import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { ExploreSelect, SensorPicker, Coverage, MethodDisclosure, ChartCard } from './ExploreControls.jsx';
import { dailyPreset, dailySeries, metricOptions, periods } from './exploreModel.js';
import { profileChart, names } from './charts/reportCharts.js';
import { ReportChart } from './charts/ReportChart.jsx';
import styles from './Explore.module.css';
import { PatternEvidence } from './PatternEvidence.jsx';

export function DailyView({ data, forcedState }) {
  const [selection, setSelection] = useState(() => ({ ...dailyPreset, selected: forcedState === 'empty' ? [] : [...dailyPreset.selected] }));
  const [notice, setNotice] = useState('');
  const series = dailySeries(data, selection);
  function change(key, value) {
    const next = { ...selection, [key]: value };
    if (key === 'period') {
      next.selected = selection.selected.filter(id => data.cohorts[value].includes(id));
      setNotice(next.selected.length !== selection.selected.length ? 'Some selected sensors are not in this period’s source cohort and were removed. Choose an eligible sensor; no replacement was selected.' : '');
    }
    setSelection(next);
  }
  const period = periods.find(p => p.value === selection.period).label;
  const single = series.length === 1 ? series[0] : null;
  return <>
    <div className={styles.filters}>
      <SensorPicker sensors={data.sensors} eligible={data.cohorts[selection.period]} selected={selection.selected} onChange={value => change('selected', value)} />
      <ExploreSelect label="Historical period" value={selection.period} onChange={e => change('period', e.target.value)} options={periods} />
      <ExploreSelect label="Measurement" value={selection.metric} onChange={e => change('metric', e.target.value)} options={metricOptions} />
      <ExploreSelect label="Calendar" value={selection.calendar} onChange={e => change('calendar', e.target.value)} options={[{ value: 'main', label: 'Include breaks / closures' }, { value: 'calendar_regular', label: 'Exclude breaks / closures' }]} />
    </div>
    <div className={styles.selection}><p>{series.length} selected {series.length === 1 ? 'sensor' : 'sensors'} · {single ? single.id : 'Source cohort selection'} · {selection.calendar === 'main' ? 'calendar events included' : 'recesses and closures excluded'}</p><Button onClick={() => { setSelection({ ...dailyPreset, selected: [...dailyPreset.selected] }); setNotice(''); }}>Reset view</Button></div>
    {notice && <Coverage title="Selection changed">{notice}</Coverage>}
    {!series.length ? <StatePanel title="Select a sensor to begin" description="No sensor is selected. Choose an eligible room above. Missing observations are not filled." /> : forcedState === 'insufficient' ? <StatePanel title="Insufficient complete dates" description="Development test fixture: no qualifying complete dates. The source profile is withheld, not replaced by zero." /> : <>
      <ChartCard title={`${single ? `Room ${data.sensors[single.id].room}` : 'Selected rooms'} · Typical ${names[selection.metric].toLowerCase()} by hour`} subtitle={`${period} · ${single ? `${single.record.days} complete dates · ` : ''}America/New_York`}>
        <div className={styles.legend}>{series.map(s => <span key={s.id}><span style={{ color: s.color }} aria-hidden="true">● </span>{single ? `Mean ${names[selection.metric].toLowerCase()}` : s.name}</span>)}{single && <span>▰ Middle 50% of daily values</span>}</div>
        <ReportChart label="Daily profile chart" renderChart={width => profileChart(series, selection.metric, { band: !!single, width, range: single?.id === dailyPreset.selected[0] && selection.metric === 'temperature_f' && selection.period === 'primary' && selection.calendar === 'main' ? [67, 72] : null })} />
        <p>The line shows the average at each clock hour across usable dates. {single ? 'The band shows day-to-day variation; it is not a confidence interval.' : 'Each curve uses that sensor’s complete dates; dates may differ between sensors. Variation bands are hidden for comparisons.'}</p>
      </ChartCard>
      <Coverage title={single ? `Coverage · ${single.record.days} of ${selection.period === 'primary' ? 47 : 46} dates retained` : 'Coverage · complete dates vary by sensor'}>
        {series.map(s => <p key={s.id}>{!single && `${s.name}: `}{s.record.support.hours.toLocaleString()} qualifying hours · {s.record.support.validMinutes.toLocaleString()} observed valid minutes · {s.record.days} complete dates.</p>)}
        <p>Every retained date has 24 hours with at least 54 valid minutes each. Missing dates are excluded, never replaced with zero.</p>
      </Coverage>
    </>}
    {data.methodsSupport && series.length > 0 && <PatternEvidence data={data} selection={selection} />}
    <MethodDisclosure><p>Saved means and 25th/75th percentiles from the original Daily analysis. Each clock-hour mean gives equal weight to retained complete dates. These are aggregated patterns, not a continuous timeline or a particular day. Date membership is sensor-specific.</p><p>Calendar exclusion removes the union of academic recess and university closure dates; other weekends remain. Working hours are an assumed schedule, not measured occupancy.</p><p>Historical one-minute exports; planned ten-minute polling does not change these source calculations.</p></MethodDisclosure>
  </>;
}
