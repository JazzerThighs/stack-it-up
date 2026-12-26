import assert from 'node:assert/strict';
import {createBrowserFixture} from '../fixtures/browser.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import {setImmediate as tick} from 'node:timers/promises';

const dist=new URL('../../dist/',import.meta.url);
const {assets}=JSON.parse(readFileSync(new URL('build-info.json',dist)));
const load=file=>import(new URL(assets+'/'+file,dist));
const {chunkSize,saveDocument,saveStatus}=await load('platform/documents.js');
const profiles=JSON.parse(readFileSync(new URL('../../src-tauri/cube-profiles/smartcubes.json',import.meta.url)));
const {connectNativeCube,showPicker}=await load('platform/native-smartcube.js');
const {createCubeProvider}=await load('platform/smartcube.js');
const {createSlicePairing}=await load('input/slice-pairing.js');

const data=Uint8Array.from({length:chunkSize*2+7},(_,i)=>i%251);
for(const scenario of ['abort','disk','cancelled','sharing','saved']){
  const stop=new AbortController(),commands=[],saved=[];
  const result=await saveDocument(new Blob([data]),'family-10-line-20.glb',{
    native:true,signal:stop.signal,
    progress:n=>{if(scenario==='abort'&&n===chunkSize)stop.abort();},
    async call(command,args,options){
      commands.push(command);
      if(command==='begin_file'){
        assert.deepEqual(args,{name:'family-10-line-20.glb',size:data.length});return 'opaque';
      }
      if(command==='append_file'){
        assert(args instanceof Uint8Array&&args.byteLength<=chunkSize);
        assert.deepEqual(options.headers,{'x-transfer':'opaque','x-offset':String(saved.length*chunkSize)});
        if(scenario==='disk')throw Error('Storage full.');
        saved.push(args);return;
      }
      assert.deepEqual(args,{id:'opaque'});
      if(command==='finish_file')return scenario;
      assert.equal(command,'cancel_file');
    },
  });
  if(['abort','disk'].includes(scenario)){
    assert.equal(result.status,scenario==='disk'?'failed':'cancelled');
    assert.deepEqual(commands,['begin_file','append_file','cancel_file']);
  }else{
    assert.equal(result.status,scenario);
    assert.equal(commands.at(-1),'finish_file');
    assert.deepEqual(Buffer.concat(saved),Buffer.from(data));
  }
  assert.equal(saveStatus(result)==='File saved.',scenario==='saved');
}
let download;
assert.equal((await saveDocument('{"test":1}','backup.json',{native:false,browser:file=>download=file})).status,'download');
assert.equal(await download.text(),'{"test":1}');
assert.equal(download.type,'application/json');
console.log('PASS: bounded native transfers, cancellation, retry, storage failure, share and browser fallback.');

const library=await load('vendor/smartcube.js');
const provider=createCubeProvider({native:true,features:async()=>({smartcube:true}),library:async()=>library,
  transport:async()=>({connectNativeCube})});
await provider.load();
assert(provider.ready,'No navigator.bluetooth is required for a native session');
const unsupported=createCubeProvider({native:true,features:async()=>({smartcube:false})});
await assert.rejects(unsupported.load(),/Manual/);
assert(!unsupported.ready);
for(const scenario of ['denied','abort','cancel']){
  const abort=new AbortController(),calls=[];
  const task=connectNativeCube({library,channel:()=>({}),onStatus(){},signal:abort.signal,
    picker(root,select,cancel){queueMicrotask(cancel);return {close(){}};},
    async call(cmd){
      calls.push(cmd);
      if(cmd==='cube_scan'){
        if(scenario==='abort')abort.abort();
        return {status:scenario==='denied'?'denied':'ready'};
      }
    }});
  await assert.rejects(task,scenario==='denied'?/permission denied/:/cancelled/);
  assert.deepEqual(calls,['cube_scan','cube_close']);
}

