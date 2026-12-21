import {installed,deviceFeatures} from './documents.js';
import {cubeReport,validCubeState,turnVerification} from '../input/cube-reports.js';

// The browser library verifies address-dependent protocols itself. For the
// others, request a report before exposing a stream to the board.
async function verifyBrowserCube(connection,signal,onStatus){
  if(connection.deviceMAC||!connection.capabilities)return;
  let subscription,timer,abort;
  try{
    await new Promise((resolve,reject)=>{
      const lost=()=>reject(new DOMException('Disconnected','NetworkError'));
      abort=()=>reject(new DOMException('Cancelled','AbortError'));
      if(signal.aborted)return abort();
      signal.addEventListener('abort',abort,{once:true});
      const checkTurn=connection.capabilities.facelets?null:turnVerification(onStatus);
      timer=setTimeout(()=>reject(Error('Verification timed out')),checkTurn?20000:8000);
      // This adapter publishes its cache synchronously before sending the
      // request. Wait for the response so a default solved state cannot pass.
      let accept=connection.protocol?.id!=='gocube';
      subscription=connection.events$.subscribe({next:event=>{
        if(event.type==='DISCONNECT')lost();
        if(checkTurn?checkTurn(event):accept&&event.type==='FACELETS'&&validCubeState(event.facelets))resolve();
      },error:lost,complete:lost});
      if(connection.capabilities.facelets)connection.sendCommand({type:'REQUEST_FACELETS'}).catch(reject);
      accept=true;
    });
  }catch(error){
    await connection.disconnect().catch(()=>{});
    throw error;
  }finally{
    clearTimeout(timer);
    signal.removeEventListener('abort',abort);
    subscription?.unsubscribe();
  }
}

async function browserConnect(api,{onStatus,signal,all,manualMac,onMacRequired}){
  let selected=false,usedAddress=false;
  const progress=stage=>{
    if(stage==='Select your cube.')onStatus('Choose a cube.');
    else{
      selected=true;
      onStatus(stage==='Verifying connection.'?'Checking for decoded cube data.':'Connecting to the selected cube.');
    }
  };
  try{
    const connection=await api.connectSmartCube({onStatus:progress,signal,deviceSelection:all?'any':'filtered',
      macAddressProvider:async(_device,required)=>{
        if(required||manualMac)usedAddress=true;
        return manualMac||null;
      }});
    await verifyBrowserCube(connection,signal,onStatus);
    return connection;
  }catch(error){
    if(signal.aborted||error?.name==='AbortError')throw new DOMException('Pairing cancelled','AbortError');
    if(error?.name==='SecurityError'||error?.name==='NotAllowedError')throw Error('Bluetooth permission denied. Allow access or use Manual.');
    if(!selected&&error?.name==='NotFoundError')throw Error('No cube selected. Check Bluetooth and try again.');
    if(/\bMAC\b/i.test(error?.message)||(usedAddress&&/address/i.test(error?.message))){
      onMacRequired?.();
      throw Error('Could not verify the cube address. Enter its MAC address and try again.');
    }
    if(/timeout|timed out/i.test(error?.message))throw Error('Smartcube connection timed out. Wake it and try again.');
    if(error?.name==='NetworkError')throw Error('Smartcube disconnected. Wake it and try again.');
    throw Error('This device did not provide compatible smartcube data. Choose another cube or use Manual.');
  }
}

// Resolve the adapter before Connect. Browser requestDevice needs the original click.
export function createCubeProvider({native=installed(),features=deviceFeatures,
  library=()=>import('../vendor/smartcube.js'),transport=()=>import('./native-smartcube.js')}={}){
  let api,adapter,attempt;
  return {
    get native(){return native;},
    get ready(){return !!api&&(!native||!!adapter);},
    async load(){
      if(native){
        if(!(await features()).smartcube)throw Error('Native cube input is unavailable on this device. Manual controls are ready.');
        adapter??=await transport();
      }else if(!globalThis.navigator?.bluetooth||!globalThis.isSecureContext){
        throw Error('Bluetooth requires Chrome or Edge on HTTPS or localhost.');
      }
      api??=await library();
    },
    availability:()=>native?undefined:globalThis.navigator?.bluetooth?.getAvailability?.(),
    cancel(){attempt?.abort();},
    async connect({onStatus,manualMac,onMacRequired,all,root}){
      const current=attempt=new AbortController();
      try{
        const options={onStatus,manualMac,onMacRequired,all,root,signal:current.signal};
        const connection=native
          ?await adapter.connectNativeCube({library:api,...options})
          :await browserConnect(api,options);
        return {
          capabilities:connection.capabilities,deviceMAC:connection.deviceMAC,
          disconnect:()=>connection.disconnect(),
          events$:{subscribe(observer){
            return connection.events$.subscribe({...observer,next:event=>{
              const report=cubeReport(event);
              if(report)observer.next(report);
            }});
          }},
        };
      }finally{if(current===attempt)attempt=null;}
    },
  };
}
