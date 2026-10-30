// Lazy per-room prepared hourly summaries. Every source room is available;
// nothing is selected or substituted implicitly when coverage fails.
const files=import.meta.glob('../../data/explore/seasonal/[0-9]*.json',{import:'default'});
export async function loadSeasonalRooms(catalog,ids){
 const entries=await Promise.all(ids.map(async id=>{
  const room=catalog.sensors[id]?.room,load=files[`../../data/explore/seasonal/${room}.json`];
  if(!load)throw new Error(`Prepared seasonal output unavailable for ${id}`);
  return [id,await load()];
 }));
 return {...catalog,data:Object.fromEntries(entries)};
}
