// Keep geometry, backup validation and performance reporting independent of the OS.
export const chunkSize=128*1024;
export const installed=()=>globalThis.isTauri===true;
export const invoke=(...args)=>globalThis.__TAURI__.core.invoke(...args);
let features;
export function deviceFeatures(){
  if(!installed())return Promise.resolve({});
  return features??=invoke('device_features').catch(()=>({}));
}

function download(blob,name){
  const url=URL.createObjectURL(blob);
  try{
    const link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);
    try{link.click();}finally{link.remove();}
  }finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
}

export async function saveDocument(data,name,{native=installed(),call=invoke,signal,progress,browser=download}={}){
  const type=name.endsWith('.glb')?'model/gltf-binary':name.endsWith('.3mf')?'model/3mf':'application/json';
  let id;
  try{
    const file=data instanceof Blob?data:new Blob([data],{type});
    if(signal?.aborted)return {status:'cancelled'};
    if(!native){
      browser(file,name);
      return {status:'download',message:'Downloaded '+name};
    }
    id=await call('begin_file',{name,size:file.size});
    for(let offset=0;offset<file.size;offset+=chunkSize){
      if(signal?.aborted)return {status:'cancelled'};
      const bytes=new Uint8Array(await file.slice(offset,offset+chunkSize).arrayBuffer());
      await call('append_file',bytes,{headers:{'x-transfer':id,'x-offset':String(offset)}});
      progress?.(offset+bytes.length,file.size);
    }
    if(signal?.aborted)return {status:'cancelled'};
    const status=await call('finish_file',{id});
    if(!['saved','cancelled','sharing'].includes(status))throw Error('Unknown save result.');
    id=null;
    return {status};
  }catch(error){
    return {status:'failed',message:typeof error==='string'?error:error?.message||'Could not save file.'};
  }finally{
    if(id)await call('cancel_file',{id}).catch(()=>{});
  }
}

export function saveStatus(result){
  switch(result.status){
    case 'saved':return 'File saved.';
    case 'sharing':return 'Share sheet opened.';
    case 'cancelled':return 'Save cancelled.';
    case 'download':return 'Check Downloads or use Copy if the file did not appear.';
    default:return result.message||'Could not save file.';
  }
}

export async function saveModel(bytes,filename,status,after=''){
  const abort=new AbortController();
  let cancel,label;
  if(installed()){
    label=document.createElement('span');
    cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
    cancel.onclick=()=>abort.abort();
    status.replaceChildren(label,' ',cancel);
  }
  const result=await saveDocument(bytes,filename,{signal:abort.signal,progress:(done,total)=>{
    label.textContent=done===total?'Choose a destination…':'Preparing file… '+Math.floor(done/total*100)+'%';
    if(done===total)cancel.remove();
  }});
  status.textContent=result.status==='download'?result.message+after:
    saveStatus(result)+(result.status==='saved'?after:'');
}

export function bindHostLinks(root){
  if(!installed())return;
  for(const link of root.querySelectorAll('#qrDialog a, a[href*="link.springer.com/article/"]')){
    link.addEventListener('click',async event=>{
      event.preventDefault();
      try{await invoke('open_link',{link:link.href});}
      catch{link.textContent=link.href+' (copy to open in your browser)';}
    });
  }
}

export function addShareAction(anchor,text,status){
  if(!installed())return;
  void deviceFeatures().then(({share})=>{
    if(!share)return;
    const button=document.createElement('button');
    button.type='button';button.textContent='Share…';
    button.onclick=async()=>{
      try{await invoke('share_text',{text:await text()});status.textContent='Share sheet opened.';}
      catch{status.textContent='Could not open sharing. Use Copy instead.';}
    };
    anchor.after(button);
  });
}

export function bindPackingReference(root,getSource){
  const anchor=root.getElementById('familyExportModel'),status=root.getElementById('familyExportStatus');
  if(!anchor?.after)return;
  if(installed())void deviceFeatures().then(({share})=>{
    const action=share?'Save or share':'Save';
    anchor.textContent=action+' Family Explorer GLB';
    root.getElementById('printCurrentCube').textContent=action+' printable cube (.3mf)';
  });
  const reference=async()=>{
    const source=await getSource();
    if(!source?.lineNumber)throw Error('Choose a Family packing first.');
    return 'Stack It Up · Family '+source.familyId+' · Source line '+source.lineNumber;
  };
  const copy=document.createElement('button');
  copy.type='button';copy.textContent='Copy packing reference';
  copy.onclick=async()=>{
    let value;
    try{value=await reference();}catch(error){status.textContent=error.message;return;}
    try{await navigator.clipboard.writeText(value);status.textContent='Copied '+value;}
    catch{
      const field=document.createElement('textarea');
      field.readOnly=true;field.value=value;field.setAttribute('aria-label','Packing reference');
      status.replaceChildren('Select and copy this reference.',field);field.focus();field.select();
    }
  };
  anchor.after(copy);
  addShareAction(copy,reference,status);
}
