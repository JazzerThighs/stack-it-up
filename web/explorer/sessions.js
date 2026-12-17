import {createSessionStore} from '../platform/session-store.js';
import {restoreFamily,restoreSolver} from './checkpoint.js';

const warnings={
  unverified:'Saved packing could not be verified against this catalog. Original save protected.',
  newer:'A newer app saved this session. Original save protected.',
  oversize:'Saved session is too large to open. Original save protected.',
  changed:'Another window saved this session. Reopen to use its progress.',
  damaged:'Neither saved position could be read.',
  unavailable:'Storage unavailable. Progress will last only until the app closes.',
  unsaved:'Could not save this position. Progress is in memory.',
};

// Only the selected mode opens its own slots and resolves catalog references.
// A delayed read cannot enable writes for the other screen.
export function createPackingSessions({client,presentation,checkFilters,storage,$}){
  const stores={
    family:createSessionStore('family',{storage}),
    practice:createSessionStore('solver',{storage}),
  };
  const opening=new Map();
  const banner=$('packingSaveWarning'),message=$('packingSaveMessage'),retry=$('packingSaveRetry');
  function show(status){
    const warning=warnings[status];
    banner.hidden=!warning;
    message.textContent=warning||'';
    retry.hidden=status!=='damaged'&&status!=='unsaved';
    retry.textContent=status==='damaged'?'Save current position':'Retry';
  }
  return {
    open(mode){
      if(!opening.has(mode)){
        const decode=mode==='family'?p=>restoreFamily(p,client,checkFilters):
          p=>restoreSolver(p,client,presentation,checkFilters);
        opening.set(mode,Promise.resolve(stores[mode].open(decode)));
      }
      return opening.get(mode);
    },
    activate(mode,save){
      opening.set(mode,null);
      show(stores[mode].status);
      retry.onclick=()=>save(true);
    },
    save(mode,capture,fresh){
      const store=stores[mode],{dataset,sourceSha256}=client.info;
      try{
        const state=capture();
        if(!state)return;
        store.write({dataset,sourceSha256,...state},{fresh});
        show(store.status);
      }catch{show('unsaved');}
    },
  };
}
