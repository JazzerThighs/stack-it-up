import {invoke} from './documents.js';

// This profile uses notifications and command writes only. The pinned library
// provides the decoder, history recovery, validation and serialized writes.
const serviceId='00000010-0000-fff7-fff6-fff5fff4fff0';
const commandId='0000fff5-0000-1000-8000-00805f9b34fb';
const stateId='0000fff6-0000-1000-8000-00805f9b34fb';
const cancelled=()=>new DOMException('Cube selection cancelled','AbortError');

function showPicker(root,choose,cancel){
  const dialog=root.getElementById('cubePicker'),heading=root.createElement('h2'),
    devices=root.createElement('div'),info=root.createElement('p'),button=root.createElement('button');
  heading.id='cubePickerTitle';heading.textContent='Choose a cube';
  info.setAttribute('role','status');info.textContent='Looking for your GAN 16 ui…';
  button.type='button';button.textContent='Cancel';button.onclick=()=>dialog.close();
  dialog.onclose=cancel;
  dialog.replaceChildren(heading,info,devices,button);
  dialog.showModal();
  return {
    add({name,index}){
      const entry=root.createElement('button');entry.type='button';
      entry.textContent=(name||'Unnamed device')+' · '+(index+1);
      entry.onclick=()=>choose(index);
      devices.append(entry);info.textContent='Select your GAN cube. Other devices may be incompatible.';
    },
    close(){dialog.onclose=null;dialog.close();dialog.replaceChildren();},
  };
}

export async function connectGan({library,manualMac,all,onStatus,root,signal,
  call=invoke,picker=showPicker,channel=()=>new globalThis.__TAURI__.core.Channel(),now=()=>performance.now()}){
  const protocol=library.getRegisteredProtocols().find(p=>p.optionalServices?.includes(serviceId));
  if(!protocol)throw Error('GAN decoder unavailable.');
  const session=crypto.getRandomValues(new Uint32Array(1))[0];
  const events=channel(),subscribers=new Set();
  let select,fail,proof;
  const selected=new Promise(resolve=>{select=resolve;});
  const failure=new Promise((_,reject)=>{fail=reject;});
  const verified=new Promise(resolve=>{proof=resolve;});
  let chooser,closed=false,ready=false,decoder,subscription,handler,timer,offset=0,capture;
  let pending=0,tail=Promise.resolve();
  const abort=()=>fail(cancelled());
  const emit=event=>{for(const observer of subscribers)observer.next(event);};
  function timeout(ms,message){
    clearTimeout(timer);
    timer=setTimeout(()=>fail(Error(message)),ms);
  }
  async function close(){
    if(closed)return;
    closed=true;clearTimeout(timer);
    signal.removeEventListener('abort',abort);
    chooser?.close();chooser=null;
    events.onmessage=()=>{};
    subscription?.unsubscribe();subscribers.clear();
    await Promise.allSettled([call('cube_close',{session}),decoder?.disconnect()]);
  }
  function lost(){
    if(closed)return;
    if(ready)emit({type:'DISCONNECT',timestamp:now()});
    else fail(Error('Cube unavailable. Check Bluetooth, wake the cube and try again.'));
    void close();
  }
  events.onmessage=event=>{
    if(closed)return;
    if(event.kind==='found'){chooser?.add(event);return;}
    if(event.kind==='lost'){lost();return;}
    if(event.kind!=='packet'||!handler||!Number.isFinite(event.at))return;
    if(++pending>256){lost();return;}
    // Await each decoder callback, including async history requests, so a later
    // packet cannot overtake an earlier one or inherit its capture time.
    tail=tail.then(async()=>{
      if(closed)return;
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
    if(permission.status==='denied')throw Error('Bluetooth permission denied. Allow access to connect, or use Manual.');
    if(permission.status!=='ready')throw Error('Bluetooth unavailable.');
    onStatus('Choose your GAN 16 ui.');
    chooser=picker(root,select,abort);
    for(const entry of found)chooser.add(entry);
    timeout(30000,'No selection. Wake the cube or try Show all Bluetooth devices.');
    const index=await Promise.race([selected,failure]);
    chooser.close();chooser=null;
    onStatus('Connecting to the selected cube…');
    timeout(20000,'Could not connect. Check that the cube is awake and available.');
    const result=await Promise.race([call('cube_connect',{session,index}),failure]);
    if(!Number.isFinite(result.clock))throw Error('Missing Bluetooth capture clock.');
    offset=now()-result.clock;
    const mac=manualMac||result.mac;
    if(!/^(?:[a-f0-9]{2}:){5}[a-f0-9]{2}$/i.test(mac))throw Error('Enter the cube MAC address and try again.');
    const command={properties:{write:true},writeValueWithResponse(value){
      if(closed)throw Error('Cube disconnected.');
      return call('cube_write',{session,bytes:Array.from(value)});
    }};
    const state={
      addEventListener(type,fn){if(type==='characteristicvaluechanged')handler=fn;},
      removeEventListener(){handler=null;},
      async startNotifications(){return this;},async stopNotifications(){return this;},
    };
    const service={uuid:serviceId,async getCharacteristic(id){
      if(id===commandId)return command;
      if(id===stateId)return state;
      throw Error('Unsupported cube characteristic.');
    }};
    // Native loss goes through lost(). Never use a persistent device identifier
    // or change navigator.bluetooth for the rest of the app.
    const device={id:'local-'+session,name:'GAN Gen4',addEventListener(){},removeEventListener(){},
      gatt:{get connected(){return !closed;},disconnect(){void close();},
        async getPrimaryServices(){return [service];},
        async getPrimaryService(id){if(id===serviceId)return service;throw Error('Unsupported cube service.');}}};
    service.device=device;
    command.service=state.service=service;
    onStatus('Checking for decoded cube data…');
    decoder=await Promise.race([protocol.connect(device,async()=>mac),failure]);
    subscription=decoder.events$.subscribe({next:event=>{
      if(event.type==='DISCONNECT'){lost();return;}
      if(!ready){
        if(event.type==='FACELETS'&&event.facelets?.length===54)proof();
        return;
      }
      if(event.type==='MOVE'||event.type==='GYRO')emit({...event,capturedAt:capture});
    },error:lost,complete:lost});
    timeout(8000,'No valid cube data. Check the MAC address and try again.');
    await Promise.race([Promise.all([decoder.sendCommand({type:'REQUEST_FACELETS'}),verified]),failure]);
    if(closed||signal.aborted)throw cancelled();
    ready=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
    return {deviceName:'GAN Gen4',deviceMAC:manualMac,
      events$:{subscribe(observer){
        subscribers.add(observer);
        if(closed)queueMicrotask(()=>observer.next({type:'DISCONNECT'}));
        return {unsubscribe:()=>subscribers.delete(observer)};
      }},disconnect:close};
  }catch(error){
    await close();
    if(error?.name==='AbortError')throw error;
    throw Error(typeof error==='string'?error:error?.message||'Unable to connect to the cube.');
  }
}
