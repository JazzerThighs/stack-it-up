import {pieces} from '../engine/pieces.js';
import {cubeRotations} from '../input/orbit-math.js';
import {IDENTITY,transformPoint} from '../render/transforms.js';
import {pieceCells,centroid} from './gesture-pose.js';
import {indexOf} from './pose.js';
import {validFreeRules} from './settings.js';
import {createRandomizer,advanceSeed} from './randomizer.js';

function check(condition) {
  if(!condition)throw Error('Invalid Free Placement session');
}
const isPiece=id=>Number.isInteger(id) && pieces[id-1]?.id===id;
const isSeed=n=>Number.isInteger(n) && n>0 && n<=0xffffffff;
const matches=(a,b)=>Array.isArray(a) && a.length===b.length && b.every((value,i)=>value===a[i]);

// Texture coordinates refer to the original spawn, even when a symmetrical
// rotation leaves the occupied mask unchanged. Reconstruct it to check the pose.
function validatePose(id,mask,pose) {
  check(isPiece(id) && pieces[id-1].placements.includes(mask));
  const cells=pieceCells(mask),center=centroid(cells);
  check(matches(pose?.center,center) && Array.isArray(pose.origin) && pose.origin.length===3 &&
    pose.origin.every(Number.isFinite) && cubeRotations.some(r=>matches(pose.rotation,r)));
  const inverse=pose.rotation.map((_,i)=>pose.rotation[(i%3)*3+Math.floor(i/3)]);
  let spawn=0;
  for(const cell of cells) {
    const original=transformPoint(cell.map((v,i)=>v-center[i]),{rotation:inverse,offset:pose.origin});
    check(original.every(v=>Number.isInteger(v) && Math.abs(v)<=1));
    spawn|=1<<indexOf(original.map(v=>v+1));
  }
  check(pieces[id-1].placements.includes(spawn));
}

function restoreSegments(segments,board,ids) {
  check(Array.isArray(segments) && segments.length===27);
  const groups=new Map();
  return segments.map((segment,i)=>{
    if(!board[i]){check(segment===null);return null;}
    const {mask,origin,patternPose}=segment;
    check(Number.isInteger(origin) && origin>=0 && origin<27 && (mask & (1<<origin)));
    let group=groups.get(ids[i]);
    if(!group) {
      validatePose(board[i],mask,patternPose);
      group={source:{mask},patternPose,seen:0};
      groups.set(ids[i],group);
    }
    check(group.source.mask===mask && !(group.seen & (1<<origin)) &&
      matches(patternPose.center,group.patternPose.center) && matches(patternPose.origin,group.patternPose.origin) &&
      matches(patternPose.rotation,group.patternPose.rotation));
    group.seen|=1<<origin;
    return {source:group.source,origin,rotation:IDENTITY,patternPose:group.patternPose};
  });
}

export function makeDraw(seeds,rules,saved) {
  return createRandomizer(rules.pool,rules.randomizer,()=>{
    seeds.queue=advanceSeed(seeds.queue);
    return seeds.queue/0x100000000;
  },saved);
}

export function captureFreeGame(engine,game,rules) {
  const {piece,mask,patternPose,queue,held,holdUsed,autoHeld,over,seeds,draw,stackShapes}=game;
  return {
    words:engine.exportFreeState(),rules,piece,mask,patternPose,queue,held,holdUsed,autoHeld,over,
    seeds,randomizer:draw.snapshot(),
    segments:stackShapes.map(cell=>cell && ({
      mask:cell.source.mask,origin:cell.origin,patternPose:cell.patternPose
    }))
  };
}

export function restoreFreeGame(engine,data) {
  const {words,rules,piece,mask,patternPose,queue,held,holdUsed,autoHeld,over,seeds,randomizer,segments}=data;
  check(Array.isArray(words) && words.length===59 && validFreeRules(rules));
  check(isPiece(piece) && (held===null || isPiece(held)) &&
        [holdUsed,autoHeld,over].every(v=>typeof v==='boolean'));
  check((!holdUsed || held!==null) && (!autoHeld || holdUsed) && (!over || autoHeld));
  check(Array.isArray(queue) && queue.length===5 && queue.every(id=>rules.pool.includes(id)));
  check(isSeed(seeds?.queue) && isSeed(seeds.gravity) && randomizer?.mode===rules.randomizer);
  const draw=makeDraw(seeds,rules,randomizer);
  // Five queued previews have already been drawn, even after a pool change.
  if(randomizer.mode==='history')check(!randomizer.first && randomizer.history.length===4 &&
    matches(randomizer.history,queue.slice(1)));
  const board=Uint32Array.from(words.slice(5,32)),ids=Uint32Array.from(words.slice(32));
  const occupied=board.reduce((bits,id,i)=>id ? bits|(1<<i) : bits,0);
  const fits=id=>pieces[id-1].placements.some(m=>!(m&occupied));
  check(over===!fits(piece) && (!autoHeld || !fits(held)));
  // A committed drag may overlap the stack. Placement stays disabled until moved.
  if(over)check(mask===0 && patternPose===null);
  else validatePose(piece,mask,patternPose);
  const stackShapes=restoreSegments(segments,board,ids);
  // The native import is transactional and must be the last fallible operation.
  check(engine.importFreeState(words));
  return {board,ids,occupied,placed:words[2],clears:words[3],stackShapes,piece,mask,patternPose,
    queue,held,holdUsed,autoHeld,over,seeds,draw};
}
