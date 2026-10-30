import catalog from '../../data/explore/patterns/catalog.json';
const files=import.meta.glob('../../data/explore/patterns/*-*.json',{import:'default'});
export async function loadPatterns(){
 const data={...catalog,series:{},methodsSupport:{}};
 await Promise.all(Object.keys(files).map(async path=>{
  const [,period,calendar]=path.match(/\/(primary|repeat)-(.*)\.json$/);
  const result=await files[path]();
  (data.series[period]??={})[calendar]=result.series;
  (data.methodsSupport[period]??={})[calendar]=result.support;
 }));
 return data;
}
export async function loadOutdoor(period){
 return (await (period==='primary'?import('../../data/explore/weather/primary.json'):import('../../data/explore/weather/repeat.json'))).default;
}
