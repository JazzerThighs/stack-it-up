import {CubeStack} from '../engine/coordinates.js';
import {cubeRotations,matrix,quaternion} from '../input/orbit-math.js';
import {IDENTITY} from '../render/transforms.js';
import {UnverifiedSession} from '../platform/session-store.js';
import {CubeSession} from './cube-session.js';
import {displayIndex,practicePair,ROTATIONS} from './model.js';
import {pieceMasks,shape} from './explode/model.js';
import {invariant} from './data-store.js';

// Only retain a bounded undo tail. Reset and the original fragment cuts are
// independent snapshots even when the tail starts after the Reset position.
const MAX_MOVES=1024;
const MAX_ACTIONS=128;
const array=(v,n)=>Array.isArray(v)&&v.length===n;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function check(ok){if(!ok)throw Error('Invalid packing checkpoint');}

function rotationIndex(cell){
  if(!cell.solidRotation)return null;
  const index=cubeRotations.findIndex(r=>same(r,cell.solidRotation));
  check(index>=0);
  return index;
}
export function encodeCells(cells){
  return cells.map(c=>[c.piece,c.color,c.assemblyOrigin,rotationIndex(c)]);
}
// Undo a cubie's orientation to compare its original position across cuts.
// A lock can rebase the assembly origin without resetting solid rotations.
function localPosition(cell,i){
  const m=cell.solidRotation||IDENTITY,[x,y,z]=CubeStack.xyz(i).map(v=>v-1);
  return [0,3,6].map(k=>m[k]*x+m[k+1]*y+m[k+2]*z);
}
function decodeCells(rows,initial){
  check(array(rows,27));
  const seen=new Set(),counts=Array(7).fill(0),colors=new Map();
  const cells=rows.map((row,i)=>{
    check(array(row,4));
    const [piece,color,origin,r]=row;
    check(integer(piece,-1,5)&&typeof color==='string'&&
      (piece<0?/^[wlkd]$/:/^[bymogrBDFd]$/).test(color));
    check(integer(origin,0,26)&&!seen.has(origin)&&(r===null||integer(r,0,23)));
    seen.add(origin);
    counts[piece+1]++;
    if(piece>=0){
      check(!colors.has(piece)||colors.get(piece)===color);
      colors.set(piece,color);
    }
    const c=Object.defineProperty({piece,color},'assemblyOrigin',{value:origin,writable:true,configurable:true});
    if(r!==null)Object.defineProperty(c,'solidRotation',{value:cubeRotations[r].slice(),configurable:true});
    if(initial){
      const source=initial[origin];
      check(source.piece===piece&&source.color===color&&same(localPosition(source,origin),localPosition(c,i)));
    }else check(i===origin);
    return c;
  });
  check(same(counts,[3,4,4,4,4,4,4]));
  if(initial)check(ROTATIONS.some(rot=>[4,10,12,14,16,22].every(i=>rot[i]===cells[i].assemblyOrigin)));
  return cells;
}
function samePose(a,b){
  return a.every((c,i)=>c.piece===b[i].piece&&c.assemblyOrigin===b[i].assemblyOrigin&&
    same(c.solidRotation||IDENTITY,b[i].solidRotation||IDENTITY));
}
function checkRotation(pose){
  check(array(pose,9)&&pose.every(Number.isFinite));
  const proper=matrix(quaternion(pose));
  check(pose.every((v,i)=>Math.abs(v-proper[i])<1e-5));
}

export function captureCube(view,explode){
  const {session:s}=view;
  let cut=Math.max(0,s.history.length-MAX_MOVES);
  if(explode){
    // Never let Undo expose part of an older packer action.
    const actions=explode.actions;
    if(actions.length>MAX_ACTIONS)cut=Math.max(cut,actions.at(-MAX_ACTIONS).start-s.historyOffset);
    const split=actions.find(a=>a.start<cut+s.historyOffset&&a.end>cut+s.historyOffset);
    if(split)cut=split.end-s.historyOffset;
    explode.actions=actions.slice(-MAX_ACTIONS).filter(a=>a.start>=s.historyOffset+cut);
  }
  const offset=s.historyOffset+cut;
  return {
    initial:encodeCells(s.initial),reset:encodeCells(s.checkpointCells),current:encodeCells(s.cells),
    offset,base:offset?encodeCells(s.history[cut]?.cells||s.cells):null,
    moves:s.history.slice(cut).map(h=>h.move),
    camera:{orientation:Array.from(view.orientation),yaw:view.yaw,pitch:view.pitch,roll:view.roll},
  };
}
export function restoreCube(saved){
  const {camera,moves,offset}=saved;
  checkRotation(camera.orientation);
  check([camera.yaw,camera.pitch,camera.roll].every(Number.isFinite));
  check(integer(offset,0,Number.MAX_SAFE_INTEGER-MAX_MOVES)&&Array.isArray(moves)&&moves.length<=MAX_MOVES);
  const session=new CubeSession();
  session.initial=decodeCells(saved.initial);
  session.checkpointCells=decodeCells(saved.reset,session.initial);
  session.cells=offset?decodeCells(saved.base,session.initial):session.checkpointCells;
  session.historyOffset=offset;
  for(const move of moves){
    check(integer(move,0,29));
    session.commit(move);
  }
  const current=decodeCells(saved.current,session.initial);
  check(samePose(session.cells,current));
  return {session,camera};
}

