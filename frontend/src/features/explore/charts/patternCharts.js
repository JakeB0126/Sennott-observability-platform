// Chart geometry and encodings reused from the verified report; React owns controls.
import {domain,ticks,svgStart,txt,line,markTag,esc,num,names,units} from './reportCharts.js';
import {seriesColors} from '../exploreModel.js';
const deltaUnits={temperature_f:'°F',relative_humidity_pct:'RH points',dew_point_f:'°F'};
const signed=(v,d=2)=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(d):'—';
const hour=h=>String(h).padStart(2,'0')+':00';
const nword=(n,w)=>n+' '+w+(n===1?'':'s');
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const periodNames={primary:'Mar 1–Apr 16, 2025',repeat:'Feb 20–Apr 6, 2026'};

export function patternCharts(DATA,state,width=800){
const color=s=>seriesColors[Object.keys(DATA.sensors).indexOf(s)%seriesColors.length];
function mix(a,b,t){const aa=a.match(/\w\w/g).map(x=>parseInt(x,16)),bb=b.match(/\w\w/g).map(x=>parseInt(x,16));return '#'+aa.map((v,i)=>Math.round(v+(bb[i]-v)*t).toString(16).padStart(2,'0')).join('');}
function heatColor(value,lo,hi,diverging){let t=Math.max(0,Math.min(1,(value-lo)/(hi-lo||1)));return diverging?(t<.5?mix('286da1','f5f6f3',t*2):mix('f5f6f3','b65025',(t-.5)*2)):mix('edf5fa','126d83',t);}
function heatmap(data,metric,scale){
 const w=width,h=325,L=87,R=20,T=19,B=58,cw=(w-L-R)/24,ch=(h-T-B)/7,[lo,hi]=scale;
 const divergent=state.weeklyMode==='deviation';let html=svgStart(`${names[metric]}: weekday by hour; ${divergent?'difference from sensor mean':'actual values'}`,w,h);
 days.forEach((day,d)=>{html+=txt(L-10,T+(d+.5)*ch+4,day.slice(0,3),'text-anchor="end"');for(let hr=0;hr<24;hr++){let value=data.mean[d][hr],n=data.dates[d][hr];if(divergent&&Number.isFinite(value))value-=data.baseline;const valid=n>=3&&Number.isFinite(value);const unit=divergent?deltaUnits[metric]:units[metric];const tip=`${day}, ${hour(hr)}–${hour(hr===23?0:hr+1)}\n${valid?(divergent?'Difference from sensor average: ':'Mean: ')+(divergent?signed(value):num(value,2))+' '+unit:'Insufficient support — at least 3 dates required'}\n${nword(n,'date')} across ${nword(data.weeks[d][hr],'week')}\n${divergent?'Sensor average: '+num(data.baseline,2)+' '+units[metric]:''}`;html+=markTag('rect',`x="${L+hr*cw}" y="${T+d*ch}" width="${cw+.2}" height="${ch+.2}" fill="${valid?heatColor(value,lo,hi,divergent):'#cbd3d7'}" stroke="white" stroke-width=".6"`,tip);}});
 for(const hr of [0,6,12,18,23])html+=txt(L+(hr+.5)*cw,h-B+24,['Midnight','6 a.m.','Noon','6 p.m.','11 p.m.'][[0,6,12,18,23].indexOf(hr)],'text-anchor="middle" font-size="12"');
 for(const hr of [9,17])html+=line(L+hr*cw,T,L+hr*cw,T+7*ch,'#334c58','stroke-dasharray="4 3" stroke-width="1.5"');
 html+=txt(L+(w-L-R)/2,h-7,'Hour of day · dashed boundaries mark 9 a.m.–5 p.m.','text-anchor="middle" font-size="12"');return html+'</svg>';
}
function intervalChart(effect,low,high,metric){
 const w=width,h=125,L=60,R=25,T=37,B=40;const [lo,hi]=domain([effect,low,high],true);const x=v=>L+(v-lo)/(hi-lo)*(w-L-R);let html=svgStart(`Working minus outside: ${signed(effect)} ${deltaUnits[metric]}`,w,h);
 html+=line(L,T,w-R,T,'#c7d6dc','stroke-width="2"')+line(x(0),10,x(0),65,'#82969f','stroke-dasharray="4 3"');
 if(Number.isFinite(low)&&Number.isFinite(high))html+=line(x(low),T,x(high),T,'#006f75','stroke-width="4"')+line(x(low),T-6,x(low),T+6,'#006f75','stroke-width="2"')+line(x(high),T-6,x(high),T+6,'#006f75','stroke-width="2"');
 if(Number.isFinite(effect))html+=markTag('circle',`cx="${x(effect)}" cy="${T}" r="6" fill="#006f75"`,`Working minus outside: ${signed(effect)} ${deltaUnits[metric]}\n${Number.isFinite(low)?'Exploratory 95% interval: '+signed(low)+' to '+signed(high):'Fewer than 4 qualifying weeks; no interval'}`);
 for(const v of ticks(lo,hi))html+=txt(x(v),83,signed(v,1),'text-anchor="middle"');html+=txt((L+w-R)/2,115,`Working − outside (${deltaUnits[metric]}) · zero means equal averages`,'text-anchor="middle" font-size="12"');return html+'</svg>';
}
function scatter(metric){
 const w=width,h=450,L=73,R=27,T=24,B=76,pw=w-L-R,ph=h-T-B,ids=DATA.shared;
 const rows=ids.map((s,i)=>{const a=DATA.series.primary[state.analysis][s].metrics[metric].statistics,b=DATA.series.repeat[state.analysis][s].metrics[metric].statistics;return{s,i,x:a[state.effect],y:b[state.effect],na:state.effect==='daily_amplitude'?a.complete_days:a[state.effect+'_weeks'],nb:state.effect==='daily_amplitude'?b.complete_days:b[state.effect+'_weeks']};});
 const [lo,hi]=domain(rows.flatMap(r=>[r.x,r.y]),state.effect!=='daily_amplitude');const x=v=>L+(v-lo)/(hi-lo)*pw,y=v=>T+(hi-v)/(hi-lo)*ph;
 let html=svgStart(`${names[metric]} repeatability: 2025 on horizontal axis, 2026 on vertical axis`,w,h);
 for(const t of ticks(lo,hi)){html+=line(L,y(t),w-R,y(t))+line(x(t),T,x(t),h-B)+txt(L-10,y(t)+4,num(t,1),'text-anchor="end"')+txt(x(t),h-B+23,num(t,1),'text-anchor="middle"');}
 html+=line(x(lo),y(lo),x(hi),y(hi),'#557079','stroke-dasharray="6 5" stroke-width="1.8"');
 if(state.effect!=='daily_amplitude'){html+=line(x(0),T,x(0),h-B,'#8da2ab')+line(L,y(0),w-R,y(0),'#8da2ab');}
 const labels=[];
 for(const r of rows){if(!Number.isFinite(r.x)||!Number.isFinite(r.y))continue;let cx=x(r.x),cy=y(r.y);const enough=state.effect==='daily_amplitude'||Math.min(r.na,r.nb)>=4;
  const unit=deltaUnits[metric],nunit=state.effect==='daily_amplitude'?'dates':'weeks';const tip=`${DATA.sensors[r.s].name}\n2025: ${num(r.x,2)} ${unit} (${r.na} ${nunit})\n2026: ${num(r.y,2)} ${unit} (${r.nb} ${nunit})\n${enough?'Compare effect size and direction; similar estimates do not prove equivalence.':'Limited support: fewer than 4 weeks in at least one period.'}`;
  const body=enough?`<circle cx="${cx}" cy="${cy}" r="6" fill="${color(r.s)}"/>`:`<path d="M${cx-5},${cy-5} L${cx+5},${cy+5} M${cx-5},${cy+5} L${cx+5},${cy-5}" stroke="${color(r.s)}" stroke-width="3"/>`;
  html+=markTag('g','',tip,body+`<circle cx="${cx}" cy="${cy}" r="11" fill="transparent"/>`);
  let tx=Math.min(w-R-12,cx+12),ty=cy-9;while(labels.some(p=>Math.abs(p[0]-tx)<18&&Math.abs(p[1]-ty)<15))ty+=17;ty=Math.min(h-B-5,Math.max(T+12,ty));labels.push([tx,ty]);html+=line(cx+3,cy,tx-3,ty-3,'#b7c7cd')+txt(tx,ty,String(r.i+1),'font-weight="700" fill="#18333e"');
 }
 html+=txt(L+pw/2,h-28,`2025 estimate (${deltaUnits[metric]})`,'text-anchor="middle" font-size="14"')+txt(L+pw/2,h-7,periodNames.primary,'text-anchor="middle" font-size="12"')+`<text transform="translate(18,${T+ph/2}) rotate(-90)" text-anchor="middle" fill="#49626d" font-size="14">2026 estimate (${esc(deltaUnits[metric])})</text>`;return html+'</svg>';
}


return {heatmap,intervalChart,scatter,heatColor};
}
export function outdoorChart(rows,series,scale,events,width=1064){
const SEASONAL={calendar:{events}};
function calendarBands(dates,x,top,height,left,right){
 if(!SEASONAL)return '';
 let html='';
 for(const e of SEASONAL.calendar.events){const indices=dates.map((d,i)=>d>=e.start&&d<=e.end?i:-1).filter(i=>i>=0);if(!indices.length)continue;
  const step=dates.length>1?Math.abs(x(1)-x(0)):10,a=Math.max(left,x(indices[0])-step/2),b=Math.min(right,x(indices[indices.length-1])+step/2);
  const fill=e.kind==='break'?'#dae6fa':e.kind==='closure'?'#f7e0bd':'#ece1f0';
  html+=`<rect class="calendar-band" x="${a}" y="${top}" width="${Math.max(1,b-a)}" height="${height}" fill="${fill}" fill-opacity=".52" ${e.kind!=='break'?`stroke="${e.kind==='closure'?'#a46c31':'#8c6994'}" stroke-opacity=".45" stroke-dasharray="${e.kind==='closure'?'2 2':'5 3'}"`:''}><title>${esc(e.label+' · '+e.start+' to '+e.end)}</title></rect>`;
 }return html;
}

function weatherPlot(rows,series,scale){
 const height=400,L=65,R=24,T=22,B=68,pw=width-L-R,ph=height-T-B;
 const [lo,hi]=domain(series.flatMap(s=>s.values));
 const x=i=>L+(rows.length===1?pw/2:i/(rows.length-1)*pw),y=v=>T+(hi-v)/(hi-lo)*ph;
 let html=svgStart('Indoor and outdoor temperature on the same Fahrenheit scale',width,height);
 html+=calendarBands(rows.map(r=>r.label.slice(0,10)),x,T,ph,L,width-R);
 for(const t of ticks(lo,hi,6))html+=line(L,y(t),width-R,y(t))+txt(L-10,y(t)+5,num(t,0),'text-anchor="end"');
 html+=txt(L,T-5,'°F','font-weight="700"');
 let labels;if(scale==='daily'){const step=Math.max(1,Math.ceil(rows.length/7));labels=rows.map((_,i)=>i).filter(i=>i%step===0||i===rows.length-1);}else{labels=rows.map((r,i)=>r.label.endsWith('00:00')?i:-1).filter(i=>i>=0);}
 for(const i of labels){const date=rows[i].label.slice(0,10);html+=line(x(i),T,x(i),height-B,'#e7eef0')+txt(x(i),height-B+25,`${Number(date.slice(5,7))}/${Number(date.slice(8,10))}`,'text-anchor="middle"');}
 for(const s of series){let path='',open=false;for(let i=0;i<rows.length;i++){const v=s.values[i];if(!Number.isFinite(v)){open=false;continue;}path+=`${open?'L':'M'}${x(i).toFixed(2)},${y(v).toFixed(2)} `;open=true;}
  html+=`<path d="${path}" fill="none" stroke="${s.color}" stroke-width="${s.outdoor?2.5:2}" ${s.outdoor?'stroke-dasharray="8 5"':''}/>`;
  if(scale==='daily')for(let i=0;i<rows.length;i++)if(Number.isFinite(s.values[i]))html+=`<circle cx="${x(i)}" cy="${y(s.values[i])}" r="3" fill="${s.color}"/>`;
 }
 for(let i=0;i<rows.length;i++){const available=series.filter(s=>Number.isFinite(s.values[i]));if(!available.length)continue;
  const tip=rows[i].label+' · Eastern Time\n'+available.map(s=>`${s.name}: ${num(s.values[i],2)} °F`).join('\n')+'\n'+(scale==='daily'?'24 matching hours; equal hour weights':`Indoor: observed mean for this hour\nOutdoor: estimate at hour start\nUTC join: ${rows[i].utc}`);
  const dx=Math.max(3,pw/Math.max(1,rows.length-1));html+=markTag('rect',`x="${Math.max(L,x(i)-dx/2)}" y="${T}" width="${Math.min(dx,width-R-Math.max(L,x(i)-dx/2))}" height="${ph}" fill="transparent"`,tip,'');
 }
 html+=txt(L+pw/2,height-12,scale==='daily'?'Date · daily means of matching hours':'Date · hourly values · Eastern Time','text-anchor="middle" font-size="14"');
 return html+'</svg>';
}

return weatherPlot(rows,series,scale);
}
