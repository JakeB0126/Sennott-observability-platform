import {calculateSeasonal} from './seasonalModel.js';
self.onmessage=({data})=>{
 try {self.postMessage({result:calculateSeasonal(data.source,data.selection)});}
 catch(error){self.postMessage({error:error.message});}
};
