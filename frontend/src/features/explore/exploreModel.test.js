import {describe,expect,it} from 'vitest';
import thermal from '../../data/explore/thermal.json';
import catalog from '../../data/explore/seasonal/catalog.json';
import {dailyPreset,dailySeries,devExploreState} from './exploreModel.js';
import {seasonalPreset,calculateSeasonal} from './seasonalModel.js';
import {loadPatterns} from './patternLoader.js';
import {loadSeasonalRooms} from './seasonalLoader.js';
import {profileChart} from './charts/reportCharts.js';
import {thermalProfile} from './charts/thermalCharts.js';
import {seasonalDetailCharts} from './charts/seasonalDetailCharts.js';
import {seasonalCalculations} from './source/seasonalCalculations.js';
describe('historical outputs and adapters',()=>{
 it('matches Daily source values and calendar/metric changes',async()=>{
  const daily=await loadPatterns(),[first]=dailySeries(daily,dailyPreset);
  expect(first.values[0]).toBe(69.06126829);expect(first.record.days).toBe(41);expect(first.record.support.validMinutes).toBe(59026);
  const [regular]=dailySeries(daily,{...dailyPreset,calendar:'calendar_regular',metric:'relative_humidity_pct'});
  expect(regular.record.days).toBe(34);expect(regular.values).not.toEqual(first.values);expect(dailySeries(daily,{...dailyPreset,period:'repeat'})).toEqual([]);
 });
 it('retains source seasonal gaps, estimates, intervals and mix semantics',async()=>{
  const source=await loadSeasonalRooms(catalog,seasonalPreset.selected),r=calculateSeasonal(source,seasonalPreset);
  expect(r.sample.good.filter(Boolean)).toHaveLength(328);expect(r.sample.month.filter(m=>m.eligible)).toHaveLength(10);
  expect(r.rows[0].means[0]).toBeCloseTo(69.09,2);expect(r.rows[0].means[1]).toBeCloseTo(69.75,2);expect(r.rows[0].interval[0]).toBeCloseTo(.34,2);expect(r.rows[0].interval[1]).toBeCloseTo(.96,2);
  const alternate=calculateSeasonal(source,{...seasonalPreset,days:'weekend'});expect(alternate.sample.daily).toEqual(r.sample.daily);expect(alternate.rows[0].means).not.toEqual(r.rows[0].means);
  const four=calculateSeasonal(source,{...seasonalPreset,pair:'four_seasons'});expect(four.rows[0].means[2]).toBeNull();
  const svg=seasonalDetailCharts(source,seasonalPreset,seasonalCalculations(source)).timeline(r.sample);expect((svg.match(/<path d="([^"]*)"/)[1].match(/M/g)||[]).length).toBeGreaterThan(1);
 });
 it('keeps thermal cohort support and weights independent of display filters',()=>{
  expect(thermal.datasets.main36.hourCount).toBe(620);expect(thermal.datasets.matched32.hourCount).toBe(620);expect(thermal.datasets.long32.hourCount).toBe(918);
  expect(thermal.datasets.main36.clockCounts).toEqual(thermal.datasets.matched32.clockCounts);
  const d=thermal.datasets.main36,b=d.bases.observed;expect(b.zones.Blue.mean[0]).toBe(68.670238);expect(b.zones.Orange.rooms).toHaveLength(1);
  const all=thermalProfile(d,b,{metric:'temperature_f',zone:'all',colors:thermal.colors,basis:'observed'}),one=thermalProfile(d,b,{metric:'temperature_f',zone:'Blue',colors:thermal.colors,basis:'observed'});
  expect((all.match(/<path /g)||[]).length).toBe(6);expect((one.match(/<path /g)||[]).length).toBe(1);expect(one).toContain('33 matched dates');
 });
 it('breaks chart paths at missing values',()=>{
  const svg=profileChart([{name:'Synthetic gap test',color:'#000',values:[10,null,12],support:'Test only'}],'temperature_f'),path=svg.match(/<path d="([^"]*)"/)[1];expect((path.match(/M/g)||[]).length).toBe(2);expect(path).not.toContain('L');expect(svg).not.toContain('NaN');
 });
 it('gates every test scenario to development',()=>{for(const state of ['loading','error','empty','insufficient']){expect(devExploreState(`?exploreState=${state}`,true)).toBe(state);expect(devExploreState(`?exploreState=${state}`,false)).toBe('ready');}expect(devExploreState('?exploreState=unknown',true)).toBe('ready');});
});
