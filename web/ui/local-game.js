import {appStorage} from '../platform/storage.js';
import {legacyGame} from '../platform/profile.js';
import {createSessionStore} from '../platform/session-store.js';
import {captureGame,restoreGame} from '../game/checkpoint.js';

// The pre-0.1.5 record remains intact for rollback. Once a new slot exists,
// it takes precedence even when both generations need recovery.
export function createLocalGame({engine,started,chooseNext,storage=appStorage}){
  let store=createSessionStore('game',{storage}),protectedLegacy=false;
  return {
    save(fresh=false){
      if(!engine()||!started()||protectedLegacy)return false;
      try{
        if(store.status==='unopened'){
          store.open(()=>{throw Error('Restore before writing');});
        }
        return store.write(captureGame(engine(),chooseNext()),{fresh});
      }catch{return false;}
    },
    restore(){
      store=createSessionStore('game',{storage});
      const saved=store.open(data=>restoreGame(engine(),data));
      if(saved)return saved;
      if(store.status!=='empty')return {restored:false,error:true};
      try{
        const text=storage().getItem(legacyGame);
        if(text==null)return {restored:false};
        if(text.length>16000)throw Error('Saved game is too large');
        const data=JSON.parse(text);
        if(data.version!==1)throw Error('Unknown saved game format');
        return restoreGame(engine(),data,{legacy:true});
      }catch{protectedLegacy=true;return {restored:false,error:true};}
    },
  };
}
