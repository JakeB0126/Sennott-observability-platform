// Original report distribution and difference-matrix renderers, with responsive width.
import {domain,ticks,svgStart,txt,line,markTag,num,names,units} from './reportCharts.js';
const deltaUnits={temperature_f:'°F',relative_humidity_pct:'RH points',dew_point_f:'°F'};
const signed=(v,d=2)=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(d):'—';

// Text color is a presentation-only accessibility adjustment to the original matrix.
const contrastText=hex=>{const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];return 1.05/(luminance+.05)>=4.5?'#ffffff':'#000000';};
export function thermalDetailCharts(THERMAL,tzState,width=800){
const tzIndex=()=>tzState.metric==='temperature_f'?0:1;
const tzUnit=()=>units[tzState.metric];
const tzDelta=()=>deltaUnits[tzState.metric];
const tzZoneList=()=>tzState.zone==='all'?THERMAL.zones:[tzState.zone];

function mix(a,b,t){const aa=a.match(/\w\w/g).map(x=>parseInt(x,16)),bb=b.match(/\w\w/g).map(x=>parseInt(x,16));return '#'+aa.map((v,i)=>Math.round(v+(bb[i]-v)*t).toString(16).padStart(2,'0')).join('');}
function heatColor(value,lo,hi,diverging){let t=Math.max(0,Math.min(1,(value-lo)/(hi-lo||1)));return diverging?(t<.5?mix('286da1','f5f6f3',t*2):mix('f5f6f3','b65025',(t-.5)*2)):mix('edf5fa','126d83',t);}
function tzBoxes(d,b,deviation=false){
 const m=tzIndex(),sensorLevel=!deviation&&tzState.level==='sensor';let rows=[];
 for(const z of tzZoneList()){
  rows.push({group:z});
  for(const r of d.rooms.filter(r=>THERMAL.roomZone[r]===z)){
   if(sensorLevel)for(const s of b.rooms[r].sensors)rows.push({label:`${r} · ${s.split('_')[1]}`,zone:z,v:b.sensors[s],id:s});
   else rows.push({label:r,zone:z,v:deviation?b.rooms[r].deviation:b.rooms[r],id:r});
  }
 }
 const valid=rows.filter(r=>r.v);
 if(!valid.length)return '<div class="notice" data-tz-empty="within">Within-zone comparison is unavailable: Orange has one mapped room. It has no peer-room reference.</div>';
 const w=width,L=sensorLevel?127:70,R=28,T=26,B=48,rh=24,h=T+B+rows.length*rh;
 const [lo,hi]=domain(valid.flatMap(r=>r.v.quantiles[m]),deviation),x=v=>L+(v-lo)/(hi-lo)*(w-L-R);
 let out=svgStart(`${deviation?'Contemporaneous room deviation from other rooms in its zone':sensorLevel?'Sensor':'Room'} distributions in ${deviation?tzDelta():tzUnit()}`,w,h);
 for(const t of ticks(lo,hi))out+=line(x(t),T,x(t),h-B)+txt(x(t),h-B+22,num(t,1),'text-anchor="middle" font-size="12"');
 if(deviation)out+=line(x(0),T,x(0),h-B,'#5c737c','stroke-dasharray="4 4"');
 out+=txt(8,15,deviation?tzDelta():tzUnit());
 rows.forEach((r,i)=>{
  const yy=T+i*rh+rh/2;
  if(r.group){out+=`<rect x="0" y="${yy-rh/2}" width="${w}" height="${rh}" fill="${THERMAL.colors[r.group]}" fill-opacity=".09"/>`+txt(8,yy+4,r.group,'font-weight="700"');return;}
  out+=txt(L-10,yy+4,r.label,'text-anchor="end" font-size="12"');
  if(!r.v){out+=txt(L+10,yy+4,'One room · no peer comparison','font-size="11"');return;}
  const q=r.v.quantiles[m],avg=r.v.mean[m],c=THERMAL.colors[r.zone];
  const tip=`${sensorLevel?r.id:'Room '+r.id} · ${r.zone}\n${deviation?'Room − mean of other zone rooms':'Observed hourly mean'}\nClock-balanced mean: ${num(avg,2)} ${deviation?tzDelta():tzUnit()}\n10th / 25th / median / 75th / 90th: ${q.map(v=>num(v,2)).join(' / ')}\n${d.hours.length} matched hours across ${d.dates} dates. Every clock hour gets equal total weight.\n${deviation?'Peers are contemporaneous; this is not a difference between unrelated samples.':sensorLevel?'Sensor detail only; zone results weight rooms equally.':'Sensors in this room are averaged before zone summaries.'}`;
  const shape=line(x(q[0]),yy,x(q[4]),yy,c,'stroke-width="1.6"')+`<rect x="${x(q[1])}" y="${yy-6}" width="${Math.max(.6,x(q[3])-x(q[1]))}" height="12" fill="${c}" fill-opacity=".25" stroke="${c}"/>`+line(x(q[2]),yy-7,x(q[2]),yy+7,c,'stroke-width="2"')+`<circle cx="${x(avg)}" cy="${yy}" r="3" fill="${c}"/>`;
  out+=markTag('g','',tip,shape);
 });
 return out+txt((L+w-R)/2,h-4,deviation?'Room minus other rooms · zero = same conditions':names[tzState.metric]+' · '+tzUnit(),'text-anchor="middle" font-size="12"')+'</svg>';
}


function tzBetween(d,b){
 const zs=THERMAL.zones,m=tzIndex(),w=Math.max(610,width),h=440,L=100,T=52,cw=(w-L-40)/6,ch=51;
 let mx=Math.max(...zs.flatMap(a=>zs.map(bb=>Math.abs(b.zones[a].mean[m]-b.zones[bb].mean[m]))),.1);
 let out=svgStart('Between-zone matched-hour differences: row zone minus column zone',w,h);
 zs.forEach((z,i)=>out+=txt(L+(i+.5)*cw,T-15,z==='Light blue'?'Lt blue':z,'text-anchor="middle" font-size="12"'));
 zs.forEach((a,i)=>{out+=txt(L-10,T+(i+.5)*ch+4,a,'text-anchor="end" font-size="12"');zs.forEach((bb,j)=>{
  const v=b.zones[a].mean[m]-b.zones[bb].mean[m],fill=i===j?'#edf1f3':heatColor(v,-mx,mx,true);
  const tip=`${a} minus ${bb}: ${signed(v,2)} ${tzDelta()}\n${b.zones[a].rooms.length} versus ${b.zones[bb].rooms.length} rooms\nSame ${d.hours.length} hours, ${d.dates} dates. Differences computed at matched hours, then clock-hour balanced.\nOrange is one room. Descriptive difference; no causal or significance claim.`;
  out+=markTag('g','',tip,`<rect x="${L+j*cw}" y="${T+i*ch}" width="${cw-2}" height="${ch-2}" fill="${fill}"/>`+txt(L+(j+.5)*cw,T+(i+.5)*ch+4,i===j?'—':signed(v,2),`text-anchor="middle" style="fill:${contrastText(fill)}"`));
 });});
 return out+txt(L,h-49,'Row − column · '+tzDelta(),'font-weight="650"')+txt(L,h-28,'Blue = row lower · orange = row higher','font-size="12"')+txt(L,h-8,'Equal rooms, matched hours, equal clock-hour weight','font-size="12"')+'</svg>';
}


return {boxes:(d,b,deviation=false)=>tzBoxes(d,b,deviation),between:tzBetween};
}
