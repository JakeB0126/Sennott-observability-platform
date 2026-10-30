// Adapted directly from weatherMatched/renderWeather. Inputs are the report's
// prepared hourly summaries and cached weather, never raw sensor observations.
const mean=values=>{const a=values.filter(Number.isFinite);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;};
export function outdoorSelection(w,ids,calendar,scale='daily',week=0){
 const mask=w.hours.map((_,i)=>Number.isFinite(w.outdoor[i])&&ids.length>0&&ids.every(s=>Number.isFinite(w.sensors[s].indoor[i])&&(calendar==='main'||w.sensors[s].calendarRegular[i])));
 for(let start=0;start<mask.length;start+=24)if(mask.slice(start,start+24).filter(Boolean).length!==24)for(let i=start;i<Math.min(start+24,mask.length);i++)mask[i]=false;
 const segments=Array.from({length:Math.ceil(w.hours.length/168)},(_,i)=>({start:i*168,end:Math.min(w.hours.length,(i+1)*168)}));
 const rows=[],series=[...ids.map(id=>({id,values:[]})),{id:'outdoor',outdoor:true,values:[]}];
 if(scale==='daily')for(let start=0;start<w.hours.length;start+=24){rows.push({label:w.hours[start].slice(0,10)});for(const s of series){const a=s.outdoor?w.outdoor:w.sensors[s.id].indoor;s.values.push(mask[start]?mean(a.slice(start,start+24)):null);}}
 else {const range=segments[Math.min(week,segments.length-1)];for(let i=range.start;i<range.end;i++){rows.push({label:w.hours[i],utc:w.utc[i]});for(const s of series)s.values.push(mask[i]?(s.outdoor?w.outdoor[i]:w.sensors[s.id].indoor[i]):null);}}
 for(const s of series){const values=s.outdoor?w.outdoor:w.sensors[s.id].indoor;s.fullMean=mean(values.filter((_,i)=>mask[i]));s.validMinutes=s.outdoor?null:w.sensors[s.id].validMinutes.filter((_,i)=>mask[i]).reduce((a,b)=>a+b,0);}
 return {mask,rows,series,segments,hours:mask.filter(Boolean).length,dates:w.hours.filter((_,i)=>mask[i]&&i%24===0).map(d=>d.slice(0,10))};
}
