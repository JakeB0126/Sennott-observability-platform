import {describe,it,expect} from 'vitest';
import {loadPatterns} from './patternLoader.js';
import {patternCharts} from './charts/patternCharts.js';
import {weeklyScale} from './PatternView.jsx';
// Values read from the original seven-tab report, not generated from adapters.
const room='H5100_7448-ST_6104';
describe('report migration numerical contract',()=>{
 it('preserves all pattern cohorts and representative source values in both calendars',async()=>{
  const data=await loadPatterns();
  expect(data.cohorts.primary).toHaveLength(17);expect(data.cohorts.repeat).toHaveLength(17);expect(data.shared).toHaveLength(8);
  const a=data.series.primary.main[room].metrics.temperature_f,b=data.series.primary.calendar_regular[room].metrics.temperature_f;
  expect(a.weekly.mean[0][0]).toBe(68.834);expect(a.weekly.dates[0][0]).toBe(7);expect(b.weekly.mean[0][0]).toBe(69.0205);
  expect(a.comparison.weekday[0]).toBe(69.16055);expect(b.comparison.weekend[0]).toBe(69.0962);
  expect(a.working.working).toBe(69.3517732);expect(a.statistics.working_minus_outside_low).toBe(-.03050405);expect(b.statistics.working_minus_outside).toBe(.17272882);
  expect(data.series.repeat.main[data.shared[0]].metrics.temperature_f.statistics.daily_amplitude).toBe(2.31921429);
 });
 it('shares heatmap scales and withholds low-support cells, not zero',async()=>{
  const data=await loadPatterns(),selection={period:'primary',calendar:'main',metric:'temperature_f',mode:'deviation',selected:data.cohorts.primary};
  const scale=weeklyScale(data,selection);expect(scale[0]).toBe(-scale[1]);
  const q=structuredClone(data.series.primary.main[room].metrics.temperature_f.weekly);q.dates[0][0]=2;
  const svg=patternCharts(data,{weeklyMode:'deviation'}).heatmap(q,'temperature_f',scale);
  expect(svg).toContain('Insufficient support');expect(svg).toContain('#cbd3d7');
 });
});

import thermal from '../../data/explore/thermal.json';
import seasonalCatalog from '../../data/explore/seasonal/catalog.json';
import weather from '../../data/explore/weather/primary.json';
import {outdoorSelection} from './outdoorModel.js';
import {outdoorChart} from './charts/patternCharts.js';
import {thermalDetailCharts} from './charts/thermalDetailCharts.js';
import {loadSeasonalRooms} from './seasonalLoader.js';
import {calculateSeasonal,seasonalPreset} from './seasonalModel.js';
import {seasonalCalculations} from './source/seasonalCalculations.js';
import {seasonalDetailCharts} from './charts/seasonalDetailCharts.js';
describe('complete historical coverage and missing-data contracts',()=>{
 it('keeps outdoor masks complete and summary denominators stable under weekly zoom',()=>{
  const ids=Object.keys(weather.sensors),a=outdoorSelection(weather,[room],'main'),b=outdoorSelection(weather,[room],'main','hourly',2),all=outdoorSelection(weather,ids,'calendar_regular');
  expect(b.hours).toBe(a.hours);expect(b.series.map(s=>s.fullMean)).toEqual(a.series.map(s=>s.fullMean));expect(b.rows.length).toBe(168);expect(all.hours).toBeLessThanOrEqual(a.hours);
  for(let i=0;i<all.mask.length;i+=24)expect([0,24]).toContain(all.mask.slice(i,i+24).filter(Boolean).length);
  const missing=structuredClone(weather);missing.outdoor[0]=null;const q=outdoorSelection(missing,[room],'main');expect(q.mask.slice(0,24)).toEqual(Array(24).fill(false));expect(q.series[0].values[0]).toBeNull();
  const svg=outdoorChart(a.rows,a.series.map(s=>({...s,name:s.id,color:'#000'})),'daily',[],800);expect(svg).not.toContain('NaN');expect(svg.match(/<path d="([^"]*)"/)[1].split('M').length).toBeGreaterThan(2);
 });
 it('shows saved thermal quantiles, peer gaps and the matched difference matrix',()=>{
  const d=thermal.datasets.main36,b=d.bases.observed,selection={metric:'temperature_f',basis:'observed',zone:'all',level:'room'};
  expect(b.rooms['6139'].deviation.mean[0]).toBeCloseTo(4.77,2);
  const chart=thermalDetailCharts(thermal,selection);
  expect(chart.boxes(d,b)).toContain('10th / 25th / median / 75th / 90th');
  expect(chart.boxes(d,b,true)).toContain('One room · no peer comparison');
  expect(thermalDetailCharts(thermal,{...selection,zone:'Orange'}).boxes(d,b,true)).toContain('unavailable');
  expect(chart.between(d,b)).toContain('Blue minus Orange: -1.54 °F');
  expect(thermalDetailCharts(thermal,{...selection,level:'sensor'}).boxes(d,b)).toContain('Sensor detail only');
 });
 it('loads every seasonal room and evaluates custom cohorts without substitution',async()=>{
  const ids=Object.keys(seasonalCatalog.sensors),source=await loadSeasonalRooms(seasonalCatalog,ids);expect(Object.keys(source.data)).toHaveLength(11);
  const selected=seasonalCatalog.cohorts.primary.spring_summer.sensors,r=calculateSeasonal(source,{...seasonalPreset,selected});expect(r.rows).toHaveLength(5);expect(r.sample.good.filter(Boolean)).toHaveLength(313);
  expect(r.rows.find(row=>row.id==='H5100_3310-Panos_lab').means[1]).toBeCloseTo(75.88339326309067,10);
  const four=calculateSeasonal(source,{...seasonalPreset,selected:ids,pair:'four_seasons'});expect(four.rows.every(row=>row.means.some(v=>v===null))).toBe(true);expect(four.sample.ids).toEqual(ids);
  const charts=seasonalDetailCharts(source,seasonalPreset,seasonalCalculations(source));expect(charts.distribution(r.sample,selected[0],['spring','summer'])).toContain('equal-month estimate: 75.88 °F');
 });
});
