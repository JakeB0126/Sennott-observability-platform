// Presentation adaptation of lineChart and SVG helpers from the verified report.
// Source/provenance: src/data/explore/provenance.json. No analysis calculations.
export const units={temperature_f:'°F',relative_humidity_pct:'% RH',dew_point_f:'°F'};
export const names={temperature_f:'Temperature',relative_humidity_pct:'Relative humidity',dew_point_f:'Calculated dew point'};
export const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num=(v,d=2)=>Number.isFinite(v)?v.toFixed(d):'—';
const hour=h=>String(h).padStart(2,'0')+':00';
const finite=a=>a.filter(Number.isFinite);
export function domain(values,zero=false){values=finite(values);if(!values.length)return[0,1];let lo=Math.min(...values),hi=Math.max(...values);if(zero){lo=Math.min(0,lo);hi=Math.max(0,hi);}let pad=Math.max((hi-lo)*.12,.15);return[lo-pad,hi+pad];}
export function ticks(lo,hi,count=5){const raw=(hi-lo)/(count-1),power=10**Math.floor(Math.log10(raw));const step=[1,2,2.5,5,10].map(x=>x*power).find(x=>x>=raw)||power*10;const out=[];for(let x=Math.ceil(lo/step)*step;x<=hi+step*.01;x+=step)out.push(Math.abs(x)<step*1e-6?0:x);return out;}
export function svgStart(label,w=600,h=330){return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(label)}"><title>${esc(label)}</title>`;}
export function txt(x,y,s,opts=''){return `<text x="${x}" y="${y}" fill="#53645f" font-size="13" ${opts}>${esc(s)}</text>`;}
export function line(x1,y1,x2,y2,stroke='#d9e0dc',extra=''){return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${extra}/>`;}
export function markTag(tag,attrs,tip,body=''){return `<${tag} ${attrs} class="mark" role="img" tabindex="-1" aria-label="${esc(tip)}" data-tip="${esc(tip)}">${body}<title>${esc(tip)}</title></${tag}>`;}
export function profileChart(series,metric,{band=false,width=1064,height=352,range=null,axisLabel="Hour of day · America/New_York"}={}){
 const w=width,h=height,L=48,R=28,T=24,B=60,pw=w-L-R,ph=h-T-B;
 const values=series.flatMap(s=>band?[...s.values,...s.q25,...s.q75]:s.values);if(!finite(values).length)return '<div class="notice">No qualifying weeks for a curve in this calendar setting. Missing estimates are not zero.</div>';const [lo,hi]=range||domain(values);const x=a=>L+a/23*pw,y=a=>T+(hi-a)/(hi-lo)*ph;
 let html=svgStart(`${names[metric]} by hour in ${units[metric]}`,w,h);

 for(const v of ticks(lo,hi,range ? hi-lo+1 : 5))html+=line(L,y(v),w-R,y(v))+txt(L-10,y(v)+4,num(v,Number.isInteger(v)?0:1),'text-anchor="end"');
 for(const v of [0,6,12,18,23])html+=txt(x(v),h-B+24,['00:00','06:00','12:00','18:00','23:00'][[0,6,12,18,23].indexOf(v)],'text-anchor="middle" font-size="12"');
 html+=txt(12,17,units[metric])+txt(L+pw/2,h-12,axisLabel,'text-anchor="middle" font-size="12"');
 for(const s of series){
  if(band&&s.q25.every(Number.isFinite)&&s.q75.every(Number.isFinite)){const pts=s.q25.map((v,i)=>`${x(i)},${y(v)}`).concat(s.q75.map((v,i)=>`${x(i)},${y(v)}`).reverse()).join(' ');html+=`<polygon points="${pts}" fill="${s.color}" fill-opacity=".13"/>`;}
  let path='';s.values.forEach((v,i)=>{if(Number.isFinite(v))path+=`${i&&Number.isFinite(s.values[i-1])?'L':'M'}${x(i)},${y(v)} `;});
  html+=`<path d="${path}" fill="none" stroke="${s.color}" stroke-width="2.7" ${s.dash?'stroke-dasharray="7 5"':''}/>`;
 }
 for(const s of series) s.values.forEach((v,i)=>{if(Number.isFinite(v)) html+=`<circle cx="${x(i)}" cy="${y(v)}" r="2" fill="${s.color}"/>`;});
 for(let i=0;i<24;i++){let tip=`${hour(i)}–${hour(i+1===24?0:i+1)}\n`+series.map(s=>`${s.name}${s.group?' · '+s.group:''}: ${num(s.values[i],2)} ${units[metric]}\n${s.support}${band?' · middle 50%: '+num(s.q25[i],2)+'–'+num(s.q75[i],2)+' '+units[metric]:''}`).join('\n');html+=markTag('rect',`x="${Math.max(L,x(i)-pw/46)}" y="${T}" width="${i===0||i===23?pw/46:pw/23}" height="${ph}" fill="transparent"`,tip);}
 return html+'</svg>';
}
