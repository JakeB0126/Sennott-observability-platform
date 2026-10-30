import {seasonalCalculations} from './source/seasonalCalculations.js';
export const seasonalPreset={selected:['H5100_7448-ST_6104'],metric:'temperature_f',rule:'primary',pair:'spring_summer',days:'all',calendar:'all',quality:'retained',outdoor:'off',section:'overview'};
export const seasonNames={spring:'Spring 2025',summer:'Summer 2025',autumn:'Autumn 2025',winter:'Winter 2025–26'};
export const seasonColors={spring:'#0a625a',summer:'#86470b',autumn:'#7258a0',winter:'#247caf'};
export const pairSeasons={spring_summer:['spring','summer'],summer_winter:['summer','winter'],four_seasons:['spring','summer','autumn','winter']};
// The original report evaluates these functions when controls change. They use
// prepared hourly summaries only. The production UI runs this work in a worker.
export function calculateSeasonal(source,selection){
 const api=seasonalCalculations(source),sample=api.seasonalSample(selection),seasons=pairSeasons[selection.pair];
 const rows=selection.selected.map(id=>{
  const means=seasons.map(k=>api.seasonEstimate(sample,id,k));
  return {id,means,interval:seasons.length===2&&means.every(Number.isFinite)?api.contrastInterval(sample,id,seasons):null,curves:seasons.map((k,i)=>({name:seasonNames[k],color:seasonColors[k],values:Array.from({length:24},(_,h)=>api.seasonEstimate(sample,id,k,h)),support:`Equal month weights · ${selection.days} calendar mix`,mean:means[i]})).filter(c=>Number.isFinite(c.mean))};
 });
 const sensitivity=Object.keys(source.rules).flatMap(rule=>{
  const q=api.seasonalSample({...selection,rule});return selection.selected.map(id=>({label:source.rules[rule].label,id,dates:q.good.filter(Boolean).length,means:seasons.map(k=>api.seasonEstimate(q,id,k))}));
 });
 const masked=api.seasonalSample({...selection,quality:'masked'});
 const flatline=selection.selected.map(id=>({id,dates:masked.good.filter(Boolean).length,retained:seasons.map(k=>api.seasonEstimate(masked,id,k,null,'retained')),masked:seasons.map(k=>api.seasonEstimate(masked,id,k))}));
 return {sample,seasons,rows,sensitivity,flatline};
}
