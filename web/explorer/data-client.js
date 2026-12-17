import {createWorkerRpc} from '../workers/rpc.js';
import {runtime} from '../performance/runtime.js';
export async function createPackingClient({onProgress=()=>{},initialLine}={}) {
  if(typeof Worker==='undefined'||typeof DecompressionStream==='undefined')throw Error('This collection needs Web Workers and gzip decompression support. Update your browser to load the packing database.');
  const worker=new Worker(new URL('./data-worker.js',import.meta.url),{type:'module'});
  const rpc=createWorkerRpc(worker,{kind:'catalog',onProgress,errorMessage:'Packing worker failed'});
  try {
    const info=await rpc.call('init');
    // Check the first family before attaching views and subscriptions. The worker caches it.
    if (initialLine != null) await rpc.call('record', initialLine);
    async function query(options){
      const start=performance.now();
      const result=await rpc.call('query',options);
      runtime.query(performance.now()-start);
      return result;
    }
    return {info,query,record:id=>rpc.call('record',+id),pair:filters=>rpc.call('pair',filters),lookup:(id,masks)=>rpc.call('lookup',+id,masks),dispose:rpc.dispose};
  }catch(error){rpc.dispose(error);throw error;}
}
