import {appStorage} from '../platform/storage.js';
import {startupDefaults} from '../ui/startup-defaults.js';
import {RULE_CHECKS as bits,RULE_RADIOS as fields} from '../engine/game-contract.js';
import {pieces} from '../engine/pieces.js';

const key='stack-it-up.free-placement.settings.v2';
const clearTypes={freeFullFace:'clearFullFace',freeRingFace:'clearRingFace',freeFullSlice:'clearFullSlice',freeRingSlice:'clearRingSlice'};
const directions=['toward','away','down','random'];
const checks=[...Object.keys(clearTypes),'freeSliceGravity','freePlaneGravity','freeOneStep'];
const choices={gravity:['off',...directions],timing:['clear','always'],randomizer:['bag','double','random','history']};

// Saved sessions need all fields. A partial preference can use defaults, but
// silently substituting a different pool would change the next queue draws.
export function validFreeRules(values) {
  return Array.isArray(values?.pool) && values.pool.length>0 &&
    new Set(values.pool).size===values.pool.length && values.pool.every(id=>pieces.some(p=>p.id===id)) &&
    Object.entries(choices).every(([name,options])=>options.includes(values[name])) &&
    checks.every(name=>typeof values[name]==='boolean');
}

export function validFreePreferences(data,legacy){
  const versioned=Object.hasOwn(data,'version');
  if(versioned&&data.version!==(legacy?1:2))return false;
  const values=versioned?data.values:data;
  return values&&typeof values==='object'&&!Array.isArray(values)&&Object.entries(values).every(([name,value])=>{
    if(legacy)return name==='gravity'?['0','1','2'].includes(value):['rings','spatial'].includes(name)&&typeof value==='boolean';
    if(name==='pool')return Array.isArray(value)&&value.length&&value.length<=11&&new Set(value).size===value.length&&
      value.every(id=>id===10||id===11||pieces.some(p=>p.id===id));
    return checks.includes(name)?typeof value==='boolean':Object.hasOwn(choices,name)&&choices[name].includes(value);
  });
}

export function createFreeRules(storage) {
  const defaults=startupDefaults.freePlacement;
  function read(version){
    try{return JSON.parse(storage?.getItem('stack-it-up.free-placement.settings.'+version));}catch{return null;}
  }
  for(const [name,options] of Object.entries(choices)){
    if(!options.includes(defaults[name]))throw Error('Invalid Free Placement default: '+name);
  }
  if(!Array.isArray(defaults.pool) || !defaults.pool.length || defaults.pool.some(id=>!pieces.some(p=>p.id===id))){
    throw Error('Free Placement default pool requires valid piece IDs');
  }
  for(const id of checks)if(typeof defaults[id]!=='boolean')throw Error('Invalid Free Placement default: '+id);
  const values={};
  function apply(saved,legacy){
    const fallback={...defaults};
    if(['0','1','2'].includes(legacy?.gravity)){
      fallback.gravity=legacy.gravity==='0'?'off':'down';
      fallback.timing=legacy.gravity==='2'?'always':'clear';
    }
    if(typeof legacy?.rings==='boolean')fallback.freeRingFace=fallback.freeRingSlice=legacy.rings;
    if(typeof legacy?.spatial==='boolean')fallback.pool=pieces.filter(p=>!p.spatial || legacy.spatial).map(p=>p.id);
    for(const name of Object.keys(choices)){
      values[name]=choices[name].includes(saved?.[name])?saved[name]:fallback[name];
    }
    for(const id of checks)values[id]=typeof saved?.[id]==='boolean'?saved[id]:fallback[id];
    // Historical paired bag entries expand to their two physical pieces.
    let selected=new Set(Array.isArray(saved?.pool)?saved.pool:fallback.pool);
    if(selected.has(10)){selected.add(3);selected.add(4);}
    if(selected.has(11)){selected.add(5);selected.add(6);}
    if(!pieces.some(p=>selected.has(p.id)))selected=new Set(fallback.pool);
    values.pool=pieces.filter(p=>selected.has(p.id)).map(p=>p.id);
  }
  const saved=read('v2');
  const writable=!saved || !Object.hasOwn(saved,'version') || saved.version===2;
  apply(writable ? saved?.values??saved : null,read('v1'));
  function persist(changes){
    if(!writable || !storage)return;
    try{
      const current=read('v2');
      const envelope=current && Object.hasOwn(current,'version');
      if(envelope && current.version!==2)return;
      const previous=envelope?current.values:current;
      const next={...previous,...changes};
      storage.setItem(key,JSON.stringify(envelope?{...current,values:next}:next));
    }catch{}
  }
  function set(id,value){
    if(id==='pool'){
      if(!Array.isArray(value)||!value.length||value.some(n=>!pieces.some(p=>p.id===n)))return false;
      values.pool=[...new Set(value)];
    }else if(choices[id]?.includes(value)||checks.includes(id)&&typeof value==='boolean')values[id]=value;
    else return false;
    persist({[id]:values[id]});return true;
  }
  function reset(){apply(null,null);persist(values);}
  function restore(saved){
    if(!validFreeRules(saved))throw Error('Invalid saved Free Placement rules');
    for(const name of [...Object.keys(choices),...checks])values[name]=saved[name];
    values.pool=saved.pool.slice();
  }
  function rules() {
    let word=0;
    for(const [id,field] of Object.entries(clearTypes)) if(values[id]) word |= 1<<bits[field];
    const direction=directions.indexOf(values.gravity);
    if(direction>=0) {
      word |= (1<<bits.gravityEnabled) | (direction<<fields.gravityDirection[0]);
      if (values.timing==='always') word |= 1<<fields.gravityOccurrence[0];
      if (values.freePlaneGravity) word |= 1<<bits.planeGravity;
      if (values.freeOneStep) word |= 1<<bits.fallOneCell;
    }
    return word;
  }
  return {values,pool:()=>values.pool.slice(),rules,set,reset,restore};
}

export function bindFreeRules($,onChange) {
  let storage;
  try{storage=appStorage();}catch{}
  const store=createFreeRules(storage),values=store.values;
  const selectors={freeRandomizer:'randomizer',freeGravity:'gravity',freeTiming:'timing'};
  function render(){
    for(const [id,key] of Object.entries(selectors))$(id).value=values[key];
    for(const [id,value] of Object.entries(values))if(typeof value==='boolean')$(id).checked=value;
    for(const p of pieces){
      const input=$('freePool'+p.id);
      input.checked=values.pool.includes(p.id);
      input.disabled=input.checked && values.pool.length===1;
    }
    for(const id of ['freeTiming','freeSliceGravity','freePlaneGravity','freeOneStep'])$(id).disabled=values.gravity==='off';
  }
  function edit(change){
    const bag=values.pool.join(','),randomizer=values.randomizer;
    change();render();
    onChange(bag!==values.pool.join(',') || randomizer!==values.randomizer);
  }
  $('freeSettings').onchange=({target})=>edit(()=>{
    if(target.id.startsWith('freePool')){
      const id=Number(target.id.slice(8));
      store.set('pool',pieces.filter(p=>p.id===id?target.checked:values.pool.includes(p.id)).map(p=>p.id));
    }else if(Object.hasOwn(selectors,target.id))store.set(selectors[target.id],target.value);
    else store.set(target.id,target.checked);
  });
  $('resetFreeRules').onclick=()=>edit(store.reset);
  render();
  return {...store,restore(saved){store.restore(saved);render();}};
}
