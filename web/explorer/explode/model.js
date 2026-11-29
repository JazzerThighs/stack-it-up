import {CubeStack, formatMove} from '../../engine/coordinates.js';
import {cellsOf, NOTATION} from '../model.js';
import {placements} from './placements.js';

// Stable projection roles. A future outer 4D cell can be added without changing ownership.
export const slots = ['U','R','F','D','L','B'];
export const notation = move => formatMove(move, "'", NOTATION);
export function pieceMasks(cells) {
  const masks=Array(6).fill(0);
  cells.forEach((c,i)=>{if(c?.piece>=0)masks[c.piece]|=1<<i;});
  return masks;
}
export function inventory(mask) {
  const counts=[0,0,0,0];
  for(const i of cellsOf(mask)) counts[CubeStack.xyz(i).filter(v=>v!==1).length]++;
  return counts.flatMap((n,i)=>n?[n+' '+['core','center','edge','corner'][i]+(n===1?'':'s')]:[]).join(' · ');
}

const lettersByMask = new Map();
for (const [letter, masks] of placements) {
  for (const mask of masks) {
    if (!lettersByMask.has(mask)) lettersByMask.set(mask, new Set());
    lettersByMask.get(mask).add(letter);
  }
}
export function shape(mask) {
  return [...(lettersByMask.get(mask) || [])].join('/');
}
