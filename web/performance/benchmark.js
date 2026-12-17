// This page owns its renderer, catalog and ephemeral preferences. The main
// application's profile, controllers and saved positions are never imported.
import {distribution,observeBuffers,bufferPlateau} from './metrics.js';
import {environment,graphics,deviceSample,runtime} from './runtime.js';
import {PackingCube} from '../explorer/cube-view.js';
import {createPackingClient} from '../explorer/data-client.js';
import {packingCells,canonicalColor} from '../explorer/model.js';
import {visualSettings} from '../render/visual-settings.js';

const path=[0,2,4,19,17,15];
const check=(ok,message)=>{if(!ok)throw Error(message);};
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
export async function runBenchmark({host,build,cycles=15,signal,progress=()=>{},errors=[],
    makeClient=createPackingClient,makeView=(host,options)=>new PackingCube(host,options)}){
  const report={schema:1,plateauCycles:[10,15],build,started:new Date().toISOString(),
    scenarios:[],cycles:{jelly:cycles},errors,environment:environment(),samples:[],longTasks:[],
    scope:'Isolated production packing renderer and data worker. User games are excluded.',
    latencyDefinition:'Command through geometry and draw submission, including turn animation. Display presentation and GPU completion are unmeasured.',
    memoryDefinition:'Live WebGL buffers, page heap when available, and native host RSS sampled separately. Textures, driver overhead and separate renderer processes are excluded.'};
  const settings={...visualSettings};
  let client,cube,meter,observer;
  function validate(){
    if(signal?.aborted)throw Error(signal.reason||'Stopped');
    check(!document.hidden,'hidden');
    check(!cube?.contextLost&&!cube?.gl.isContextLost?.(),'Graphics context lost');
  }
  async function sample(){
    report.samples.push({...await deviceSample(),workers:runtime.workers});
    validate();
  }
  try{
    check(Number.isInteger(cycles)&&cycles>=1&&cycles<=15,'Choose 1 to 15 cycles.');
    validate();
    check(!report.environment.reducedMotion,'Animated playback needs reduced motion turned off for this test.');
    if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
      observer=new PerformanceObserver(list=>report.longTasks.push(...list.getEntries().map(e=>({startMs:e.startTime,durationMs:e.duration}))));
      observer.observe({type:'longtask',buffered:false});
    }
    Object.assign(visualSettings,{cubieScale:100,jellyProfile:3,jellyBevel:20,jellyElbows:50});
    report.settings={...visualSettings};
    await sample();
    progress('Opening the packing catalog',0);
    const start=performance.now();
    client=await makeClient();
    report.dataInitMs=performance.now()-start;
    const families=client.info.families.filter(f=>f.count>1).sort((a,b)=>a.count-b.count||a.id-b.id);
    check(families.length>=2,'Expected a small and a large family');
    // Alternate filters after the cold and warm queries. Record the cost of
    // actually changing the selected family, separate from cache hits.
    async function query(id,position){
      validate();
      const begin=performance.now(),{record}=await client.query({filters:{family:id},position});
      check(record?.familyId===id,'The catalog returned a different family');
      return {record,elapsed:performance.now()-begin};
    }
    for(const [familySize,family] of [['small',families[0]],['large',families.at(-1)]]){
      const queries=[];
      for(let i=0;i<5;i++)queries.push(await query(family.id,i%2));
      const record=queries[0].record,colors=Array(27).fill('d');
      record.masks.forEach((mask,id)=>{
        for(let i=0;i<27;i++)if(mask&(1<<i))colors[i]=canonicalColor(record.identities[id]);
      });
      const cells=packingCells(record,colors);
      const scenario={familySize,familyId:family.id,familyCount:family.count,sourceId:record.lineNumber,
        effect:'jelly',requestedCycles:cycles,path,queryMs:{cold:queries[0].elapsed,warm:distribution(queries.slice(1).map(v=>v.elapsed))},
        samples:[],checkpoints:[],completedCycles:0};
      report.scenarios.push(scenario);
      const base=familySize==='small'?0:cycles;
      progress('Preparing family '+family.id,base);
      cube=makeView(host,{controls:false,observeContext:gl=>{meter=observeBuffers(gl);}});
      check(meter,'WebGL 2 unavailable');
      Object.assign(report.environment,graphics(cube.gl));
      Object.assign(cube,{connected:true,familyExploration:true,assembly:'whole',modelShape:'jelly',
        appearance:'jelly',fixedPieceColors:true,playbackMs:180,
        meshGenerator:()=>{throw Error('Expected the geometry worker');}});
      const view=cube,draw=view.draw.bind(view),intervals=[],uploads=[],bytes=[];
      let last=meter.snapshot(),lastFrame=null,playing=false;
      view.draw=()=>{
        if(view.destroyed)return;
        draw();
        const at=document.timeline?.currentTime??performance.now();
        if(playing&&lastFrame!=null&&at>lastFrame)intervals.push(at-lastFrame);
        lastFrame=playing?at:null;
        const current=meter.snapshot();
        uploads.push(current.uploads-last.uploads);bytes.push(current.uploadBytes-last.uploadBytes);last=current;
      };
      const snapshot=()=>({...meter.snapshot(),heapBytes:performance.memory?.usedJSHeapSize??null,
        worker:view.geometry?.client?.diagnostics??null});
      async function measure(label,action){
        validate();
        const at=performance.now();
        playing=label==='playback';lastFrame=null;
        const done=await action();
        if(playing)check(done===true,'Playback interrupted');
        check(await view.geometry?.ready(),'Geometry preparation failed');
        validate();
        await frame();validate();view.draw();
        scenario.samples.push({label,commandToDrawMs:performance.now()-at,preparation:{...view.geometry.timings},resources:snapshot()});
        playing=false;
      }
      await measure('cold-worker',()=>view.setCells(cells));
      for(let i=0;i<5;i++)await measure('warm-state',()=>view.setState(view.cells));
      for(const scale of [40,100])await measure('size-'+scale,()=>{visualSettings.cubieScale=scale;view.setState(view.cells);});
      await measure('settings-burst',async()=>{
        for(const profile of [6,4,3]){
          visualSettings.jellyProfile=profile;view.setState(view.cells);
          await Promise.resolve();await Promise.resolve();
        }
      });
      check(view.geometry.readyKey===view.geometry.base.key,'Stale geometry accepted');
      scenario.canvas={width:view.canvas.width,height:view.canvas.height};
      for(let cycle=1;cycle<=cycles;cycle++){
        for(const move of path)await measure('playback',()=>view.play(move));
        check(view.cells.every((cell,i)=>cell?.piece===cells[i]?.piece&&cell?.color===cells[i]?.color),'Playback did not return to start');
        view.reset();check(await view.geometry.ready(),'Reset failed');
        scenario.completedCycles=cycle;
        if([1,5,10,15,cycles].includes(cycle)){
          scenario.checkpoints.push({cycle,...snapshot()});await sample();
        }
        progress('Family '+family.id+' · cycle '+cycle+' of '+cycles,base+cycle,report);
      }
      scenario.playbackLatencyMs=distribution(scenario.samples.filter(s=>s.label==='playback').map(s=>s.commandToDrawMs));
      scenario.frameMs=distribution(intervals);
      scenario.uploadsPerDraw=distribution(uploads);
      scenario.uploadBytesPerDraw=distribution(bytes);
      const plateau=bufferPlateau(scenario.checkpoints,report.plateauCycles);
      scenario.bufferPlateau=plateau.stable;scenario.bufferGrowthAfterWarmup=plateau.growth;
      cube.destroy();cube=null;
      scenario.afterDestroy=meter.snapshot();meter.restore();meter=null;
      check(scenario.afterDestroy.liveBuffers===0,'Renderer retained buffers after destruction');
    }
    report.filterChanges=[];
    for(let i=0;i<10;i++){
      const familyId=(i%2?families.at(-1):families[0]).id;
      const {elapsed}=await query(familyId,0);
      report.filterChanges.push({familyId,ms:elapsed});
    }
    report.filterMs=distribution(report.filterChanges.map(q=>q.ms));
    validate();
    check(!errors.length,'Runtime errors occurred');
    report.completed=true;
  }catch(error){
    report.completed=false;
    report.stopped=signal?.reason==='stopped';
    report.invalidatedByHiddenTab=signal?.reason==='hidden'||!!document.hidden;
    if(!report.stopped)errors.push(report.invalidatedByHiddenTab?'The app was backgrounded.':error.message);
  }finally{
    cube?.destroy();meter?.restore();client?.dispose();observer?.disconnect();
    Object.assign(visualSettings,settings);
    report.longTaskDurationMs=distribution(report.longTasks.map(t=>t.durationMs));
    report.finished=new Date().toISOString();report.workersAfterCleanup=runtime.workers;
  }
  return report;
}
