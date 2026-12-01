import {CubeStack} from '../../engine/coordinates.js';
import {ROTATIONS,turn} from '../model.js';
import {planPracticePath} from '../practice-path.js';
import {placements} from './placements.js';
import {shape,slots,notation} from './model.js';

const positions=Array.from({length:27},(_,i)=>i);
const kinds=positions.map(i=>CubeStack.xyz(i).filter(x=>x!==1).length);
const centers=positions.filter(i=>kinds[i]===1);
const anchored=positions.reduce((mask,i)=>kinds[i]<=1?mask|1<<i:mask,0);
const corners=positions.filter(i=>kinds[i]===3);
const signature=mask=>(mask & anchored)+':'+corners.filter(i=>mask & 1<<i).length;
const byInventory=new Map();
for(const mask of new Set(placements.flatMap(([,masks])=>masks))){
  const key=signature(mask);
  if(!byInventory.has(key))byInventory.set(key,[]);
  byInventory.get(key).push(mask);
}
const matches=(mask,letter)=>!letter||letter.split('/').some(l=>shape(mask).split('/').includes(l));
const ownerAt=(masks,p)=>masks.findIndex(m=>m & 1<<p);
export const faceCenter=face=>centers.find(i=>{
  const [,axis,side]=CubeStack.moves[face%15];return CubeStack.xyz(i)[axis]===side;
});
export const setFaces=mask=>[0,1,2,3,4,5].filter(f=>mask & 1<<faceCenter(f));
export function outerOwners(masks){
  const owners=slots.map(()=>-1);
  const free=[];
  masks.forEach((mask,i)=>{
    const face=setFaces(mask)[0];
    if(face===undefined)free.push(i);else owners[slots.indexOf(notation(face))]=i;
  });
  return owners.map(i=>i<0?free.shift():i);
}
function rotate(mask,map){
  return positions.reduce((out,i)=>mask & 1<<i?out|1<<map[i]:out,0);
}
function domains(masks,locks,frame=ROTATIONS[0]){
  return masks.map((mask,i)=>{
    const choices=byInventory.get(signature(rotate(mask,frame)))||[];
    return [mask,...choices.filter(m=>m!==mask)].filter(m=>choices.includes(m)&&matches(m,locks[i]));
  });
}
// Free sets may be split. Only sets with a domain participate in the cover.
function fit(choices){
  const order=choices.map((_,i)=>i).filter(i=>choices[i]).sort((a,b)=>choices[a].length-choices[b].length);
  const target=Array(6).fill(0),failed=new Set();
  function place(depth,used){
    if(depth===order.length)return true;
    const key=used*8+depth;
    if(failed.has(key))return false;
    const i=order[depth];
    for(const mask of choices[i]){
      if(mask & used)continue;
      target[i]=mask;
      if(place(depth+1,used|mask))return true;
    }
    failed.add(key);return false;
  }
  return place(0,0)?target:null;
}
export function completions(masks,locks){
  const choices=domains(masks,locks),witness=fit(choices);
  let footprints=null;
  if(witness)for(const frame of ROTATIONS){
    if(masks.some((mask,i)=>locks[i] && rotate(mask & anchored,frame)!==(mask & anchored)))continue;
    const available=domains(masks,locks,frame);
    footprints=fit(available.map((d,i)=>locks[i]?[masks[i]]:d));
    if(footprints)break;
  }
  const fits=masks.map(()=>new Set()),options=masks.map(()=>new Map());
  for(let i=0;i<masks.length;i++){
    const letters=new Set(choices[i].flatMap(m=>shape(m).split('/')));
    for(const letter of letters){
      const required=choices.map((d,j)=>j===i?d.filter(m=>matches(m,letter)):d);
      const full=fit(required);
      if(full)fits[i].add(letter);
      const partial=fit(required.map((d,j)=>locks[j]||j===i?d:null));
      if(partial)options[i].set(letter,partial);
    }
  }
  return {witness,footprints,options,fits};
}
function shuffled(items) {
  const order=items.slice();
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}

