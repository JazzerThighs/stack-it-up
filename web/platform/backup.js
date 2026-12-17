// An interchange document contains one verified checkpoint per saved mode.
// It never contains host paths, native revision tokens or device history.
import {modes,modeKeys,legacyGame,preferences,checkValues} from './profile.js';
import {createSessionStore} from './session-store.js';
import {createEngine} from '../engine/wasm.js';
import {restoreGame} from '../game/checkpoint.js';
import {restoreFreeGame} from '../free-placement/checkpoint.js';
import {createPackingClient} from '../explorer/data-client.js';
import {restoreFamily,restoreSolver} from '../explorer/checkpoint.js';
import {validateFilters} from '../explorer/saved-filters.js';
import {packingPresentation} from '../explorer/presentation.js';
import {validatePreference} from './preference-check.js';
import {STATE_MAX_VERSION} from '../engine/game-contract.js';

export const backupLimit=2*1024*1024;
const format='StackItUp-backup',version=1;
const names={game:'Stack It Up',free:'Free Placement',family:'Family Explorer',solver:'Solver'};
const hasMode=(values,mode)=>modeKeys(mode).some(k=>Object.hasOwn(values,k))||
  mode==='game'&&Object.hasOwn(values,legacyGame);
const encoding=new TextEncoder();

async function checksum(data){
  const bytes=encoding.encode(JSON.stringify(data));
  if(bytes.length>backupLimit)throw Error('Backup exceeds 2 MiB.');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

function preferencesOf(values){
  const selected={};
  for(const key of preferences){
    if(!Object.hasOwn(values,key))continue;
    try{validatePreference(key,values[key]);}
    catch{throw Error('Invalid or unsupported setting '+key.slice('stack-it-up.'.length)+'.');}
    selected[key]=values[key];
  }
  return selected;
}

// All decoders run against an isolated Wasm instance. Packing data is opened
// only when present and can reuse the live read-only catalog service.
async function validate(values,{client,makeEngine=createEngine,openClient=createPackingClient}={}){
  checkValues(values);
  const selected=preferencesOf(values),settings=Object.keys(selected).length;
  const included=modes.filter(mode=>hasMode(values,mode));
  if(!settings&&!included.length)throw Error('No saved games or preferences found.');
  const memory={getItem:key=>values[key]??null};
  let isolated,owned;
  try{
    for(const mode of included){
      const store=createSessionStore(mode,{storage:()=>memory});
      const [key]=modeKeys(mode);
      let decode;
      if(mode==='game'||mode==='free'){
        isolated??=await makeEngine();
        decode=mode==='game'?p=>restoreGame(isolated,p):p=>restoreFreeGame(isolated,p);
      }else{
        if(!client)client=owned=await openClient();
        const check=validateFilters(client.info);
        decode=mode==='family'?p=>restoreFamily(p,client,check):
          p=>restoreSolver(p,client,packingPresentation,check);
      }
      const result=await store.open(decode);
      if(mode==='game'&&store.status==='empty'){
        const legacy=JSON.parse(values[legacyGame]);
        if(legacy?.version!==1)throw Error('Unsupported Stack It Up save.');
        restoreGame(isolated,legacy,{legacy:true});
        selected[legacyGame]=values[legacyGame];
      }else{
        if(!result||!['restored','recovered'].includes(store.status))
          throw Error(names[mode]+' save could not be verified. Check the app version and catalog.');
        selected[key]=store.accepted;
      }
    }
  }finally{owned?.dispose();}
  return {values:selected,settings,included};
}

export async function exportBackup(values,options){
  const checked=await validate(values,options);
  const body={format,version,createdAt:new Date().toISOString(),values:checked.values};
  const text=JSON.stringify({...body,checksum:await checksum(body)});
  if(encoding.encode(text).length>backupLimit)throw Error('Backup exceeds 2 MiB.');
  return text;
}

export async function previewBackup(text,options){
  if(typeof text!=='string'||text.length>backupLimit||encoding.encode(text).length>backupLimit)
    throw Error('Backup exceeds 2 MiB.');
  let parsed;
  try{parsed=JSON.parse(text);}catch{throw Error('Choose a JSON backup or paste its full text.');}
  if(parsed?.format!==format||parsed.version!==version)throw Error('Expected a Stack It Up app backup, version 1.');
  const {checksum:expected,...body}=parsed;
  if(typeof body.createdAt!=='string'||!Number.isFinite(Date.parse(body.createdAt))||
    await checksum(body)!==expected)throw Error('Backup is incomplete or damaged.');
  const checked=await validate(body.values,options);
  if(Object.keys(body.values).length!==Object.keys(checked.values).length)
    throw Error('Unexpected duplicate session in backup.');
  return {...checked,createdAt:body.createdAt,titles:checked.included.map(mode=>names[mode])};
}

// Replacement preserves local games absent from the backup. Refuse to
// overwrite data written by an app with a newer schema.
export function restoredValues(current,preview){
  checkValues(current);
  const next={...current};
  for(const key of preferences){
    if(!Object.hasOwn(current,key))continue;
    let data;
    try{data=JSON.parse(current[key]);}catch{}
    const max=key.endsWith('settings.v2')?2:1;
    if(data?.version>max)throw Error('A newer app saved your settings. Original profile protected.');
    delete next[key];
  }
  for(const mode of preview.included){
    const keys=modeKeys(mode);
    if(mode==='game')keys.push(legacyGame);
    for(const key of keys){
      const text=current[key];
      if(text==null)continue;
      let record;
      try{record=JSON.parse(text);}catch{}
      if(text.length>65536||record?.version>1||record?.format>1||
        mode==='game'&&(record?.payload?.words||record?.words)?.[1]>STATE_MAX_VERSION)
        throw Error('A newer app saved '+names[mode]+'. Original profile protected.');
      delete next[key];
    }
  }
  const combined={...next,...preview.values};
  checkValues(combined);
  return combined;
}
