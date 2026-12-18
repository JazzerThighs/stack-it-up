import {useProfileStorage} from './storage.js';

// Keep this allowlist in sync with the private Rust profile. In particular,
// device addresses are local to the WebView and never travel with a backup.
export const modes=['game','free','family','solver'];
export const legacyGame='stack-it-up.saved-game.v1';
export const modeKeys=mode=>[0,1].map(slot=>'stack-it-up.session.'+mode+'.'+slot);
export const preferences=[
  'last-screen.v1','palette','visual','view-appearance','controls','display',
  'settling-orbit','next-game-pool','viewport','topout-new','explorer-preferences',
  'family-inspect','family-demo.turn-ms','family-demo.spin-degrees',
  'free-placement.settings.v1','free-placement.settings.v2',
].map(key=>'stack-it-up.'+key);
const keys=new Set([...preferences,legacyGame,...modes.flatMap(modeKeys)]);
export function readValues(storage){
  const entries={};
  for(const key of keys){
    const value=storage.getItem(key);
    if(value!=null)entries[key]=value;
  }
  return entries;
}
export function checkValues(values){
  if(!values||typeof values!=='object'||Array.isArray(values)||
    Object.entries(values).some(([key,value])=>!keys.has(key)||typeof value!=='string'||value.length>524288))
    throw Error('Invalid profile entries');
}

const messages={
  changed:'Another window saved a newer profile. Reopen the app to load it.',
  unsupported:'This profile requires a newer app. The original files are protected.',
  damaged:'The profile files could not be verified. The originals are protected.',
  unavailable:'Could not open the profile. This session is in memory only.',
  migration:'Could not read previous saves. Restart to retry the upgrade.',
  upgrade:'Could not protect the pre-update save. Check free space and restart. The existing profile is unchanged.',
  recovered:'Recovered your last verified profile after an interrupted save.',
  unsaved:'Progress is in memory. Could not write the profile to this device.',
};
export let profile;

// One in-flight snapshot, with all newer edits coalesced into the next one.
// Each acknowledgement advances only the revision actually sent to the host.
export async function openProfile({invoke,legacy=()=>globalThis.localStorage,notify=()=>{}}){
  let previous=false;
  let values={},token='',pending,dirty=false,blocked=false,frozen=false,status='ready';
  function report(next){
    if(status===next)return;
    status=next;
    notify(next,messages[next]||'');
  }
  function fail(reason){
    if(['unsupported','changed','damaged'].includes(reason)){
      blocked=true;report(reason);
    }else report('unsaved');
  }
  try{
    const saved=await invoke('load_profile');
    checkValues(saved.values);
    if(typeof saved.token!=='string')throw Error('Missing revision');
    previous=saved.previous===true;
    token=saved.token;
    values={...saved.values};
    if(!token){
      try{
        values=readValues(legacy());
        checkValues(values);
        dirty=Object.keys(values).length>0;
      }catch{blocked=true;report('migration');}
    }else if(saved.recovered)report('recovered');
  }catch(reason){
    blocked=true;
    report(['unsupported','damaged','upgrade'].includes(reason)?reason:'unavailable');
  }

  const storage={
    getItem:key=>values[key]??null,
    setItem(key,value){
      if(frozen)return;
      if(!keys.has(key)||typeof value!=='string'||value.length>524288)throw Error('Unsupported profile entry');
      if(values[key]===value)return;
      values[key]=value;
      dirty=true;
      // Collect synchronous changes from one action before invoking the host.
      if(!blocked&&!pending)queueMicrotask(flush);
    },
  };
  async function drain(){
    while(dirty&&!blocked){
      const snapshot={...values};
      dirty=false;
      try{
        token=await invoke('save_profile',{expected:token,values:snapshot});
        report('ready');
      }catch(reason){
        dirty=true;fail(reason);
        return false;
      }
    }
    return !blocked;
  }
  function flush(){
    if(pending)return pending;
    if(!dirty||blocked)return Promise.resolve(!blocked);
    pending=drain().finally(()=>{pending=null;});
    return pending;
  }
  async function replace(next){
    checkValues(next);
    if(blocked||frozen)throw Error('The profile is protected. Reopen the app before restoring.');
    // The modal owns the transition until reload. Pagehide callbacks still
    // see the old live boards and must never write over the new profile.
    frozen=true;
    try{
      if(!await flush())throw Error('Save your current profile before restoring.');
      token=await invoke('save_profile',{expected:token,values:next});
      values={...next};
      report('ready');
    }catch(error){
      frozen=false;
      if(['unsupported','changed','damaged'].includes(error))fail(error);
      throw Error('Profile restore failed. Reopen the app to check the last verified save.');
    }
  }
  if(dirty)await flush();
  async function beforeUpdate(){
    if(!previous)throw Error('No pre-update save on this device.');
    const snapshot=await invoke('previous_profile');
    checkValues(snapshot);
    return snapshot;
  }
  return {storage,flush,replace,previous,beforeUpdate,get status(){return status;},get protected(){return blocked;}};
}

export async function initializeProfile(){
  const banner=document.getElementById('profileNotice'),action=document.getElementById('profileRetry');
  profile=await openProfile({
    invoke:(command,args)=>globalThis.__TAURI__.core.invoke(command,args),
    notify(status,message){
      banner.hidden=!message;
      document.getElementById('profileMessage').textContent=message;
      action.textContent=status==='unsaved'?'Retry':'Dismiss';
      action.onclick=()=>status==='unsaved'?profile.flush():banner.hidden=true;
    },
  });
  useProfileStorage(profile.storage);
}
