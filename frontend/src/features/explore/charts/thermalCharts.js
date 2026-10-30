// Adapted from the report's tzProfile / tzSupport. Geometry and styling only.
import { domain,ticks,svgStart,txt,line,markTag,num,names,units } from './reportCharts.js';
const nword=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
export function thermalProfile(d,b,{metric,zone,colors,width=1064,basis}){
 const m=metric==='temperature_f'?0:1,zs=zone==='all'?Object.keys(b.zones):[zone],w=width,h=350,L=62,R=24,T=24,B=62;
 const [lo,hi]=metric==='temperature_f'&&zone==='all'&&d.id==='main36'?[66,73]:domain(zs.flatMap(z=>b.zones[z].profile[m]));
 const x=v=>L+v/23*(w-L-R),y=v=>T+(hi-v)/(hi-lo)*(h-T-B);
 let out=svgStart(`Matched hourly ${names[metric]} profiles; all zones use identical hours`,w,h);
 for(const t of ticks(lo,hi,metric==='temperature_f'&&zone==='all'&&d.id==='main36'?8:5))out+=line(L,y(t),w-R,y(t))+txt(L-10,y(t)+4,num(t,Number.isInteger(t)?0:1),'text-anchor="end"');
 for(const hr of [0,6,12,18,23])out+=txt(x(hr),h-B+25,String(hr).padStart(2,'0')+':00','text-anchor="middle"');
 out+=txt(10,15,units[metric])+txt((L+w-R)/2,h-10,'Source-clock hour · Pittsburgh time assumed','text-anchor="middle" font-size="12"');
 for(const z of zs){const v=b.zones[z].profile[m];out+=`<path d="${v.map((value,i)=>Number.isFinite(value)?(i&&Number.isFinite(v[i-1])?'L':'M')+x(i)+','+y(value):'').join(' ')}" fill="none" stroke="${colors[z]}" stroke-width="2.5"/>`;}
 for(let hr=0;hr<24;hr++){
  const tip=`${String(hr).padStart(2,'0')}:00 · ${d.clockCounts[hr]} matched dates\n${zs.map(z=>`${z}: ${num(b.zones[z].profile[m][hr],2)} ${units[metric]} · ${nword(b.zones[z].rooms.length,'room')}`).join('\n')}\nEqual rooms; equal dates within this hour. ${basis==='exact'?'Exact shared-minute sensitivity.':'Each sensor uses its observed valid minutes.'}`;
  out+=markTag('rect',`x="${Math.max(L,x(hr)-(w-L-R)/46)}" y="${T}" width="${hr===0||hr===23?(w-L-R)/46:(w-L-R)/23}" height="${h-T-B}" fill="transparent"`,tip);
 }
 return out+'</svg>';
}

export function thermalSupport(d,width=1064){
 const w=width,h=175,L=40,R=15,T=30,B=40,max=Math.max(...d.clockCounts),cw=(w-L-R)/24;
 let out=svgStart('Matched date counts for each clock hour',w,h);
 for(let hr=0;hr<24;hr++){
  const n=d.clockCounts[hr],bar=(h-T-B)*n/max,x=L+hr*cw;
  out+=markTag('rect',`x="${x+3}" y="${h-B-bar}" width="${cw-6}" height="${bar}" fill="#e5f1ed"`,`Hour ${String(hr).padStart(2,'0')}:00\n${n} dates with every cohort sensor at ≥54 valid minutes\nSame date/hour support for all displayed zones.`);
  out+=txt(x+cw/2,h-B-bar-6,n,'text-anchor="middle" font-size="11"');
  if(hr%3===0||hr===23)out+=txt(x+cw/2,h-B+19,String(hr).padStart(2,'0'),'text-anchor="middle" font-size="12"');
 }
 return out+txt(L,h-3,'Source-clock hour · numbers above bars are matched dates','font-size="12"')+'</svg>';
}
