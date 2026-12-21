import {validCubeState,turnVerification} from '../input/cube-reports.js';
import {invoke} from './documents.js';

// A native session exposes one verified service and only its permitted endpoints.
// Use the library's service matching, including its shared-service exclusions.
const unsupported='This device does not provide a supported smartcube service. Choose another cube or use Manual.';
const disconnected='Smartcube disconnected during setup. Wake it and try again.';
const denied='Bluetooth permission denied. Allow access to connect, or use Manual.';
const addressHint='Automatic address detection failed. Enter the cube MAC address and try again.';
const addressPattern=/^(?:[a-f0-9]{2}:){5}[a-f0-9]{2}$/i;
class ConnectionError extends Error {}

function decoderFor(library,link){
  const services=new Set([link.service.toUpperCase()]);
  const matches=library.getRegisteredProtocols().filter(p=>
    p.optionalServices?.includes(link.service)&&p.gattAffinity?.(services,{name:link.name})>0);
  if(matches.length!==1)throw new ConnectionError(unsupported);
  return matches[0];
}

// The UART adapter can emit a cached solved state even after a timeout.
// Only a complete state notification from this link may verify that adapter.
function uartState(bytes){
  if(bytes.length<60||bytes[0]!==42||bytes[2]!==2||bytes.at(-2)!==13||bytes.at(-1)!==10)return false;
  const stickers=bytes.slice(3,57);
  return [0,1,2,3,4,5].every(color=>stickers.filter(x=>x===color).length===9) &&
    (bytes.slice(0,-3).reduce((a,b)=>a+b,0)&255)===bytes.at(-3);
}

const cancelled=()=>new DOMException('Cube selection cancelled','AbortError');

export function showPicker(root,choose,cancel){
  const entries=new Map();
  const dialog=root.getElementById('cubePicker'),heading=root.createElement('h2'),
    devices=root.createElement('div'),info=root.createElement('p'),button=root.createElement('button');
  heading.id='cubePickerTitle';heading.textContent='Choose a cube';
  info.setAttribute('role','status');info.textContent='Looking for nearby cubes…';
  button.type='button';button.textContent='Cancel';button.onclick=()=>dialog.close();
  dialog.onclose=cancel;
  dialog.replaceChildren(heading,info,devices,button);
  dialog.showModal();
  return {
    add({name,index}){
      const entry=entries.get(index)??root.createElement('button');entry.type='button';
      entry.textContent=(name||'Unnamed device')+' · '+(index+1);
      entry.onclick=()=>choose(index);
      if(!entries.has(index)){entries.set(index,entry);devices.append(entry);}
      info.textContent='Select your smartcube. Other devices may be incompatible.';
    },
    close(){dialog.onclose=null;dialog.close();dialog.replaceChildren();},
  };
}