export function reference(record){
  if(!record)return null;
  const {lineNumber,familyId,masks,extras}=record;
  return {lineNumber,familyId,masks,extras};
}
function recordReader(client,saved){
  const {info}=client;
  check(typeof saved.sourceSha256==='string'&&/^[0-9a-f]{64}$/.test(saved.sourceSha256));
  if(saved.dataset!==info.dataset)throw new UnverifiedSession();
  const changed=saved.sourceSha256!==info.sourceSha256;
  const records=new Map();
  return async ref=>{
    const {lineNumber,familyId,masks,extras}=ref;
    check(Number.isSafeInteger(lineNumber)&&lineNumber>0&&array(masks,6)&&masks.every(m=>integer(m,1,0x7ffffff))&&integer(extras,1,0x7ffffff));
    let p=records.get(lineNumber);
    if(!p&&lineNumber<=info.count){
      try{p=await client.record(lineNumber);}catch{throw new UnverifiedSession();}
      records.set(lineNumber,p);
    }
    // Even with an unchanged line number, verify all six physical IDs and
    // extras. Never adopt a different packing under an old source reference.
    if(!p||p.lineNumber!==lineNumber||p.familyId!==familyId||!same(p.masks,masks)||p.extras!==extras){
      if(changed)throw new UnverifiedSession();
      throw Error('Packing reference mismatch');
    }
    return p;
  };
}
function isPacking(cells,record){
  const masks=pieceMasks(cells);
  return ROTATIONS.some(rotation=>record.masks.every(mask=>{
    let rotated=0;
    for(let i=0;i<27;i++)if(mask&(1<<i))rotated|=1<<rotation[displayIndex(i)];
    return masks.includes(rotated);
  }));
}
function checkExplode(state,session){
  check(typeof state.enabled==='boolean'&&array(state.owners,6)&&new Set(state.owners).size===6&&state.owners.every(i=>integer(i,0,5)));
  if(state.enabled)checkRotation(state.savedPose);
  check((array(state.folded,0)||array(state.folded,6))&&state.folded.every(v=>typeof v==='boolean'));
  function validate(locks,cells){
    const masks=pieceMasks(cells);
    check(array(locks,6)&&locks.every((letter,i)=>letter===false||
      typeof letter==='string'&&letter.split('/').every(l=>/^[OTJLSZBDF]$/.test(l))&&
      letter.split('/').some(l=>shape(masks[i]).split('/').includes(l))));
  }
  validate(state.locks,session.cells);
  check(Array.isArray(state.actions)&&state.actions.length<=MAX_ACTIONS);
  let end=session.historyOffset;
  for(const a of state.actions){
    check(integer(a.start,end,session.turnCount)&&integer(a.end,a.start,session.turnCount));
    validate(a.locks,session.history[a.start-session.historyOffset]?.cells||session.cells);
    end=a.end;
  }
  check(!state.actions.length||end===session.turnCount);
}
export async function restoreFamily(saved,client,checkFilters){
  const read=recordReader(client,saved);
  const source=await read(saved.source);
  const reset=saved.reset===null?null:await read(saved.reset);
  const cube=restoreCube(saved.cube),s=cube.session;
  const masks=pieceMasks(s.initial);
  check(invariant(masks,0x7ffffff^masks.reduce((a,b)=>a|b,0))===invariant(source.masks,source.extras));
  check(!reset||reset.familyId===source.familyId&&isPacking(s.checkpointCells,reset));
  let locked=null;
  if(saved.locked!==null){
    const {shapes,colors}=saved.locked,record=await read(saved.locked.record);
    check(typeof shapes==='boolean'&&typeof colors==='boolean'&&(shapes||colors));
    const cells=decodeCells(saved.locked.cells);
    check(record.familyId===source.familyId&&isPacking(cells,record)&&samePose(cells,s.initial));
    if(colors)check(cells.every((c,i)=>c.color===s.initial[i].color));
    locked={shapes,colors,record,cells};
  }
  checkExplode(saved.explode,s);
  check(checkFilters(saved.filters)&&(!locked||saved.filters.family===source.familyId));
  return {source,reset,cube,locked,explode:saved.explode,filters:saved.filters};
}
export async function restoreSolver(saved,client,presentation,checkFilters){
  const read=recordReader(client,saved);
  const a=await read(saved.source),b=await read(saved.target);
  const pair=practicePair(presentation(a).packing,presentation(b).packing);
  const left=restoreCube(saved.left),right=restoreCube(saved.right);
  const {tab,turnTarget,scrambled,filters}=saved;
  check(['start','target'].includes(tab)&&typeof turnTarget==='boolean'&&typeof scrambled==='boolean'&&checkFilters(filters));
  for(const [cube,reference] of [[right,pair.right],[left,scrambled?pair.right:pair.left]]){
    const s=cube.session;
    check(samePose(s.initial,s.checkpointCells));
    const origins=new Set(),indices=[];
    for(const [i,c] of s.initial.entries()){
      const [x,y,z]=localPosition(c,i),index=(x+1)*9+(y+1)*3+z+1;
      check(!origins.has(index)&&reference[index].piece===c.piece);
      if(cube===right||!scrambled)check(i===index&&c.solidRotation===undefined);
      indices.push(index);
      origins.add(index);
    }
    check(ROTATIONS.some(rot=>[4,10,12,14,16,22].every(i=>rot[i]===indices[i])));
  }
  return {a,b,left,right,tab,turnTarget,scrambled,filters};
}
