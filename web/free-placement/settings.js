import {startupDefaults} from '../ui/startup-defaults.js';
import {RULE_CHECKS as bits,RULE_RADIOS as fields} from '../engine/game-contract.js';
import {pieces} from '../engine/pieces.js';

const key='stack-it-up.free-placement.settings.v2';
const clearTypes={freeFullFace:'clearFullFace',freeRingFace:'clearRingFace',freeFullSlice:'clearFullSlice',freeRingSlice:'clearRingSlice'};
const directions=['toward','away','down','random'];
export function bindFreeRules($,onBagChange) {
  const defaults=startupDefaults.freePlacement;
  function read(version){
    try{return JSON.parse(localStorage.getItem('stack-it-up.free-placement.settings.'+version));}catch{return null;}
  }
  const checks=[...Object.keys(clearTypes),'freeSliceGravity','freePlaneGravity','freeOneStep'];
  const choices={gravity:['off',...directions],timing:['clear','always'],randomizer:['bag','double','random','history']};
  for(const [name,options] of Object.entries(choices)){
    if(!options.includes(defaults[name]))throw Error('Invalid Free Placement default: '+name);
  }
  if(!Array.isArray(defaults.pool) || !defaults.pool.length || defaults.pool.some(id=>!pieces.some(p=>p.id===id))){
    throw Error('Free Placement default pool requires valid piece IDs');
  }
  for(const id of checks)if(typeof defaults[id]!=='boolean')throw Error('Invalid Free Placement default: '+id);
  const pool=()=>pieces.filter(p=>$('freePool'+p.id).checked).map(p=>p.id);
  function apply(saved,legacy){
    const fallback={...defaults};
    if(['0','1','2'].includes(legacy?.gravity)){
      fallback.gravity=legacy.gravity==='0'?'off':'down';
      fallback.timing=legacy.gravity==='2'?'always':'clear';
    }
    if(typeof legacy?.rings==='boolean')fallback.freeRingFace=fallback.freeRingSlice=legacy.rings;
    if(typeof legacy?.spatial==='boolean')fallback.pool=pieces.filter(p=>!p.spatial || legacy.spatial).map(p=>p.id);
    for(const [name,id] of [['gravity','freeGravity'],['timing','freeTiming'],['randomizer','freeRandomizer']]){
      $(id).value=choices[name].includes(saved?.[name])?saved[name]:fallback[name];
    }
    for(const id of checks)$(id).checked=typeof saved?.[id]==='boolean'?saved[id]:fallback[id];
    // Historical paired bag entries expand to their two physical pieces.
    let selected=new Set(Array.isArray(saved?.pool)?saved.pool:fallback.pool);
    if(selected.has(10)){selected.add(3);selected.add(4);}
    if(selected.has(11)){selected.add(5);selected.add(6);}
    if(!pieces.some(p=>selected.has(p.id)))selected=new Set(fallback.pool);
    for(const p of pieces)$('freePool'+p.id).checked=selected.has(p.id);
    refresh();
  }
  function refresh() {
    const enabled=pool();
    for(const p of pieces) $('freePool'+p.id).disabled=enabled.length===1 && enabled[0]===p.id;
    for(const id of ['freeTiming','freeSliceGravity','freePlaneGravity','freeOneStep']) $(id).disabled=$('freeGravity').value==='off';
  }
  function persist(){
    const flags=Object.fromEntries(checks.map(id=>[id,$(id).checked]));
    try {localStorage.setItem(key,JSON.stringify({...flags,pool:pool(),randomizer:$('freeRandomizer').value,gravity:$('freeGravity').value,timing:$('freeTiming').value}));} catch {}
  }
  apply(read('v2'),read('v1'));
  $('freeSettings').onchange=e=>{
    refresh();persist();
    if(e.target.id.startsWith('freePool') || e.target.id==='freeRandomizer')onBagChange();
  };
  $('resetFreeRules').onclick=()=>{
    const previousPool=pool().join(','),previousRandomizer=$('freeRandomizer').value;
    apply(null,null);persist();
    if(previousPool!==pool().join(',') || previousRandomizer!==$('freeRandomizer').value)onBagChange();
  };
  function rules() {
    let word=0;
    for(const [id,field] of Object.entries(clearTypes)) if($(id).checked) word |= 1<<bits[field];
    const direction=directions.indexOf($('freeGravity').value);
    if(direction>=0) {
      word |= (1<<bits.gravityEnabled) | (direction<<fields.gravityDirection[0]);
      if ($('freeTiming').value==='always') word |= 1<<fields.gravityOccurrence[0];
      if ($('freePlaneGravity').checked) word |= 1<<bits.planeGravity;
      if ($('freeOneStep').checked) word |= 1<<bits.fallOneCell;
    }
    return word;
  }
  return {pool,rules};
}
