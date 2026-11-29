import {xyz} from '../render/geometry.js';
import {transformPoint} from '../render/transforms.js';
import {identity,matrix,snapTarget,viewAxisFrame} from '../input/orbit-math.js';
import {indexOf} from './pose.js';

// Piece poses are relative to the playfield. Camera tilt is already removed.
const upright={orbitHorizontal:0,orbitVertical:0,orbitRoll:0};
export function pieceCells(mask) {
  return Array.from({length:27},(_,i)=>i).filter(i=>mask & (1<<i)).map(xyz);
}
export function centroid(cells) {
  return [0,1,2].map(a=>cells.reduce((sum,p)=>sum+p[a],0)/cells.length);
}
export function modelPose(q,center,destination) {
  const rotation=matrix(q), rotated=transformPoint(center,{rotation});
  return {rotation,offset:destination.map((v,i)=>v-rotated[i])};
}
export function boundedShift(cells,delta) {
  return delta.map((v,a)=>Math.max(-1-Math.min(...cells.map(p=>p[a])),
    Math.min(1-Math.max(...cells.map(p=>p[a])),v)));
}
export function releasePose(cells,destination,q=identity) {
  const snapped=snapTarget(q,upright).q, rotation=viewAxisFrame(snapped);
  const rotated=cells.map(p=>transformPoint(p,{rotation})), center=centroid(rotated);
  const shift=boundedShift(rotated,destination.map((v,a)=>Math.round(v-center[a])));
  const mask=rotated.reduce((bits,p)=>bits | 1<<indexOf(p.map((v,a)=>v+shift[a]+1)),0);
  return {q:snapped,mask,center:center.map((v,a)=>v+shift[a])};
}