// Replay the pinned library's recorded GAN 16 ui notifications into the
// packaged production decoder. Keep device identity out of output and fixtures.
const directory=new URL('../../node_modules/smartcube-web-bluetooth/captures/',import.meta.url);
const fixture=readdirSync(directory).find(name=>name.startsWith('fixture_GAN16ui')&&name.endsWith('.json'));
const {traffic,events,device}=JSON.parse(readFileSync(new URL(fixture,directory)));
const packets=traffic.filter(row=>row.op==='notify');
const expected=events.map(row=>row.event).filter(e=>['GYRO','MOVE'].includes(e.type));
let now=4400,writes=0,closed=0,received=[],transport={};
function send(row){
  transport.onmessage({kind:'packet',bytes:[...Buffer.from(row.data,'hex')],at:row.t});
}
const connection=await connectNativeCube({library,manualMac:device.mac,channel:()=>transport,now:()=>now,all:true,
  onStatus(){},signal:new AbortController().signal,
  picker(root,select){return {add({index}){select(index);},close(){}};},
  async call(cmd,args){
    if(cmd==='cube_scan'){
      assert.equal(args.all,true);
      args.events.onmessage({kind:'found',name:'GAN',index:1});
      return {status:'ready'};
    }
    if(cmd==='cube_connect'){assert.equal(args.index,1);return {...profiles[0],name:device.name,mac:null,clock:now};}
    if(cmd==='cube_write'){
      if(!writes++){
        assert.equal(Buffer.from(args.bytes).toString('hex'),traffic.find(t=>t.op==='write').data.toLowerCase());
        now=4600;packets.slice(0,2).forEach(send);
      }
      return;
    }
    assert.equal(cmd,'cube_close');closed++;
  }});
connection.events$.subscribe({next:e=>received.push(e)});
for(let i=2;i<packets.length;i+=20){
  const batch=packets.slice(i,i+20);
  now=batch.at(-1).t+350;
  batch.forEach(send);
  await tick();
}
const fields=({type,move,cubeTimestamp,quaternion,velocity,serial,direction,face})=>
  ({type,move,cubeTimestamp,quaternion,velocity,serial,direction,face});
assert.equal(received.length,expected.length);
for(const [i,event] of received.entries()){
  assert.deepEqual(fields(event),fields(expected[i]),'Decoded event '+i);
  assert(event.capturedAt>0&&event.capturedAt<=now&&(!i||event.capturedAt>=received[i-1].capturedAt));
}
transport.onmessage({kind:'lost'});
await connection.disconnect();
send(packets.at(-1));await tick();
assert.equal(received.length,expected.length+1);
assert.equal(received.at(-1).type,'DISCONNECT');
assert.equal(closed,1);
console.log('PASS: GAN 16 ui replay, '+expected.filter(e=>e.type==='MOVE').length+' moves and '+
  expected.filter(e=>e.type==='GYRO').length+' motion events in order, disconnect and stale packet rejection.');

