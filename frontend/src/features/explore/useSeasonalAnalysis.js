import {useEffect,useState} from 'react';
import {loadSeasonalRooms} from './seasonalLoader.js';
import {calculateSeasonal} from './seasonalModel.js';
export function useSeasonalAnalysis(catalog,selection,attempt){
 // Presentation-only choices never restart the original interval calculation.
 const key=JSON.stringify({selected:selection.selected,metric:selection.metric,rule:selection.rule,pair:selection.pair,days:selection.days,calendar:selection.calendar,quality:selection.quality});
 const [loaded,setLoaded]=useState(null);
 useEffect(()=>{
  let active=true,worker;
  const options=JSON.parse(key);
  loadSeasonalRooms(catalog,options.selected).then(source=>{
   if(!active)return;
   if(typeof Worker==='undefined'){setLoaded({key,source,...calculateSeasonal(source,options)});return;}
   worker=new Worker(new URL('./seasonalWorker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>{if(active)setLoaded(data.error?{key,error:data.error}:{key,source,...data.result});worker.terminate();};
   worker.onerror=()=>{if(active)setLoaded({key,error:'Seasonal calculation worker could not load.'});worker.terminate();};
   worker.postMessage({source,selection:options});
  }).catch(error=>{if(active)setLoaded({key,error:error.message});});
  return ()=>{active=false;worker?.terminate();};
 },[catalog,key,attempt]);
 return loaded?.key===key?loaded:null;
}
