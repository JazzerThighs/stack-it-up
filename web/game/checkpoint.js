import {cubeRotations} from '../input/orbit-math.js';
import {STATE_LAYOUT,STATE_MAX_VERSION} from '../engine/game-contract.js';
import {seedStackShapes} from '../engine/stack-shapes.js';
import {UnverifiedSession} from '../platform/session-store.js';

function check(ok){if(!ok)throw Error('Invalid Stack It Up checkpoint');}
const array=(value,n)=>Array.isArray(value)&&value.length===n;
const indexOf=matrix=>cubeRotations.findIndex(r=>r.every((v,i)=>matrix[i]===v));
const rotation=index=>{
  check(Number.isInteger(index)&&index>=0&&index<24);
  return cubeRotations[index].slice();
};

// A cleared piece can leave fragments on both layers. Preserve object identity
// for the original cut, even when two different pieces once used the same mask.
export function captureGame(engine,chooseNext){
  const state=engine.snapshot(),groups=new Map(),cuts=[];
  const fallback=seedStackShapes(state);
  function layer(cells,seed){
    return seed.map((occupied,i)=>{
      if(!occupied)return null;
      const cell=cells?.[i]||occupied;
      if(!groups.has(cell.source)){
        groups.set(cell.source,cuts.length);
        cuts.push(cell.source.mask);
      }
      return [groups.get(cell.source),cell.origin,indexOf(cell.rotation)];
    });
  }
  const stack=layer(state.stackShapes,fallback.stack);
  const floating=layer(state.floatingShapes,fallback.floating);
  return {words:engine.exportState(),chooseNext,visuals:{cuts,stack,floating,rotations:state.solidRotations.map(indexOf)}};
}

function decodeVisuals(words,{cuts,stack,floating,rotations}){
  check(Array.isArray(cuts)&&cuts.length<=54&&array(rotations,27));
  const sources=cuts.map(mask=>{
    check(Number.isInteger(mask)&&mask>0&&mask<2**27);
    return {mask};
  });
  // The generated native layout describes the fixed prefix and variable
  // queue. Check layer occupancy before touching the live engine.
  const [header,board,ids,queue,freed]=STATE_LAYOUT;
  const start=header.fields.length,q=start+board.words+ids.words;
  check(Number.isInteger(words[q])&&words[q]>=queue.min&&words[q]<=queue.max);
  const at=q+1+words[q]*queue.stride;
  check(Number.isInteger(words[at])&&words[at]>=0&&words[at]<=27);
  const free=new Set();
  for(let i=0;i<words[at];i++)free.add(words[at+1+i*freed.stride]);
  const seen=new Set(),used=new Set();
  function layer(cells,occupied){
    check(array(cells,27));
    return cells.map((row,i)=>{
      if(!occupied(i)){check(row===null);return null;}
      check(array(row,3));
      const [id,origin,r]=row;
      check(Number.isInteger(id)&&id>=0&&id<sources.length&&Number.isInteger(origin)&&origin>=0&&origin<27);
      check((sources[id].mask&(1<<origin))&&!seen.has(id*27+origin));
      seen.add(id*27+origin);used.add(id);
      return {source:sources[id],origin,rotation:rotation(r)};
    });
  }
  const shapes={stack:layer(stack,i=>words[start+i]!==0),floating:layer(floating,i=>free.has(i))};
  check(used.size===sources.length);
  return {shapes,rotations:rotations.map(rotation)};
}

export function restoreGame(engine,data,{legacy=false}={}){
  const {words,chooseNext}=data;
  check(Array.isArray(words)&&words.length<=512&&typeof chooseNext==='boolean');
  if(words[1]>STATE_MAX_VERSION)throw new UnverifiedSession();
  const visuals=legacy?undefined:decodeVisuals(words,data.visuals);
  check(engine.restoreState(words,visuals));
  return {restored:true,chooseNext};
}