// Run the package's capture through the real decoder behind the installed-app
// transport. Only the OS calls are simulated. Never print a device address.
async function replay({traffic,events,device,protocol},profile,file){
  const prefix=protocol.id;
  const initial=traffic.find(t=>t.op==='read');
  const packets=traffic.filter(t=>t.op==='notify'&&t.characteristic.toLowerCase()===profile.state&&
    (profile.command||t.data.length===40&&t.t>initial.t));
  const started=traffic.find(t=>t.op==='marker'&&t.data==='connected')?.t;
  const channel={},abort=new AbortController(),reports=[],writes=[],statuses=[];
  let clock=0,connection,error,closed=0,subscribed=false;
  const name=prefix==='giiker'?'':device.name;
  const opened=connectNativeCube({library,channel:()=>channel,now:()=>clock,signal:abort.signal,
    onStatus:status=>statuses.push(status),onMacRequired(){throw Error('Unexpected address prompt');},
    picker(root,select){return {add({index}){select(index);},close(){}};},
    async call(cmd,args){
      if(cmd==='cube_scan'){
        args.events.onmessage({kind:'found',index:0,name});
        return {status:'ready'};
      }
      if(cmd==='cube_connect')return {...profile,clock,name,mac:device.mac,
        initial:initial&&Array.from(Buffer.from(initial.data,'hex'))};
      if(cmd==='cube_write'){
        writes.push(args.bytes);
        return;
      }
      assert.equal(cmd,'cube_close');closed++;
    }}).then(link=>{connection=link;},e=>{error=e;});
  await tick();
  for(const row of packets){
    if(error)break;
    // Match the recording's subscription boundary. The capture includes
    // initialization traffic before it starts logging public decoder events.
    if(!subscribed&&(started==null?!!connection:row.t>=started)){
      assert(connection,'Unverified at the start of '+prefix);
      connection.events$.subscribe({next:e=>reports.push(e)});
      subscribed=true;
    }
    clock=row.t;
    channel.onmessage({kind:'packet',at:clock,bytes:[...Buffer.from(row.data,'hex')]});
    await tick();
  }
  if(!connection&&!error)abort.abort();
  await opened;
  if(error)throw error;
  await connection.disconnect();
  const moves=reports.filter(e=>e.type==='MOVE').map(e=>e.move);
  const expected=events.filter(e=>e.event.type==='MOVE').map(e=>e.event.move);
  const poses=reports.filter(e=>e.type==='GYRO');
  const gyro=poses.length;
  const expectedGyro=events.map(e=>e.event).filter(e=>e.type==='GYRO');
  assert.equal(closed,1);
  // Three earlier 2x2 captures predate move support in the recorder.
  // Use the pinned library's my22.moves.replay and my22.replay expectations.
  if(started==null){
    assert(file.endsWith('moyu32_2026-10-16.json')&&events.length===0);
    assert(connection.capabilities.gyroscope&&gyro>0&&!moves.length&&writes.length>0);
    return {moves:0,gyro:0,unscoredMotion:gyro};
  }
  if(file.endsWith('moyu32_2026-10-16T14-40-37.json')){
    assert.equal(moves.length,98);
    assert(moves.every(move=>/^[URF]'?$/.test(move)));
  }else if(file.endsWith('moyu32_2026-10-16T14-45-36.json')){
    assert.deepEqual(moves,['R',"R'",'U',"U'",'F',"F'"]);
  }else assert.deepEqual(moves,expected,prefix+' moves and directions');
  assert.equal(gyro,expectedGyro.length,prefix+' motion count');
  // JSON recordings lose the sign of zero on axis flips.
  const vector=v=>v&&Object.fromEntries(Object.entries(v).map(([k,x])=>[k,x===0?0:x]));
  for(const [i,pose] of poses.entries()){
    assert.deepEqual(vector(pose.quaternion),expectedGyro[i].quaternion,prefix+' orientation '+i);
    assert.deepEqual(vector(pose.velocity),expectedGyro[i].velocity,prefix+' velocity '+i);
  }
  assert.equal(connection.capabilities.gyroscope,gyro>0,prefix+' detected motion');
  assert(reports.every((e,i)=>Number.isFinite(e.capturedAt)&&(!i||e.capturedAt>=reports[i-1].capturedAt)));
  assert.equal(Boolean(writes.length),Boolean(profile.command));
  assert(writes.every(a=>profile.writes.includes(a.length)||(a.length===1&&profile.single?.includes(a[0]))));
  assert.doesNotMatch(statuses.join(' '),brands);
  return {moves:moves.length,gyro};
}

const brands=/\b(?:GAN\w*|Giiker|GoCube|Rubiks|MoYu\w*|QiYi|XMD)\b/i;
assert.equal(library.getRegisteredProtocols().length,6,'Review the adapter inventory when upgrading');
let turns=0,samples=0,recordings=0,unscored=0;
for(const file of readdirSync(directory).filter(name=>name.endsWith('.json')&&name!==fixture)){
  const capture=JSON.parse(readFileSync(new URL(file,directory)));
  const matches=profiles.filter(p=>capture.traffic.some(row=>row.op==='notify'&&
    row.service.toLowerCase()===p.service&&row.characteristic.toLowerCase()===p.state));
  assert.equal(matches.length,1,'Each capture needs one allowed service and characteristic');
  const result=await replay(capture,matches[0],file);
  unscored+=result.unscoredMotion??0;
  turns+=result.moves;samples+=result.gyro;recordings++;
}
assert.deepEqual([recordings,turns,samples],[16,481,3604]);
console.log('PASS: '+recordings+' additional captures across five adapters, '+turns+' moves, '+samples+' matched motion reports and '+unscored+' motion reports without reference values.');

// No hardware recording exists for the notification-only adapter. Exercise
// its public decoder without seeding internal face angles or sending writes.
// Three 3/9 increments complete a quarter turn and return to the starting detent.
const stream=profiles.find(p=>p.verifyByTurn);
assert(stream?.motion && !stream.command && !stream.address && !stream.writes.length);
const increments=move=>{
  const face='DLBRFU'.indexOf(move[0]),delta=move.endsWith("'")?256-108:108;
  return [3,...[1,2,3].flatMap(t=>[0,0,t,0,face,delta])];
};
const sensor=new Uint8Array(20);
new DataView(sensor.buffer).setFloat32(4,1,true);
for(const scenario of ['no sensor','sensor','cancel','lost']){
  const events={},statuses=[],reports=[],stop=new AbortController();
  let connection,clock=0,closes=0;
  const open=connectNativeCube({library,channel:()=>events,now:()=>clock,signal:stop.signal,
    onStatus:message=>statuses.push(message),onMacRequired:()=>assert.fail('Address prompt'),
    picker(root,select){select(0);return {close(){}};},
    async call(command){
      if(command==='cube_scan')return {status:'ready'};
      if(command==='cube_connect')return {...stream,clock,name:'MHC_TEST',motion:scenario==='no sensor'?null:stream.motion};
      assert.equal(command,'cube_close','Notification-only link must never issue a command');closes++;
    }}).then(link=>connection=link);
  const send=(bytes,channel='state')=>events.onmessage({kind:'packet',bytes,channel,at:++clock});
  await tick();
  assert.match(statuses.at(-1),/quarter turn/);
  send([...sensor],'motion');
  send(increments('F'),'unknown');
  send(increments('U').slice(0,-1));
  await tick();
  assert.equal(connection,undefined);
  assert.match(statuses.at(-1),/quarter turn/);
  send(increments('F'));await tick();
  assert.equal(connection,undefined,'One turn and the synthesized state are insufficient');
  assert.match(statuses.at(-1),/Undo/);
  if(scenario==='cancel'||scenario==='lost'){
    if(scenario==='cancel')stop.abort();else events.onmessage({kind:'lost'});
    await assert.rejects(open,scenario==='cancel'?/cancelled/:/disconnected/);
    send(increments("F'"));await tick();
    assert.equal(closes,1);assert.equal(connection,undefined);continue;
  }
  send(increments("F'"));await open;
  assert.doesNotMatch(statuses.join(' '),brands);
  assert.equal(connection.capabilities.gyroscope,scenario==='sensor');
  connection.events$.subscribe({next:event=>reports.push(event)});
  const sequence=[...'URFDLB'].flatMap(f=>[f,f+"'"]);
  for(const move of sequence){
    send(increments(move));
    send([...sensor],'motion');
  }
  await tick();
  assert.deepEqual(reports.filter(e=>e.type==='MOVE').map(e=>e.move),sequence);
  const poses=reports.filter(e=>e.type==='GYRO');
  assert.equal(poses.length,scenario==='sensor'?12:0);
  assert(poses.every(e=>e.quaternion.w===1));
  assert(reports.every((e,i)=>i===0||e.capturedAt>reports[i-1].capturedAt));
  await connection.disconnect();
  const count=reports.length;
  send(increments('U'));send([...sensor],'motion');await tick();
  assert.equal(reports.length,count);
  assert.equal(closes,1);
}
console.log('PASS: synthetic sixth adapter, turn/undo proof, both directions on six faces, optional motion, cancellation and stale packets.');

const element=()=>({children:[],setAttribute(){},close(){},showModal(){},append(el){this.children.push(el);},replaceChildren(...items){this.children=items;}});
const dialog=element();
let selected;
const picker=showPicker({getElementById:()=>dialog,createElement:element},i=>selected=i,()=>{});
const [heading,info,devices]=dialog.children;
assert.equal(heading.textContent,'Choose a cube');
assert.equal(info.textContent,'Looking for nearby cubes…');
for(const [index,name] of ['','','Same','Same'].entries())picker.add({index,name});
assert.equal(new Set(devices.children.map(node=>node.textContent)).size,4);
picker.add({index:0,name:'Advertised name'});
assert.equal(devices.children.length,4);
assert.match(devices.children[0].textContent,/Advertised name/);
devices.children[3].onclick();assert.equal(selected,3);picker.close();

for(const [result,reason,needsMac=false] of [
  [{status:'unsupported'},/supported smartcube/],
  [{status:'ambiguous'},/Multiple/],
  [{status:'denied'},/permission denied/],
  [{service:'unknown',state:'unknown',clock:0},/supported smartcube/],
  [{...profiles[0],clock:0},/MAC address/,true],
  [{...profiles.find(p=>!p.command&&!p.verifyByTurn),initial:[],clock:0},/supported smartcube/],
  [{...stream,command:stream.state,clock:0},/supported smartcube/],
  [{...stream,motion:stream.state,clock:0},/supported smartcube/],
  [null,/disconnected/],
]){
  let requested=false,closes=0;
  const channel={};
  const task=connectNativeCube({library,channel:()=>channel,signal:new AbortController().signal,
    onStatus:message=>assert.doesNotMatch(message,brands),onMacRequired:()=>requested=true,
    picker(root,select){select(0);return {close(){}};},
    async call(cmd){
      if(cmd==='cube_scan')return {status:'ready'};
      if(cmd==='cube_connect'){
        if(!result)channel.onmessage({kind:'lost'});
        return result;
      }
      assert.equal(cmd,'cube_close');closes++;
    }});
  await assert.rejects(task,error=>{
    assert.match(error.message,reason);
    assert.doesNotMatch(error.message,brands);
    return true;
  });
  assert.equal(requested,needsMac);
  assert.equal(closes,1);
}
console.log('PASS: picker labels, duplicate and missing names, automatic addresses, unsupported device, ambiguous services, denied permission and link loss.');

const emitted=[];
const pairing=createSlicePairing({emit:e=>emitted.push(e),windowMs:()=>60,wideWindowMs:()=>100,
  now:()=>2000,setTimer:()=>1,cancelTimer(){}});
pairing.push([0],{localTimestamp:1900,capturedAt:1500});
pairing.push([16],{localTimestamp:1900,capturedAt:1530});
assert.deepEqual(emitted.pop().moves,[0,16],'same delivery time, separate native captures');
pairing.push([0],{localTimestamp:1900,capturedAt:1600});
pairing.push([16],{localTimestamp:1901,capturedAt:1720});
assert.deepEqual(emitted.pop().moves,[0],'two delayed packets outside slice window');
pairing.clear();
pairing.push([0],{localTimestamp:null,capturedAt:1800});
assert.deepEqual(emitted.pop().moves,[0],'recovered move has no local clock');
pairing.gyro([0,0,0,1],{x:0,y:0,z:0},true,1801);
pairing.gyro([0,0,0,1],{x:4,y:0,z:0},false,1811);
pairing.push([4],{localTimestamp:1950,capturedAt:1830});
pairing.push([1],{localTimestamp:1951,capturedAt:1990});
assert.equal(emitted.pop().wide,true);
console.log('PASS: delayed capture timing, recovered moves and uncoalesced velocity bursts.');

// Exercise the packaged settings, picker, provider, decoder and calibration
// together. Reorder real captured reports into the guided face/undo sequence.
{
  const {bindBluetoothControls}=await load('ui/bluetooth-controls.js');
  const html=readFileSync(new URL('index.html',dist),'utf8');
  assert.doesNotMatch(html.match(/<fieldset id="cubeInputSettings">[\s\S]*?<\/fieldset>/)[0],brands);
  const {document:root,$}=createBrowserFixture(html,{defaultValue:''});
  const motion=['bluetoothMonitorOpen','bluetoothGyroReset','packingGyroReset'].map($);
  const pointers={};
  root.addEventListener=(type,listener)=>{pointers[type]=listener;};
  root.querySelectorAll=selector=>selector==='[data-cube-motion]'?motion:[];
  const file=readdirSync(directory).find(name=>name.startsWith('fixture_Giiker'));
  const {traffic,events}=JSON.parse(readFileSync(new URL(file,directory)));
  const read=traffic.find(t=>t.op==='read');
  const frames=traffic.filter(t=>t.op==='notify'&&t.t>read.t&&t.data.length===40);
  const sequence=events.filter(e=>e.event.type==='MOVE').map(e=>e.event.move);
  const initial=[...Buffer.from(read.data,'hex')];
  const channels=[],played=[];
  let result={...profiles[0],clock:0},respond=false;
  const uiProvider=createCubeProvider({native:true,features:async()=>({smartcube:true}),library:async()=>library,
    transport:async()=>({connectNativeCube:options=>connectNativeCube({...options,
      channel:()=>{channels.push({});return channels.at(-1);},
      async call(command,args){
        if(command==='cube_scan'){
          args.events.onmessage({kind:'found',index:0,name:''});
          return {status:'ready'};
        }
        if(command==='cube_connect')return result;
        if(command==='cube_write'){
          if(respond){
            respond=false;
            for(const row of packets.slice(0,2))
              channels.at(-1).onmessage({kind:'packet',at:0,bytes:[...Buffer.from(row.data,'hex')]});
          }
          return;
        }
        assert.equal(command,'cube_close');
      }})})});
  const board={performTurn:async m=>{played.push(m);return true;}};
  let orientation=[1,0,0,0,1,0,0,0,1];
  const controls=bindBluetoothControls({root,provider:uiProvider,active:()=>false,explorerTurnTarget:()=>board,
    orientation:()=>orientation,rotate(value){
      assert(result.motion,'A turn-only cube must leave camera control to the player');
      orientation=value;
    }});
  $('gameInputSource').value='bluetooth';
  await $('gameInputSource').listeners.change();
  async function pair(){
    $('bluetoothConnect').listeners.click();await tick();
    $('cubePicker').children[2].children[0].onclick();await tick();
    assert.doesNotMatch($('bluetoothStatus').textContent,brands);
  }
  assert($('bluetoothAddress').hidden);
  await pair();
  assert(!$('bluetoothAddress').hidden);
  assert(!$('bluetoothConnect').disabled);
  // The radio is connected and reports a plausible address, but the cube
  // never returns a valid state. Advance just the verification deadline.
  result={...profiles[0],clock:0,name:device.name,mac:'00:00:00:00:00:00'};
  const schedule=globalThis.setTimeout;
  let expire;
  try{
    globalThis.setTimeout=(fn,ms,...args)=>{
      if(ms===8000){expire=fn;return;}
      return schedule(fn,ms,...args);
    };
    await pair();
    assert($('bluetoothAddress').hidden&&$('bluetoothConnect').disabled);
    assert.equal(typeof expire,'function');
    expire();await tick();
  }finally{globalThis.setTimeout=schedule;}
  assert.match($('bluetoothStatus').textContent,/Verification timed out.*MAC address/);
  assert(!$('bluetoothAddress').hidden&&!$('bluetoothConnect').disabled);
  const attempts=channels.length;
  $('bluetoothMac').value='12:34';
  $('bluetoothConnect').listeners.click();await tick();
  assert.equal(channels.length,attempts);
  assert(!$('bluetoothAddress').hidden);
  assert.match($('bluetoothStatus').textContent,/12 digits/);
  $('bluetoothMac').value=device.mac;
  respond=true;
  await pair();
  assert(!$('cubeCalibration').hidden,$('bluetoothStatus').textContent);
  assert($('bluetoothAddress').hidden&&!$('bluetoothMac').value);
  assert.deepEqual(played,[]);
  await controls.disconnect();
  console.log('PASS: a silent link reveals the MAC field, rejects partial input and verifies a manual retry with recorded data.');
  result={...profiles.find(p=>!p.command&&!p.verifyByTurn),clock:0,initial};
  await pair();
  assert($('bluetoothAddress').hidden&&motion.every(node=>node.hidden));
  assert(!/neutral|gyro/i.test($('calibrationSteps').textContent));
  assert(!$('cubeCalibration').hidden);
  const sendMove=async (channel,move)=>{
    const bytes=[...Buffer.from(frames[sequence.indexOf(move)].data,'hex')];
    channel.onmessage({kind:'packet',at:performance.now(),bytes});await tick();
  };
  const align=async()=>{
    for(const move of ['U',"U'",'F',"F'",'R',"R'"])await sendMove(channels.at(-1),move);
    assert($('cubeCalibration').hidden,$('cubeCalibrationStatus').textContent);
    assert(!$('bluetoothUfrReset').disabled&&$('bluetoothGyroReset').disabled);
  };
  await align();assert.deepEqual(played,[]);
  const previous=channels.at(-1);
  await sendMove(previous,'U');
  assert.equal(played.length,1);
  previous.onmessage({kind:'lost'});await tick();
  await pair();await align();
  await sendMove(previous,'F');
  await sendMove(channels.at(-1),'U');
  assert.deepEqual(played,[played[0],played[0]]);
  await controls.disconnect();
  console.log('PASS: packaged turn-only controls, address retry, calibration isolation, one packing turn and stale-channel rejection on reconnect.');

  // Switch from the recorded turn-only device to the multi-channel adapter.
  // The two setup moves must not be mistaken for the first calibration pair.
  const packet=async(bytes,channel='state')=>{
    channels.at(-1).onmessage({kind:'packet',channel,at:performance.now(),bytes});await tick();
  };
  for(const withSensor of [true,false]){
    result={...stream,name:'MHC_TEST',motion:withSensor?stream.motion:null,clock:0};
    const before=played.length;
    await pair();
    assert.match($('bluetoothStatus').textContent,/quarter turn/);
    assert($('cubeCalibration').hidden&&$('bluetoothCalibrate').disabled);
    await packet(increments('U'));
    assert.match($('bluetoothStatus').textContent,/Undo/);
    await packet(increments("U'"));
    assert.match($('cubeCalibrationStatus').textContent,/Step 1/);
    assert(motion.every(node=>node.hidden===!withSensor));
    if(withSensor)await packet([...sensor],'motion');
    for(const move of ['U',"U'",'F',"F'",'R',"R'"])await packet(increments(move));
    if(withSensor){
      assert.match($('cubeCalibrationStatus').textContent,/Step 4/);
      const canvas={matches:()=>true};
      const drag={pointerId:4,target:canvas,composedPath:()=>[canvas],preventDefault(){},stopImmediatePropagation(){}};
      pointers.pointerdown({...drag,clientX:50,clientY:60});
      pointers.pointermove({...drag,clientX:72,clientY:65});
      pointers.pointerup(drag);
      await packet([...sensor],'motion');
      assert(!$('calibrationConfirm').disabled);
      $('calibrationConfirm').listeners.click();
    }
    assert($('cubeCalibration').hidden&&!$('bluetoothUfrReset').disabled);
    assert.equal($('bluetoothGyroReset').disabled,!withSensor);
    assert.equal(played.length,before);
    await packet(increments('U'));
    assert.deepEqual(played.slice(before),[played[0]]);
    await controls.disconnect();
    assert(motion.every(node=>node.hidden));
  }
  console.log('PASS: verification, U/F/R, optional neutral-angle drag, one board turn and sensor visibility after switching cubes.');
}

{
  // A browser decoder can mention a model in diagnostics. Only report the
  // connection stage and recovery action in the app.
  const secure=Object.getOwnPropertyDescriptor(globalThis,'isSecureContext');
  const bluetooth=Object.getOwnPropertyDescriptor(globalThis.navigator,'bluetooth');
  Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
  Object.defineProperty(globalThis.navigator,'bluetooth',{configurable:true,value:{}});
  try{
    let needAddress=false,requested=false,closed=0,observer;
    const statuses=[];
    const browser=createCubeProvider({native:false,library:async()=>({
      async connectSmartCube(options){
        options.onStatus('GAN Gen4 diagnostic');
        if(!requested){
          requested=true;
          throw Error('GAN device failed');
        }
        return {capabilities:{facelets:true,gyroscope:false},protocol:{id:'gocube'},
          async disconnect(){closed++;},
          events$:{subscribe(o){observer=o;return {unsubscribe(){observer=null;}};}},
          async sendCommand(){observer.next({type:'FACELETS',facelets:[...'URFDLB'].map(f=>f.repeat(9)).join('')});}};
      },
    })});
    await browser.load();
    const start=()=>browser.connect({onStatus:s=>statuses.push(s),onMacRequired:()=>{needAddress=true;}});
    await assert.rejects(start(),e=>/Manual/.test(e.message)&&!brands.test(e.message));
    assert.doesNotMatch(statuses.join(' '),brands);
    assert(!needAddress);
    const task=start();
    await tick();
    assert(observer,'A cached solved state is not proof of live input');
    browser.cancel();
    await assert.rejects(task,e=>e.name==='AbortError');
    assert.equal(closed,1);
    assert.equal(observer,null);

    // A notification-only browser connection must prompt the player. A
    // synthesized state, motion or one turn alone cannot enable board input.
    const turnsOnly=createCubeProvider({native:false,library:async()=>({
      async connectSmartCube(){
        return {capabilities:{facelets:false,gyroscope:false},async disconnect(){closed++;},
          events$:{subscribe(o){observer=o;return {unsubscribe(){observer=null;}};}}};
      },
    })});
    await turnsOnly.load();
    const checking=turnsOnly.connect({onStatus:s=>statuses.push(s)});
    await tick();
    assert.match(statuses.at(-1),/quarter turn/);
    observer.next({type:'FACELETS',facelets:[...'URFDLB'].map(f=>f.repeat(9)).join('')});
    observer.next({type:'MOVE',move:'R2'});
    observer.next({type:'GYRO',quaternion:{x:0,y:0,z:0,w:1}});
    await tick();
    assert.match(statuses.at(-1),/quarter turn/);
    observer.next({type:'MOVE',move:'L'});
    observer.next({type:'MOVE',move:"U'"});
    await tick();
    assert.match(statuses.at(-1),/Undo/);
    observer.next({type:'MOVE',move:'U'});
    const link=await checking;
    assert.equal(observer,null);
    const played=[];
    const sub=link.events$.subscribe({next:event=>played.push(event.move)});
    observer.next({type:'MOVE',move:'D'});
    assert.deepEqual(played,['D']);
    sub.unsubscribe();await link.disconnect();assert.equal(closed,2);
    assert.doesNotMatch(statuses.join(' '),brands);
  }finally{
    if(secure)Object.defineProperty(globalThis,'isSecureContext',secure);else delete globalThis.isSecureContext;
    if(bluetooth)Object.defineProperty(globalThis.navigator,'bluetooth',bluetooth);else delete globalThis.navigator.bluetooth;
  }
  console.log('PASS: brand-neutral browser failure, cancellation and notification-only turn verification.');
}
