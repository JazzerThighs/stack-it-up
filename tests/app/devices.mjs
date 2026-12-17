import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {setImmediate as tick} from 'node:timers/promises';

const dist=new URL('../../dist/',import.meta.url);
const {assets}=JSON.parse(readFileSync(new URL('build-info.json',dist)));
const load=file=>import(new URL(assets+'/'+file,dist));
const {chunkSize,saveDocument,saveStatus}=await load('platform/documents.js');
const {connectGan}=await load('platform/gan.js');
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
const provider=createCubeProvider({native:true,features:async()=>({gan:true}),library:async()=>library,
  transport:async()=>({connectGan})});
await provider.load();
assert(provider.ready,'No navigator.bluetooth is required for a native session');
const unsupported=createCubeProvider({native:true,features:async()=>({gan:false})});
await assert.rejects(unsupported.load(),/Manual/);
assert(!unsupported.ready);
for(const scenario of ['denied','abort','cancel']){
  const abort=new AbortController(),calls=[];
  const task=connectGan({library,channel:()=>({}),onStatus(){},signal:abort.signal,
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
const connection=await connectGan({library,manualMac:device.mac,channel:()=>transport,now:()=>now,all:true,
  onStatus(){},signal:new AbortController().signal,
  picker(root,select){return {add({index}){select(index);},close(){}};},
  async call(cmd,args){
    if(cmd==='cube_scan'){
      assert.equal(args.all,true);
      args.events.onmessage({kind:'found',name:'GAN',index:1});
      return {status:'ready'};
    }
    if(cmd==='cube_connect'){assert.equal(args.index,1);return {mac:null,clock:now};}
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
