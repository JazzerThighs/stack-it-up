import {distribution} from './metrics.js';
import {quality} from '../platform/quality.js';

export function environment(){
  const view=globalThis;
  return {
    userAgent:view.navigator?.userAgent,hardwareConcurrency:view.navigator?.hardwareConcurrency,
    deviceMemoryGiB:view.navigator?.deviceMemory??null,devicePixelRatio:view.devicePixelRatio||1,
    viewport:{width:view.innerWidth,height:view.innerHeight},reducedMotion:!!view.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    quality:quality.choice,effectiveQuality:quality.effective,pixelRatio:quality.pixelRatio,
  };
}
export function graphics(gl){
  try{
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
      vendor:gl.getParameter(ext?.UNMASKED_VENDOR_WEBGL??gl.VENDOR)};
  }catch{return {};}
}
export async function deviceSample(){
  const atMs=performance.now(),pageHeapBytes=performance.memory?.usedJSHeapSize??null;
  let native;
  try{native=await globalThis.__TAURI__?.core.invoke('device_sample');}catch{}
  return {atMs,pageHeapBytes,...native};
}

// Sampling follows existing draw submissions. No extra animation loop.
// Each view has its own interval series so a split board cannot double FPS.
export function createRuntime({now=()=>performance.now(),sample=deviceSample}={}){
  const startup={},workers={catalog:0,geometry:0,path:0,forecast:0,print:0};
  let mode,paused=false,active=null,timer;
  const stamp=name=>{startup[name]??=now();};
  const count=()=>Object.values(workers).reduce((a,b)=>a+b,0);
  const heap=()=>globalThis.performance?.memory?.usedJSHeapSize??null;
  function boundary(){
    if(active)for(const view of Object.values(active.views))view.last=null;
  }
  function worker(type,change){
    workers[type]+=change;
    if(active)active.peakWorkers=Math.max(active.peakWorkers,count());
  }
  function capture(){
    const run=active;
    if(!run||paused||run.sampling||run.samples.length>=400)return;
    run.sampling=Promise.resolve(sample()).then(value=>{
      run.samples.push({...value,workers:{...workers}});
    }).catch(()=>{}).finally(()=>{run.sampling=null;});
  }
  function start(build){
    if(active)return;
    const at=now();
    active={schema:1,kind:'StackItUp-session-performance',build,environment:environment(),
      started:new Date().toISOString(),startMs:at,startMode:mode,views:{},samples:[],queries:[],
      switches:0,pauses:0,pausedMs:0,pausedAt:paused?at:null,peakWorkers:count(),losses:0,restores:0,
      uploads:0,uploadBytes:0,peakPageHeapBytes:heap(),workersAtStart:{...workers}};
    capture();timer=setInterval(capture,5000);timer.unref?.();
  }
  async function stop(){
    const run=active;
    if(!run)return null;
    clearInterval(timer);
    capture();
    active=null;
    const end=now();
    if(run.pausedAt!=null)run.pausedMs+=end-run.pausedAt;
    run.foregroundMs=end-run.startMs-run.pausedMs;
    run.finished=new Date().toISOString();
    run.startup={...startup};
    run.workersAtEnd={...workers};
    for(const entry of Object.values(run.views)){
      entry.frameMs=distribution(entry.intervals);
      delete entry.intervals;delete entry.last;
    }
    await run.sampling;
    delete run.sampling;delete run.pausedAt;
    run.queryMs=distribution(run.queries);
    run.peakHostResidentBytes=Math.max(0,...run.samples.map(s=>s.hostResidentBytes||0))||null;
    run.scope='Intervals between draw submissions per canvas, including foreground idle gaps. Pauses and screen changes break timing series. Host resident bytes exclude separate WebView processes. Vertex and coverage uploads exclude texture and driver allocations.';
    return run;
  }
  function draw(view,profiles){
    if(!mode||paused)return;
    const id=view.displayId||mode+(view.isStack?'Stack':'Active');
    if(view.geometry && view.geometry.readyKey!==view.geometry.base?.key)return;
    if(!Object.hasOwn(startup,id))stamp(id);
    if(!active)return;
    const at=now(),all=active.views;
    const v=all[id]??={draws:0,intervals:[],last:null,omitted:0,exploded:0,clearing:0,retainedTurns:0,crystalHologram:0};
    if(v.last!=null){
      if(v.intervals.length<240000)v.intervals.push(at-v.last);
      else v.omitted++;
    }
    v.last=at;v.draws++;
    v.width=view.canvas.width;v.height=view.canvas.height;
    if(view.explode?.enabled)v.exploded++;
    if(view.currentAnimation?.kind==='turn'&&(view.assembly==='retained'||view.assembly?.fragments==='whole'))v.retainedTurns++;
    if(view.stackEvent?.kind===2&&view.stackPackets)v.clearing++;
    if(profiles.some(p=>p?.surfaceShader==='crystal'&&p.illustrationShader==='hologram'))v.crystalHologram++;
    if(active.environment.renderer===undefined)Object.assign(active.environment,{renderer:null},graphics(view.gl));
    if(v.draws%60===1)active.peakPageHeapBytes=Math.max(active.peakPageHeapBytes||0,heap()||0)||null;
  }
  return {start,stop,stamp,draw,worker,get recording(){return !!active;},get startup(){return {...startup};},
    get workers(){return {...workers};},
    screen(next){if(mode!==next){boundary();if(active)active.switches++;mode=next;}},
    pause(value){
      if(value===paused)return;
      paused=value;boundary();
      if(!active)return;
      if(value){active.pauses++;active.pausedAt=now();}
      else{active.pausedMs+=now()-active.pausedAt;active.pausedAt=null;capture();}
    },
    query(ms){if(!Object.hasOwn(startup,'firstQueryMs')){startup.firstQueryMs=ms;stamp('catalogReady');}
      if(active&&active.queries.length<2048)active.queries.push(ms);},
    recovery(ok){boundary();if(active)active[ok?'restores':'losses']++;},
    upload(bytes){if(active){active.uploads+=2;active.uploadBytes+=bytes;}},
  };
}
export const runtime=createRuntime();
