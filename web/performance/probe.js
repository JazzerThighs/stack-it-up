import {useProfileStorage} from '../platform/storage.js';
import {quality} from '../platform/quality.js';
import {copyReport,saveReport,ms,mib} from './report.js';

// Import the renderer only after installing a private, disposable store.
useProfileStorage({getItem:()=>null,setItem:()=>{}});
const $=id=>document.getElementById(id);
const buildId=location.pathname.match(/\/assets\/([a-f0-9]{16})\//)?.[1];
const build={version:buildId,assets:'assets/'+buildId};
const status=$('status'),cycles=$('jellyCycles'),progress=$('progress');
let controller,report,errors;
$('device').textContent=quality.effective+' · '+quality.pixelRatio.toFixed(2)+'× rendering · Build '+(buildId||'local');
function stop(reason){controller?.abort(reason);$('stop').disabled=true;}
$('stop').onclick=()=>{stop('stopped');status.textContent='Stopping after this operation…';};
function back(event){
  event?.preventDefault();
  if(controller){$('stop').click();return;}
  location.replace(new URL(buildId?'../../../index.html':'../index.html',import.meta.url));
}
$('return').onclick=()=>back();
window.addEventListener('stack-it-up:back',back);
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.repeat)back(event);});
window.addEventListener('stack-it-up:pause',()=>stop('hidden'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('hidden');});
window.addEventListener('error',e=>{if(controller)errors.push(e.message);});
window.addEventListener('unhandledrejection',e=>{if(controller)errors.push(String(e.reason));});
$('copy').onclick=async()=>{$('exportStatus').textContent=await copyReport(JSON.stringify(report,null,2),$('report'));};
$('download').onclick=async()=>{
  $('exportStatus').textContent=await saveReport(JSON.stringify(report,null,2),'browser-performance.json');
};
$('run').onclick=async()=>{
  if(controller)return;
  if(report){location.reload();return;}
  controller=new AbortController();errors=[];
  $('run').disabled=cycles.disabled=$('return').disabled=true;$('stop').disabled=false;
  progress.max=2*Number(cycles.value);
  try{
    const {runBenchmark}=await import('./benchmark.js');
    report=await runBenchmark({build,host:$('cube'),cycles:Number(cycles.value),signal:controller.signal,errors,
      progress(message,n){status.textContent=message;progress.value=n;}});
    window.benchmarkReport=report;
    const grew=report.scenarios.some(s=>s.bufferPlateau===false);
    status.textContent=report.completed?(grew?'Finished with buffer growth.':'Test complete.') :
      report.stopped?'Stopped. Partial report available.':'Incomplete. '+report.errors.join(' ');
    for(const s of report.scenarios){
      const card=document.createElement('article');
      const plateau=s.bufferPlateau==null?'Not assessed':s.bufferPlateau?'Stable':'Changed';
      card.textContent=['Family '+s.familyId+' · '+s.completedCycles+' cycles',
        'Frame p50 / p95  '+ms(s.frameMs?.p50)+' / '+ms(s.frameMs?.p95),
        'Turn p95  '+ms(s.playbackLatencyMs?.p95),'Buffer count and size  '+plateau,
        'Buffers left  '+(s.afterDestroy?.liveBuffers??'—')].join('\n');
      $('families').append(card);
    }
    const peak=Math.max(0,...report.samples.map(s=>s.hostResidentBytes||0));
    $('details').textContent=['Filter change p95  '+ms(report.filterMs?.p95),'Sampled host peak  '+mib(peak||null),
      report.environment.renderer||'Renderer unavailable'].join('\n');
    $('results').hidden=false;
    $('run').textContent='Reset for another test';
  }catch(error){status.textContent='Could not run. '+error.message;}
  finally{controller=null;$('stop').disabled=true;$('return').disabled=$('run').disabled=false;}
};
