import {appStorage} from './storage.js';
// Two complete, independent generations per mode. A single synchronous setItem
// publishes the next revision. Never overwrite the generation we restored from.
const VERSION = 1;
const MAX_LENGTH = 64 * 1024;

// A valid save whose external dependencies cannot be verified must survive
// even if an older generation can still be opened.
export class UnverifiedSession extends Error {}

// Detect accidental damage to a well-formed JSON record, including its revision.
function checksum(text) {
  let h=0x811c9dc5;
  for(let i=0;i<text.length;i++) h=Math.imul(h^text.charCodeAt(i),0x01000193);
  return h>>>0;
}

export function createSessionStore(mode,{format=1, storage=()=>appStorage()}={}) {
  const keys=[0,1].map(slot=>'stack-it-up.session.'+mode+'.'+slot);
  let current, active=-1, revision=0, last, status='unopened', blocked=false;
  const read=store=>keys.map(key=>store.getItem(key));
  function block(reason) {
    blocked=true;
    status=reason;
    return false;
  }
  function open(decode) {
    try { current=read(storage()); }
    catch { block('unavailable'); return null; }
    const records=[];
    let damaged=false;
    for(const [slot,text] of current.entries()) {
      if(text==null)continue;
      if(text.length>MAX_LENGTH){block('oversize');continue;}
      try {
        const {checksum:expected,...record}=JSON.parse(text);
        if(record.version>VERSION || record.format>format){block('newer');continue;}
        if(record.version!==VERSION || record.format!==format || record.mode!==mode ||
           !Number.isSafeInteger(record.revision) || record.revision<1 ||
           checksum(JSON.stringify(record))!==expected) throw Error('Invalid session');
        records.push({...record,slot});
        revision=Math.max(revision,record.revision);
      } catch { damaged=true; }
    }
    records.sort((a,b)=>b.revision-a.revision);
    function next() {
      const record=records.shift();
      if(!record){
        if(!blocked)status=damaged?'damaged':'empty';
        return null;
      }
      function reject(error) {
        if(error instanceof UnverifiedSession)block('unverified');
        damaged=true;
        return next();
      }
      function accept(result) {
        active=record.slot;
        last=JSON.stringify(record.payload);
        if(!blocked)status=damaged?'recovered':'restored';
        return result;
      }
      try {
        // Games decode synchronously. Catalog sessions may need a worker
        // reply before either slot can be accepted or replaced.
        const result=decode(record.payload);
        return result?.then ? result.then(accept,reject) : accept(result);
      } catch(error) { return reject(error); }
    }
    return next();
  }
  function write(payload,{fresh=false}={}) {
    if(!current || blocked || (status==='damaged' && !fresh))return false;
    try {
      const body=JSON.stringify(payload);
      if(body===last){if(status==='unsaved')status='saved';return true;}
      const store=storage();
      // A stale window must not replace progress from another instance.
      if(read(store).some((value,i)=>value!==current[i]))return block('changed');
      const slot=active<0 ? (current[0]==null?0:1) : 1-active;
      const record={version:VERSION,mode,format,revision:revision+1,payload};
      const text=JSON.stringify({...record,checksum:checksum(JSON.stringify(record))});
      if(!Number.isSafeInteger(record.revision) || text.length>MAX_LENGTH)throw Error('Save too large');
      store.setItem(keys[slot],text);
      if(store.getItem(keys[slot])!==text)throw Error('Save verification failed');
      current[slot]=text;
      active=slot;
      revision=record.revision;
      last=body;
      status='saved';
      return true;
    } catch { status='unsaved';return false; }
  }
  return {open,write,get status(){return status;},get accepted(){return active<0?null:current[active];}};
}
