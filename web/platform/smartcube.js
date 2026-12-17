import {installed,deviceFeatures} from './documents.js';

// Resolve the adapter before Connect. Browser requestDevice needs the original click.
export function createCubeProvider({native=installed(),features=deviceFeatures,
  library=()=>import('../vendor/smartcube.js'),transport=()=>import('./gan.js')}={}){
  let api,adapter,attempt;
  return {
    get native(){return native;},
    get ready(){return !!api&&(!native||!!adapter);},
    async load(){
      if(native){
        if(!(await features()).gan)throw Error('Native cube input is unavailable on this device. Manual controls are ready.');
        adapter??=await transport();
      }else if(!globalThis.navigator?.bluetooth||!globalThis.isSecureContext){
        throw Error('Bluetooth requires Chrome or Edge on HTTPS or localhost.');
      }
      api??=await library();
    },
    availability:()=>native?undefined:globalThis.navigator?.bluetooth?.getAvailability?.(),
    cancel(){attempt?.abort();},
    async connect({onStatus,manualMac,all,root}){
      const current=attempt=new AbortController();
      try{
        const signal=current.signal;
        if(native)return await adapter.connectGan({library:api,onStatus,manualMac,all,root,signal});
        return await api.connectSmartCube({onStatus,signal,deviceSelection:all?'any':'filtered',
          macAddressProvider:async()=>manualMac||null});
      }finally{if(current===attempt)attempt=null;}
    },
  };
}