// A neighbor shares a shape on the same physical set and changes at least
// one occupied footprint. Prefer retaining the shared set's exact placement.
export function demoNeighbor(masks) {
  const choices=domains(masks,[]).map(shuffled), order=shuffled(masks.map((_,i)=>i));
  const complete=masks.every(mask=>shape(mask));
  if(!complete)return {target:fit(choices),order};
  for(const keepFootprint of [true,false])for(const anchor of order){
    const shared=choices[anchor].filter(mask=>keepFootprint?mask===masks[anchor]:matches(mask,shape(masks[anchor])));
    for(const changed of order){
      const candidates=choices.slice();
      candidates[anchor]=shared;
      candidates[changed]=candidates[changed].filter(mask=>!masks.includes(mask));
      const target=fit(candidates);
      if(target)return {target,order:[anchor,...order.filter(i=>i!==anchor)]};
    }
  }
  return {target:null,order};
}
export function restoreShapes(masks,locks){
  return fit(domains(masks,locks).map((d,i)=>locks[i]?d:null));
}
export function repack(masks,locks,i){
  const current=masks[i],letter=locks[i]||shape(current);
  if(!letter)return null;
  const targets=new Map();
  for(const frame of ROTATIONS){
    const choices=domains(masks,locks,frame);
    for(const selected of choices[i]){
      if(targets.has(selected)||!matches(selected,letter))continue;
      const target=fit(choices.map((d,j)=>j===i?[selected]:locks[j]?d:null));
      if(target)targets.set(selected,target);
    }
  }
  const ordered=[...targets.keys()].sort((a,b)=>a-b);
  if(ordered.length>1)return targets.get(ordered[(ordered.indexOf(current)+1)%ordered.length]);
  return null;
}
const permutations=Array.from({length:30},(_,m)=>turn(positions,m));
function shortPath(source,end){
  // Encode each slot as one character so repeated labels collapse equivalent states.
  const key=cells=>String.fromCharCode(...cells.map(v=>v+1));
  function neighborhood(root){
    const paths=new Map([[root,[]]]),queue=[root];
    for(let i=0;i<queue.length;i++){
      const state=queue[i],path=paths.get(state);
      if(path.length===2)break;
      for(const [move,perm] of permutations.entries()){
        const next=perm.map(p=>state[p]).join('');
        if(paths.has(next))continue;
        paths.set(next,[...path,move]);queue.push(next);
      }
    }
    return paths;
  }
  const from=neighborhood(key(source)),to=neighborhood(key(end));
  let best=null;
  for(const [state,path] of from){
    const reverse=to.get(state);
    if(reverse&&(!best||path.length+reverse.length<best.length))
      best=[...path,...reverse.slice().reverse().map(m=>(m+15)%30)];
  }
  return best;
}
// Use distinct labels for pivoted cubies and one shared label per other locked
// set. The practice solver constructs and verifies a real Rubik turn sequence.
export function routeTo(masks,target,owner=-1,map=null,preferred=[]){
  const source=positions.map(p=>{
    const i=ownerAt(masks,p);
    if(i===owner&&owner>=0)return 30+p;
    return target[i]?i:-1;
  });
  const end=positions.map(p=>{
    const i=ownerAt(target,p);
    return i===owner&&owner>=0?30+map.indexOf(p):i;
  });
  const same=word=>word.reduce(turn,source).every((v,i)=>v===end[i]);
  if(same([]))return [];
  if(preferred.length&&same(preferred))return preferred;
  for(let m=0;m<30;m++)if(same([m]))return [m];
  const short=shortPath(source,end);
  if(short)return short;
  try{return planPracticePath(source,end);}
  catch(error){
    if(error.message!=='Permutation parity cannot be matched')throw error;
    return [0,...planPracticePath(turn(source,0),end)];
  }
}
export function centerRotation(masks,locks,move){
  const face=move%15,owner=ownerAt(masks,faceCenter(face));
  if(owner<0||!shape(masks[owner]))return null;
  const [,axis,,side]=CubeStack.moves[face],a=(axis+1)%3,b=(axis+2)%3;
  const sign=(move>=15)===(side===0)?-1:1;
  const step=positions.map(i=>{
    const p=CubeStack.xyz(i),x=p[a]-1,y=p[b]-1;
    p[a]=1-sign*y;p[b]=1+sign*x;return p[0]*9+p[1]*3+p[2];
  });
  let map=positions;
  for(let quarters=1;quarters<=3;quarters++){
    map=map.map(i=>step[i]);
    const rotated=rotate(masks[owner],map);
    if(!matches(rotated,locks[owner]))continue;
    for(const frame of ROTATIONS){
      // The same rigid center frame must carry every pivoted center to its goal.
      if(centers.some(p=>(masks[owner] & 1<<p)&&frame[p]!==map[p]))continue;
      const choices=domains(masks,locks,frame);
      const target=fit(choices.map((d,i)=>i===owner?[rotated]:locks[i]?d:null));
      if(target)return {owner,quarters,route:routeTo(masks,target,owner,map,quarters===3?[(move+15)%30]:Array(quarters).fill(move))};
    }
  }
  return null;
}
