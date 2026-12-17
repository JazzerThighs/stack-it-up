import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isMainThread,Worker as Thread,parentPort,workerData} from 'node:worker_threads';
import {createBrowserFixture} from '../fixtures/browser.mjs';

const dist=new URL('../../dist/',import.meta.url);
const build=JSON.parse(readFileSync(new URL('build-info.json',dist)));
const base=new URL(build.assets+'/',dist);
const load=path=>import(new URL(path,base));
if(!isMainThread){
  globalThis.self={postMessage:(value,transfer)=>parentPort.postMessage(value,transfer)};
  globalThis.fetch=async url=>{
    assert(url.href.startsWith(base.href));
    const data=readFileSync(url);
    return new Response(data);
  };
  await import(workerData);
  parentPort.on('message',data=>self.onmessage({data}));
}else await main();

async function main(){
  const {createQuality}=await load('platform/quality.js');
  const values=new Map();
  const prefs={storage:()=>({getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}),ratio:()=>3,coarse:()=>true};
  const settings=createQuality(prefs);
  assert.equal(settings.pixelRatio,1.5);
  assert.equal(createQuality({...prefs,coarse:()=>false}).pixelRatio,2);
  assert(settings.set('saver'));assert(!settings.motion);assert.equal(settings.pixelRatio,1);
  const restored=createQuality(prefs);assert.equal(restored.choice,'saver');
  restored.set('full');assert.equal(restored.pixelRatio,2);assert(restored.motion);
  assert.throws(()=>restored.set('other'));
  const denied=createQuality({storage(){throw Error('blocked');}});
  assert(!denied.set('saver'));assert(!denied.motion);
  assert.equal(values.size,1);
  assert(![...values.keys()][0].includes('appearance'));
  console.log('PASS: adaptive backing scales, explicit full quality, local-only saver and blocked storage.');

  const {createRuntime,runtime}=await load('performance/runtime.js');
  let clock=10;
  const r=createRuntime({now:()=>clock,sample:async()=>({hostResidentBytes:123})});
  r.screen('game');r.start('test');
  const v={canvas:{width:200,height:120}},p=[{surfaceShader:'crystal',illustrationShader:'hologram'}];
  r.draw(v,p);clock+=10;r.draw(v,p);r.pause(true);clock+=500;r.draw(v,p);r.pause(false);
  r.draw(v,p);clock+=20;r.draw(v,p);
  r.screen('solver');r.worker('geometry',1);r.worker('catalog',1);
  const left={...v,displayId:'practiceLeft'},right={...v,displayId:'practiceRight'};
  r.draw(left,p);r.draw(right,p);clock+=16;r.draw(left,p);r.draw(right,p);
  r.upload(64);r.query(15);r.worker('geometry',-1);r.recovery(false);r.recovery(true);
  const result=await r.stop();
  assert.equal(result.peakWorkers,2);assert.equal(result.workersAtEnd.geometry,0);
  assert.equal(result.peakHostResidentBytes,123);
  assert.equal(result.restores,1);assert.equal(result.losses,1);
  assert.equal(result.switches,1);assert.equal(result.pausedMs,500);
  assert.equal(result.foregroundMs,46);assert.equal(result.uploadBytes,64);
  assert.equal(result.queryMs.p95,15);
  assert.equal(result.views.gameActive.crystalHologram,4);
  assert.deepEqual(result.views.gameActive.frameMs,{count:2,p50:10,p95:20,max:20});
  for(const id of ['practiceLeft','practiceRight'])assert.equal(result.views[id].frameMs.p50,16);
  console.log('PASS: split-canvas timing, background exclusion, recovery, uploads and worker counts.');

  const workers=new Set();
  class Worker{
    constructor(url){
      this.thread=new Thread(new URL(import.meta.url),{workerData:String(url)});
      this.thread.on('message',data=>this.onmessage?.({data}));
      this.thread.on('error',error=>this.onerror?.(error));
      workers.add(this);
    }
    postMessage(data){this.thread.postMessage(data);}
    terminate(){workers.delete(this);return this.thread.terminate();}
  }
  const page=createBrowserFixture(readFileSync(new URL('performance/index.html',base),'utf8'),{globals:{
    matchMedia:()=>({matches:false}),Worker,requestAnimationFrame:cb=>setImmediate(()=>cb(performance.now()+220)),
    cancelAnimationFrame:clearImmediate,devicePixelRatio:2,
  }});
  page.install();
  page.document.getElementById=id=>page.elements.get(id)??null;
  try{
    const {runBenchmark}=await load('performance/benchmark.js');
    const host=page.$('cube'),cycles=process.argv.includes('--full')?15:1;
    const report=await runBenchmark({host,build,cycles});
    assert(report.completed,report.errors.join('\n'));
    assert.equal(report.filterChanges.length,10);
    assert.deepEqual(report.scenarios.map(s=>s.familyId),[1282,310]);
    for(const s of report.scenarios){
      assert.equal(s.completedCycles,cycles);
      assert.equal(s.playbackLatencyMs.count,6*cycles);
      assert.equal(s.afterDestroy.liveBuffers,0);
      assert(s.afterDestroy.peakBufferBytes>0);
      assert.equal(s.bufferPlateau,cycles===15?true:null);
      assert(s.samples.some(s=>s.label==='size-40'));
      assert(s.samples.some(s=>s.label==='size-100'));
    }
    assert.equal(workers.size,0);
    assert.equal(runtime.workers.catalog+runtime.workers.geometry,0);
    const abort=new AbortController();
    const partial=await runBenchmark({host,build,cycles:1,signal:abort.signal,progress:(_,n)=>{if(n)abort.abort('hidden');}});
    assert.equal(partial.completed,false);assert(partial.invalidatedByHiddenTab);
    assert.equal(workers.size,0);
    console.log('PASS: '+cycles+' cycles per family with built workers, catalog and Wasm, filter changes, buffer cleanup and interrupted run (simulated RAF and WebGL).');
  }finally{
    for(const worker of workers)worker.terminate();
    page.restore();
  }
}
