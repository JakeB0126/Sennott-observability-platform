// Source seasonal timeline/distribution rendering; no alternative analysis.
import {domain,ticks,svgStart,txt,line,markTag,esc,num,units} from './reportCharts.js';
import {seriesColors} from '../exploreModel.js';

export function seasonalDetailCharts(SEASONAL,seasonState,api,width=1064){
const {daySelection,seasonEstimate,quantile}=api;
const average=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const seasonNames={spring:'Spring 2025',summer:'Summer 2025',autumn:'Autumn 2025',winter:'Winter 2025–26'};
const seasonColors={spring:'#0a625a',summer:'#86470b',autumn:'#7258a0',winter:'#247caf'};
const seasonColor=s=>seriesColors[Object.keys(SEASONAL.sensors).indexOf(s)%seriesColors.length];
function calendarBands(dates,x,top,height,left,right){
 if(!SEASONAL)return '';
 let html='';
 for(const e of SEASONAL.calendar.events){const indices=dates.map((d,i)=>d>=e.start&&d<=e.end?i:-1).filter(i=>i>=0);if(!indices.length)continue;
  const step=dates.length>1?Math.abs(x(1)-x(0)):10,a=Math.max(left,x(indices[0])-step/2),b=Math.min(right,x(indices[indices.length-1])+step/2);
  const fill=e.kind==='break'?'#dae6fa':e.kind==='closure'?'#f7e0bd':'#ece1f0';
  html+=`<rect class="calendar-band" x="${a}" y="${top}" width="${Math.max(1,b-a)}" height="${height}" fill="${fill}" fill-opacity=".52" ${e.kind!=='break'?`stroke="${e.kind==='closure'?'#a46c31':'#8c6994'}" stroke-opacity=".45" stroke-dasharray="${e.kind==='closure'?'2 2':'5 3'}"`:''}><title>${esc(e.label+' · '+e.start+' to '+e.end)}</title></rect>`;
 }return html;
}

function seasonTimeline(sample){
 const w=width,h=370,L=65,R=25,T=25,B=58,x=i=>L+i/364*(w-L-R);
 const series=sample.ids.map(s=>({name:SEASONAL.sensors[s].name,color:seasonColor(s),values:sample.daily[s]}));
 const weather=SEASONAL.dates.map((_,d)=>{const a=SEASONAL.weather.outdoor_f.slice(d*24,d*24+24);return sample.good[d]&&a.every(Number.isFinite)?average(a):null;});
 if(seasonState.outdoor&&sample.options.metric==='temperature_f')series.push({name:'Outdoor · partial ERA5-Land cache',color:'#354651',values:weather,dash:true});
 const [lo,hi]=domain(series.flatMap(s=>s.values)),y=v=>T+(hi-v)/(hi-lo)*(h-T-B);
 let out=svgStart('Available daily means, March 2025 through February 2026',w,h)+calendarBands(SEASONAL.dates,x,T,h-T-B,L,w-R);
 for(const t of ticks(lo,hi))out+=line(L,y(t),w-R,y(t))+txt(L-9,y(t)+4,num(t,1),'text-anchor="end"');
 for(const m of sample.month){const i=m.indices[0];out+=txt(x(i),h-B+23,m.month.slice(5)+'/'+m.month.slice(2,4),'text-anchor="middle"');}
 out+=txt(L,T-8,units[sample.options.metric]);
 for(const s of series){let path='';for(let i=0;i<365;i++){const v=s.values[i];if(Number.isFinite(v))path+=`${i&&Number.isFinite(s.values[i-1])?'L':'M'}${x(i)},${y(v)} `;}
  out+=`<path d="${path}" fill="none" stroke="${s.color}" stroke-width="${s.dash?2.5:1.6}" ${s.dash?'stroke-dasharray="7 4"':''}/>`;
 }
 for(let i=0;i<365;i++){const valid=series.filter(s=>Number.isFinite(s.values[i]));if(!valid.length)continue;
  const events=SEASONAL.calendar.events.filter(e=>SEASONAL.dates[i]>=e.start&&SEASONAL.dates[i]<=e.end).map(e=>e.label);
  out+=markTag('rect',`x="${x(i)-1.5}" y="${T}" width="3" height="${h-T-B}" fill="transparent"`,SEASONAL.dates[i]+' · 24 matching clock hours\n'+valid.map(s=>s.name+': '+num(s.values[i],2)+' '+units[sample.options.metric]).join('\n')+(events.length?'\n'+events.join('\n'):''));
 }
 return out+txt((L+w-R)/2,h-8,'Available dates only · missing dates break each line · Eastern Time','text-anchor="middle"')+'</svg>';
}
function distributionPlot(sample,sensor,seasons){
 const w=Math.max(680,width),h=350,L=65,R=20,T=28,B=66;
 const groups=seasons.map(s=>{const ms=sample.month.filter(m=>SEASONAL.seasons[s].includes(m.month));return {season:s,eligible:ms.every(m=>m.eligible),indices:daySelection(ms.flatMap(m=>m.kept),sample.options.days)};});
 const [lo,hi]=domain(groups.flatMap(g=>g.indices.map(i=>sample.daily[sensor][i]))),y=v=>T+(hi-v)/(hi-lo)*(h-T-B),x=j=>L+(j+.5)*(w-L-R)/groups.length;
 let html=svgStart('Distribution of qualifying daily means',w,h);
 for(const t of ticks(lo,hi))html+=line(L,y(t),w-R,y(t))+txt(L-9,y(t)+4,num(t,1),'text-anchor="end"');
 html+=txt(L,T-9,units[sample.options.metric]);
 groups.forEach((g,j)=>{html+=txt(x(j),h-B+24,seasonNames[g.season],'text-anchor="middle" font-size="12"');
  if(!g.eligible){html+=txt(x(j),T+85,'Month support fails','text-anchor="middle" font-size="12"');return;}
  const values=g.indices.map(i=>sample.daily[sensor][i]),q1=quantile(values,.25),q2=quantile(values,.5),q3=quantile(values,.75);
  html+=`<rect x="${x(j)-24}" y="${y(q3)}" width="48" height="${Math.max(1,y(q1)-y(q3))}" fill="${seasonColors[g.season]}" fill-opacity=".15" stroke="${seasonColors[g.season]}"/>`+line(x(j)-24,y(q2),x(j)+24,y(q2),seasonColors[g.season],'stroke-width="2"');
  g.indices.forEach((i,k)=>{const v=sample.daily[sensor][i],offset=((k*17)%31-15)*2.1;html+=markTag('circle',`cx="${x(j)+offset}" cy="${y(v)}" r="2.7" fill="${seasonColors[g.season]}" fill-opacity=".48"`,SEASONAL.dates[i]+': '+num(v,2)+' '+units[sample.options.metric]);});
  const value=seasonEstimate(sample,sensor,g.season);if(Number.isFinite(value))html+=markTag('path',`d="M${x(j)},${y(value)-7}l7,7l-7,7l-7,-7Z" fill="${seasonColors[g.season]}" stroke="white"`,seasonNames[g.season]+' · equal-month estimate: '+num(value,2)+' '+units[sample.options.metric]);
 });return html+txt((L+w-R)/2,h-8,'Dots: daily means · box: middle 50% · diamond: weighted season mean','text-anchor="middle" font-size="12"')+'</svg>';
}

return {timeline:seasonTimeline,distribution:distributionPlot};
}
