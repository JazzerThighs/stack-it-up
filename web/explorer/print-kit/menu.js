import {downloadModel} from '../model-export.js';
import {mechanism} from '../../vendor/cube-mechanism/design.js';

function makeFile(request){
  if(typeof Worker==='undefined')return import('./model.js').then(m=>m.printableCube(request));
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data.file);};
    worker.onerror=event=>{worker.terminate();reject(Error(event.message||'The printable cube could not be generated.'));};
    worker.postMessage(request);
  });
}

export function bindPrintKit(root,capture){
  const input=id=>root.getElementById(id),button=input('printCurrentCube');
  button.onclick=async()=>{
    if(button.disabled)return;
    const status=input('familyExportStatus');
    button.disabled=true;
    try{
      const width=Number(input('familyExportSize').value),gap=input('familyExportGap').valueAsNumber;
      mechanism(width);
      if(!Number.isFinite(gap)||gap<0||gap>1000)throw Error('Choose a part spacing from 0 to 1000 mm.');
      const snapshot=await capture();
      const filename=snapshot.title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-print-kit.3mf';
      status.textContent='Generating 27 mechanical parts for '+snapshot.title+'…';
      const file=await makeFile({...snapshot,width,gap});
      downloadModel(file,filename);
      status.textContent='Downloaded '+filename+'. Print one core, six centers, twelve edges and eight corners.';
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  };
}
