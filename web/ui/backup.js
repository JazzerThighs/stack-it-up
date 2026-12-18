import {installed,invoke,saveDocument,saveStatus} from '../platform/documents.js';
import {appStorage} from '../platform/storage.js';
import {profile,readValues} from '../platform/profile.js';

// Defer the packing modules and extra Wasm validation instance until a
// backup is requested. A preview never calls the live game's import method.
export function bindBackup($,capture,{owner=profile,storage=appStorage,restart=()=>location.reload()}={}){
  const dialog=$('backupDialog'),text=$('backupText'),status=$('backupStatus');
  const create=$('backupCreate'),copy=$('backupCopy'),download=$('backupDownload');
  const open=$('backupOpen'),file=$('backupFile'),preview=$('backupPreview'),restore=$('backupRestore');
  const previous=$('backupPrevious');
  previous.hidden=!owner?.previous;
  let revision=0,checked=null,exported='',busy=false;
  function show(message,error=false){
    status.textContent=message;
    if(error)status.dataset.error='true';else delete status.dataset.error;
  }
  function refresh(){
    previous.disabled=create.disabled=open.disabled=busy;
    text.readOnly=busy;
    preview.disabled=busy||!text.value.trim();
    copy.disabled=download.disabled=busy||!exported||text.value!==exported;
    restore.hidden=!checked||!owner||owner.protected;
    restore.disabled=busy;
    $('backupClose').disabled=!!dialog.dataset.restoring;
  }
  function invalidate(){
    revision++;checked=null;exported='';busy=false;
    show('');refresh();
  }
  function close(){
    if(dialog.dataset.restoring)return;
    dialog.close();
  }
  $('profileBackup').onclick=()=>{
    text.value='';invalidate();
    if(!owner)show('Use the installed app to restore a backup. This browser can create and check one.');
    dialog.showModal();
  };
  $('backupClose').onclick=close;
  dialog.addEventListener('cancel',event=>{if(dialog.dataset.restoring)event.preventDefault();});
  dialog.addEventListener('close',()=>{text.value='';invalidate();});
  text.oninput=invalidate;
  async function run(message,operation){
    if(busy)return;
    const token=++revision;
    checked=null;busy=true;show(message);refresh();
    try{
      const api=await import('../platform/backup.js');
      if(token===revision)await operation(api,()=>token===revision);
    }catch(error){
      if(token===revision){
        delete dialog.dataset.restoring;
        show(error.message||'Could not complete the backup operation.',true);
      }
    }finally{
      if(token===revision){busy=false;refresh();}
    }
  }
  const options=async()=>({client:(await $('explorer').explorerReady)?.client});
  create.onclick=()=>run('Checking saved positions…',async(api,current)=>{
    capture();
    const values=readValues(storage());
    const result=await api.exportBackup(values,await options());
    if(!current())return;
    text.value=exported=result;
    show('Backup ready. Copy the text or save the JSON file and keep it somewhere safe.');
  });
  previous.onclick=()=>run('Checking the pre-update profile…',async(api,current)=>{
    const values=await owner.beforeUpdate().catch(()=>{throw Error('Could not verify the pre-update save. Your current profile is unchanged.');});
    const result=await api.exportBackup(values,await options());
    if(!current())return;
    text.value=exported=result;
    show('Pre-update positions loaded. Save this JSON or select Preview restore to review the changes. The date shows when this backup was created.');
  });
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(exported);show('Backup copied.');}
    catch{text.focus();text.select();show('Text selected. Use your device’s Copy command.');}
  };
  download.onclick=()=>run('Preparing backup…',async(api,current)=>{
    const result=await saveDocument(exported,'StackItUp-backup-'+new Date().toISOString().slice(0,10)+'.json');
    if(current())show(saveStatus(result),result.status==='failed');
  });
  open.onclick=()=>{
    if(!installed()){file.value='';file.click();return;}
    return run('Choose a backup…',async(api,current)=>{
      const source=await invoke('open_backup').catch(message=>{throw Error(String(message));});
      if(!current())return;
      if(source===null){show('Open cancelled.');return;}
      exported='';text.value=source;show('File loaded. Preview it to check the saved positions.');
    });
  };
  file.onchange=()=>{
    const selected=file.files?.[0];if(!selected)return;
    return run('Reading backup…',async(api,current)=>{
      if(selected.size>api.backupLimit)throw Error('Backup exceeds 2 MiB.');
      const source=await selected.text();
      if(!current())return;
      exported='';text.value=source;show('File loaded. Preview it to check the saved positions.');
    });
  };
  preview.onclick=()=>run('Verifying backup and saved positions…',async(api,current)=>{
    const source=text.value;
    const result=await api.previewBackup(source,await options());
    if(!current()||text.value!==source)return;
    api.restoredValues(readValues(storage()),result);
    checked={source,result};
    const modes=result.titles.join(', ')||'No saved games';
    const next=owner&&!owner.protected
      ?'Restoring replaces all preferences and the listed positions, then restarts the app. Other games stay on this device.'
      :'Restore requires the installed app with a writable profile.';
    show([new Date(result.createdAt).toLocaleString(),modes,result.settings+' preference records',next].join('\n'));
  });
  restore.onclick=()=>{
    if(!owner||!checked||text.value!==checked.source||owner.protected||busy)return;
    const {result}=checked;
    dialog.dataset.restoring='true';
    return run('Restoring profile…',async api=>{
      capture();
      await owner.replace(api.restoredValues(readValues(storage()),result));
      restart();
    });
  };
}
