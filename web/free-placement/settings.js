import {RULE_CHECKS as bits,RULE_RADIOS as fields} from '../engine/game-contract.js';
import {pieces} from '../engine/pieces.js';

const key='stack-it-up.free-placement.settings.v2';
const clearTypes={freeFullFace:'clearFullFace',freeRingFace:'clearRingFace',freeFullSlice:'clearFullSlice',freeRingSlice:'clearRingSlice'};
const directions=['toward','away','down','random'];
export function bindFreeRules($,onBagChange) {
  let saved,legacy;
  try {
    saved=JSON.parse(localStorage.getItem(key));
    legacy=JSON.parse(localStorage.getItem('stack-it-up.free-placement.settings.v1'));
  } catch {}
  const setSelect=(id,value,options,fallback)=>{$(id).value=options.includes(value)?value:fallback;};
  setSelect('freeGravity',saved?.gravity,['off',...directions],['1','2'].includes(legacy?.gravity)?'down':'off');
  setSelect('freeTiming',saved?.timing,['clear','always'],legacy?.gravity==='2'?'always':'clear');
  setSelect('freeRandomizer',saved?.randomizer,['bag','double','random','history'],'bag');
  for (const id of Object.keys(clearTypes)) $(id).checked=saved?.[id] ?? (id.includes('Full') || legacy?.rings===true);
  for (const id of ['freeSliceGravity','freePlaneGravity','freeOneStep']) $(id).checked=saved?.[id] ?? (id==='freeSliceGravity');
  const pool=()=>pieces.filter(p=>$('freePool'+p.id).checked).map(p=>p.id);
  // Older bags could contain a paired choice instead of its individual pieces.
  const savedPool=Array.isArray(saved?.pool) ? new Set(saved.pool) : null;
  if (savedPool?.has(10)) { savedPool.add(3); savedPool.add(4); }
  if (savedPool?.has(11)) { savedPool.add(5); savedPool.add(6); }
  for (const p of pieces) $('freePool'+p.id).checked=savedPool ? savedPool.has(p.id) : !p.spatial || legacy?.spatial!==false;
  if (!pool().length) $('freePool1').checked=true;
  function refresh() {
    const enabled=pool();
    for(const p of pieces) $('freePool'+p.id).disabled=enabled.length===1 && enabled[0]===p.id;
    for(const id of ['freeTiming','freeSliceGravity','freePlaneGravity','freeOneStep']) $(id).disabled=$('freeGravity').value==='off';
  }
  refresh();
  $('freeSettings').onchange=e=>{
    refresh();
    if(e.target.id.startsWith('freePool') || e.target.id==='freeRandomizer') onBagChange();
    const checks=Object.fromEntries([...Object.keys(clearTypes),'freeSliceGravity','freePlaneGravity','freeOneStep'].map(id=>[id,$(id).checked]));
    try {localStorage.setItem(key,JSON.stringify({...checks,pool:pool(),randomizer:$('freeRandomizer').value,gravity:$('freeGravity').value,timing:$('freeTiming').value}));} catch {}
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
