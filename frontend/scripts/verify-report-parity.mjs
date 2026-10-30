// Compares migration assets and selected results to the complete original report.
// Read-only inputs; no report generator or sensor-data processing is invoked.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import process from 'node:process';
import console from 'node:console';
import {fileURLToPath} from 'node:url';
import {calculateSeasonal,seasonalPreset} from '../src/features/explore/seasonalModel.js';
import {outdoorSelection} from '../src/features/explore/outdoorModel.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),source=process.argv[2];
if(!source)throw new Error('Supply the verified complete report.');
const html=fs.readFileSync(source,'utf8'),sha=crypto.createHash('sha256').update(html).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(root,'src/data/explore',name+'.json')));
assert.equal(sha,read('provenance').sha256);
const DATA=JSON.parse(html.match(/<script id="report-data" type="application\/json">(.*?)<\/script>/s)[1]);
const thermal=JSON.parse(html.match(/<script id="thermal-zone-data" type="application\/json">(.*?)<\/script>/s)[1]);
const baseline=fs.readFileSync(path.resolve(path.dirname(source),'../verification/thermal_zones/seven_tab_baseline.html'),'utf8');
assert.equal(crypto.createHash('sha256').update(baseline).digest('hex'),'7f38ccca78f6d42fe563991ce9104e6358434359f2b6987803d9c2003cb1692f');
assert.equal(baseline.match(/<script id="report-data" type="application\/json">(.*?)<\/script>/s)[1],html.match(/<script id="report-data" type="application\/json">(.*?)<\/script>/s)[1]);
const equal=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
const checks=[];
for(const [period,analyses]of Object.entries(DATA.series))for(const [calendar,series]of Object.entries(analyses)){
 const fixture=read(`patterns/${period}-${calendar}`);equal(fixture.series,series);equal(fixture.support,DATA.methodsSupport[period][calendar]);
 checks.push({group:'D1–D2, W1–W3, C1–C2, H1, R1–R3',period,calendar,sensors:Object.keys(series).length,allPreparedValuesEqual:true});
}
const t=read('thermal');
for(const [id,d]of Object.entries(thermal.datasets)){
 const actual=t.datasets[id];for(const key of Object.keys(d))equal(actual[key],d[key]);
 checks.push({group:'T1–T7',cohort:id,bothBasesAndAllRoomsSensorsEqual:true,allQuantilesDeviationsProfilesSupportEqual:true});
}
const context=vm.createContext({DATA,names:{},units:{},deltaUnits:{},colors:[],console});
vm.runInContext(html.slice(html.indexOf('const SEASONAL=DATA.seasonal;'),html.indexOf('function calendarLegend()'))+'\n'+html.slice(html.indexOf('function seasonalSample('),html.indexOf('function seasonTimeline('))+'\nthis.api={seasonalSample,seasonEstimate,contrastInterval};',context);
const catalog=read('seasonal/catalog'),prepared={...catalog,data:{}};
for(const [id,sensor]of Object.entries(catalog.sensors)){prepared.data[id]=read(`seasonal/${sensor.room}`);equal(prepared.data[id],DATA.seasonal.data[id]);}
const ids=Object.keys(catalog.sensors);
const cases=ids.map(id=>({...seasonalPreset,selected:[id]}));
for(const [i,metric]of ['temperature_f','relative_humidity_pct','dew_point_f'].entries())for(const [j,days]of ['all','standard','weekday','weekend'].entries())cases.push({...seasonalPreset,selected:catalog.cohorts.primary.spring_summer.sensors,metric,days,rule:['primary','sensitivity','exploratory'][j%3],calendar:j%2?'regular':'all',quality:i%2?'masked':'retained',pair:j===3?'four_seasons':'summer_winter'});
cases.push({...seasonalPreset,selected:ids,pair:'four_seasons',rule:'exploratory',quality:'masked'});
for(const selection of cases){
 const actual=calculateSeasonal(prepared,selection),expected=context.api.seasonalSample(selection);equal(actual.sample,expected);
 for(const row of actual.rows){
  equal(row.means,actual.seasons.map(k=>context.api.seasonEstimate(expected,row.id,k)));
  for(const [index,k]of actual.seasons.entries())if(Number.isFinite(row.means[index]))equal(row.curves.find(c=>c.name===({spring:'Spring 2025',summer:'Summer 2025',autumn:'Autumn 2025',winter:'Winter 2025–26'})[k]).values,Array.from({length:24},(_,h)=>context.api.seasonEstimate(expected,row.id,k,h)));
  if(actual.seasons.length===2&&row.means.every(Number.isFinite))equal(row.interval,context.api.contrastInterval(expected,row.id,actual.seasons));
 }
 for(const rule of Object.keys(catalog.rules)){const q=context.api.seasonalSample({...selection,rule});for(const id of selection.selected)equal(actual.sensitivity.find(r=>r.id===id&&r.label===catalog.rules[rule].label).means,actual.seasons.map(k=>context.api.seasonEstimate(q,id,k)));}
 const masked=context.api.seasonalSample({...selection,quality:'masked'});for(const row of actual.flatline){equal(row.retained,actual.seasons.map(k=>context.api.seasonEstimate(masked,row.id,k,null,'retained')));equal(row.masked,actual.seasons.map(k=>context.api.seasonEstimate(masked,row.id,k)));}
 checks.push({group:'S1–S6',rooms:selection.selected.map(id=>catalog.sensors[id].room),metric:selection.metric,rule:selection.rule,days:selection.days,calendar:selection.calendar,quality:selection.quality,pair:selection.pair,retainedDates:actual.sample.good.filter(Boolean).length,samplesProfilesEstimatesIntervalsAndSensitivityEqual:true});
}
const weatherFunctions=html.slice(html.indexOf('function weatherMatched('),html.indexOf('function weatherPlot('));
const weatherRenderer=html.slice(html.indexOf('function renderWeather('),html.indexOf('// Figure links'));
for(const period of ['primary','repeat'])for(const calendar of ['main','calendar_regular'])for(const selected of [[DATA.cohorts[period][0]],DATA.cohorts[period]])for(const scale of ['daily','hourly']){
 const w=read(`weather/${period}`);equal(w,DATA.weather.periods[period]);
 const state={period,analysis:calendar,selected,weatherScale:scale,weatherWeek:2};
 const ctx=vm.createContext({DATA,state,console,Number,Math,mean:a=>{a=a.filter(Number.isFinite);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;},intro:()=>'',empty:()=>'',calendarLegend:()=>'',legend:()=>'',color:()=>'',esc:String,num:(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—',weatherPlot:(rows,series)=>{ctx.drawn={rows,series};return '';}});
 vm.runInContext(weatherFunctions+'\n'+weatherRenderer+'\nthis.mask=weatherMatched().mask;this.rendered=renderWeather();',ctx);
 const actual=outdoorSelection(w,selected,calendar,scale,2);equal(actual.mask,ctx.mask);
 if(ctx.drawn){equal(actual.rows,ctx.drawn.rows);equal(actual.series.map(s=>s.values),ctx.drawn.series.map(s=>s.values));}
 for(const s of actual.series)if(Number.isFinite(s.fullMean))assert.ok(ctx.rendered.includes(s.fullMean.toFixed(2)+' °F'));
 checks.push({group:'O1–O3',period,calendar,sensors:selected.length,scale,matchedHours:actual.hours,maskTimelineAndFullPeriodMeanEqual:true});
}
const evidence={checkedAt:new Date().toISOString(),sourceSha256:sha,sevenViewBaselinePreserved:true,patternSensors:26,seasonalRooms:ids.length,checks,limitations:'Representative control combinations plus exact comparison of every bundled prepared value. Does not claim exhaustive browser coverage of all selection combinations.'};
fs.mkdirSync(path.join(root,'verification'),{recursive:true});fs.writeFileSync(path.join(root,'verification/report-parity.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(`PASS: ${checks.length} report parity cases; all prepared pattern, seasonal and thermal values match the original. No source files modified.`);