export async function connectNativeCube({library,manualMac,all,onStatus,onMacRequired,root,signal,
  call=invoke,picker=showPicker,channel=()=>new globalThis.__TAURI__.core.Channel(),now=()=>performance.now()}){
  let needsAddress=false,uart=false,liveState=false;
  const session=crypto.getRandomValues(new Uint32Array(1))[0];
  const events=channel(),subscribers=new Set();
  let select,fail,proof;
  const selected=new Promise(resolve=>{select=resolve;});
  const failure=new Promise((_,reject)=>{fail=reject;});
  const verified=new Promise(resolve=>{proof=resolve;});
  const handlers=new Map();
  let chooser,closed=false,ready=false,decoder,subscription,timer,offset=0,capture;
  let pending=0,tail=Promise.resolve();
  const abort=()=>fail(cancelled());
  const emit=event=>{for(const observer of subscribers)observer.next(event);};
  function timeout(ms,message){
    clearTimeout(timer);
    timer=setTimeout(()=>fail(new ConnectionError(message)),ms);
  }
  async function close(){
    if(closed)return;
    closed=true;clearTimeout(timer);
    signal.removeEventListener('abort',abort);
    chooser?.close();chooser=null;
    events.onmessage=()=>{};
    subscription?.unsubscribe();subscribers.clear();handlers.clear();
    await Promise.allSettled([call('cube_close',{session}),decoder?.disconnect()]);
  }
  function lost(){
    if(closed)return;
    if(ready)emit({type:'DISCONNECT',timestamp:now()});
    else fail(new ConnectionError(disconnected));
    void close();
  }
  events.onmessage=event=>{
    if(closed)return;
    if(event.kind==='found'){chooser?.add(event);return;}
    if(event.kind==='lost'){lost();return;}
    if(event.kind!=='packet'||!Number.isFinite(event.at))return;
    const handler=handlers.get(event.channel??'state');
    if(!handler)return;
    const setup=!ready;
    if(++pending>256){lost();return;}
    // Await each decoder callback, including async history requests, so a later
    // packet cannot overtake an earlier one or inherit its capture time.
    tail=tail.then(async()=>{
      if(closed||(setup&&ready))return;
      if(uart && !ready && uartState(event.bytes))liveState=true;
      capture=Math.min(now(),event.at+offset);
      const value=new DataView(Uint8Array.from(event.bytes).buffer);
      await handler({target:{value}});
    }).catch(lost).finally(()=>{pending--;});
  };
  signal.addEventListener('abort',abort,{once:true});
  try{
    if(signal.aborted)throw cancelled();
    onStatus('Checking Bluetooth access…');
    const found=[];
    // A scanner can emit immediately, before the permission result returns.
    chooser={add:item=>found.push(item),close(){}};
    timeout(90000,'Permission request expired. Select Connect to try again.');
    const permission=await Promise.race([call('cube_scan',{session,all,events}),failure]);
    if(closed)throw new ConnectionError(disconnected);
    if(permission.status==='denied')throw new ConnectionError(denied);
    if(permission.status!=='ready')throw new ConnectionError('Bluetooth unavailable.');
    onStatus('Choose a cube.');
    chooser=picker(root,select,abort);
    for(const entry of found)chooser.add(entry);
    timeout(30000,'No selection. Wake the cube or try Show all Bluetooth devices.');
    const index=await Promise.race([selected,failure]);
    chooser.close();chooser=null;
    onStatus('Connecting to the selected cube…');
    timeout(20000,'Connection timed out. Check that the cube is awake and available.');
    const result=await Promise.race([call('cube_connect',{session,index}),failure]);
    if(closed)throw new ConnectionError(disconnected);
    if(result.status==='denied')throw new ConnectionError(denied);
    if(result.status==='ambiguous')throw new ConnectionError('Multiple smartcube services found. Choose another cube or use Manual.');
    if(!result.service||!result.state||!Number.isFinite(result.clock))throw new ConnectionError(unsupported);
    const protocol=decoderFor(library,result);
    const {service:serviceId,command:commandId,state:stateId,motion:motionId,verifyByTurn}=result;
    offset=now()-result.clock;
    needsAddress=result.address===true;
    if(verifyByTurn&&(commandId||needsAddress||motionId===stateId))throw new ConnectionError(unsupported);
    uart=!!commandId&&!needsAddress;
    const mac=needsAddress?(manualMac||result.mac):null;
    if(needsAddress&&!addressPattern.test(mac))throw new ConnectionError(addressHint);
    const endpoint=(uuid,key)=>({uuid,
      addEventListener(type,fn){if(type==='characteristicvaluechanged')handlers.set(key,fn);},
      removeEventListener(type,fn){if(handlers.get(key)===fn)handlers.delete(key);},
      async startNotifications(){return this;},async stopNotifications(){return this;},
    });
    const state=endpoint(stateId,'state');
    const characteristics=new Map([[stateId,state]]);
    if(verifyByTurn&&motionId)characteristics.set(motionId,endpoint(motionId,'motion'));
    if(commandId){
      const command=commandId===stateId?state:{uuid:commandId};
      command.properties={write:true};
      command.writeValueWithResponse=value=>{
        if(closed)throw cancelled();
        const bytes=ArrayBuffer.isView(value)?new Uint8Array(value.buffer,value.byteOffset,value.byteLength):new Uint8Array(value);
        return call('cube_write',{session,bytes:Array.from(bytes)});
      };
      characteristics.set(commandId,command);
    }else if(!verifyByTurn){
      if(result.initial?.length!==20)throw new ConnectionError(unsupported);
      state.readValue=async()=>new DataView(Uint8Array.from(result.initial).buffer);
    }
    const service={uuid:serviceId,
      async getCharacteristics(){return [...characteristics.values()];},
      async getCharacteristic(id){
        if(!characteristics.has(id))throw new ConnectionError(unsupported);
        return characteristics.get(id);
      }};
    const device={id:'local-'+session,name:result.name||'',addEventListener(){},removeEventListener(){},
      gatt:{get connected(){return !closed;},disconnect(){void close();},
        async connect(){if(closed)throw cancelled();return this;},
        async getPrimaryServices(){return [service];},
        async getPrimaryService(id){if(id===serviceId)return service;throw new ConnectionError(unsupported);}}};
    service.device=device;
    for(const endpoint of characteristics.values())endpoint.service=service;
    onStatus('Checking for decoded cube data.');
    const opening=protocol.connect(device,async()=>mac);
    opening.then(late=>{if(closed)void late.disconnect().catch(()=>{});},()=>{});
    decoder=await Promise.race([opening,failure]);
    if(verifyByTurn&&decoder.capabilities.facelets)throw new ConnectionError(unsupported);
    const checkTurn=verifyByTurn?turnVerification(onStatus):null;
    subscription=decoder.events$.subscribe({next:event=>{
      if(event.type==='DISCONNECT'){lost();return;}
      if(!ready){
        if(checkTurn?checkTurn(event):event.type==='FACELETS'&&validCubeState(event.facelets)&&(!uart||liveState))proof();
        return;
      }
      if(event.type==='MOVE'||event.type==='GYRO')emit({...event,capturedAt:capture});
    },error:lost,complete:lost});
    if(checkTurn){
      timeout(20000,'No matching turn and undo received. Wake the cube and try again or use Manual.');
      await Promise.race([verified,failure]);
    }else{
      timeout(8000,needsAddress?'Verification timed out. Check the cube MAC address and try again.':'Verification timed out. No valid smartcube state received. Try again or use Manual.');
      await Promise.race([Promise.all([decoder.sendCommand({type:'REQUEST_FACELETS'}),verified]),failure]);
    }
    if(closed||signal.aborted)throw cancelled();
    ready=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
    return {capabilities:decoder.capabilities,deviceMAC:needsAddress?manualMac:null,
      events$:{subscribe(observer){
        subscribers.add(observer);
        if(closed)queueMicrotask(()=>observer.next({type:'DISCONNECT'}));
        return {unsubscribe:()=>subscribers.delete(observer)};
      }},disconnect:close};
  }catch(error){
    await close();
    if(error?.name==='AbortError')throw error;
    if(needsAddress&&(error?.message===addressHint||error?.message?.startsWith('Verification timed out')))onMacRequired?.();
    if(error instanceof ConnectionError)throw error;
    throw Error('Unable to connect to this smartcube. Check Bluetooth, wake the cube and try again.');
  }
}
