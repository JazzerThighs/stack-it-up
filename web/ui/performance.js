import {quality} from '../platform/quality.js';
import {runtime} from '../performance/runtime.js';
import {copyReport,saveReport,ms,mib} from '../performance/report.js';
import {recoverRenderers} from '../render/recovery.js';

const labels={full:'Full',balanced:'Balanced',saver:'Battery saver'};
const names={familyExploreCube:'Family',practiceLeft:'Solver Start',practiceRight:'Solver Target',
  gameActive:'Active',gameStack:'Stack',freeActive:'Free active',freeStack:'Free stack'};

export function bindPerformance($,beforeLeave){
  const dialog=$('performanceDialog'),open=$('performanceSettings'),choice=$('deviceQuality');
  const record=$('recordSession'),field=$('sessionReport'),result=$('recordResult');
  const benchmark=$('openBenchmark'),copy=$('copySession'),download=$('saveSession');
  let report='',saved=true;
  function refresh(){
    const label=labels[quality.effective];
    choice.value=quality.choice;
    $('qualityStatus').textContent=label+' · '+quality.pixelRatio.toFixed(2)+'× rendering. '+
      (quality.choice==='auto'?'Automatic uses Balanced for touch and Full for fine pointers. ':
        !quality.motion?'Idle pulsing and animated shaders are paused. Turns and clears still animate. ':'')+
      (saved?'':'This choice lasts until you close the app.');
    open.textContent=runtime.recording?'Performance · Recording':quality.choice==='auto'?'Device performance':'Performance · '+label;
    open.dataset.recording=String(runtime.recording);
    record.textContent=runtime.recording?'Stop recording':'Start recording';
    choice.disabled=benchmark.disabled=runtime.recording;
    $('fullQuality').disabled=choice.disabled||quality.choice==='full';
    copy.hidden=download.hidden=!report;
    const startup=runtime.startup;
    $('runtimeSummary').textContent='Ready in '+ms(startup.ready)+' · First query '+ms(startup.firstQueryMs)+
      '\n'+Object.values(runtime.workers).reduce((a,b)=>a+b,0)+' live workers · '+runtime.workers.geometry+' geometry';
  }
  function apply(value){
    saved=quality.set(value);
    recoverRenderers(false);
    refresh();
  }
  choice.onchange=()=>apply(choice.value);
  $('fullQuality').onclick=()=>apply('full');
  open.onclick=()=>{refresh();dialog.showModal();};
  $('performanceClose').onclick=()=>dialog.close();
  record.onclick=async()=>{
    field.hidden=true;field.value='';report='';
    if(!runtime.recording){
      result.textContent='Recording on this device. Return here to stop.';
      runtime.start(document.querySelector('meta[name="stack-it-up-build"]')?.content);
      refresh();dialog.close();$('settingsDialog').close();return;
    }
    record.disabled=true;
    try{
      const data=await runtime.stop();
      report=JSON.stringify(data,null,2);
      const rows=Object.entries(data.views).map(([key,v])=>(names[key]||key)+' · '+v.draws+' draws · p50 '+ms(v.frameMs.p50)+' · p95 '+ms(v.frameMs.p95));
      result.textContent=[(data.foregroundMs/1000).toFixed(1)+' s foreground · '+data.switches+' switches',
        ...rows,'Peak host memory '+mib(data.peakHostResidentBytes)+' · '+data.peakWorkers+' workers at peak',
        'Frame intervals include idle gaps. Reports stay local.'].join('\n');
    }finally{record.disabled=false;refresh();}
  };
  copy.onclick=async()=>{result.textContent=await copyReport(report,field);};
  download.onclick=async()=>{result.textContent=await saveReport(report,'StackItUp-performance.json');};
  benchmark.onclick=async()=>{
    benchmark.disabled=true;
    try{
      await beforeLeave();
      location.replace(new URL('../performance/index.html',import.meta.url));
    }catch(error){$('benchmarkError').textContent=error.message;benchmark.disabled=false;}
  };
  refresh();
}
