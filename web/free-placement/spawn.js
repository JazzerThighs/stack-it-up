import {pieces} from '../engine/pieces.js';

export function resolveSpawn(next, occupied, held, takeNext) {
  const fit = id => pieces[id-1].placements.find(mask => !(mask & occupied)) || 0;
  const mask = fit(next);
  if (mask) return {id:next, mask, held, swapped:false};

  const replacement = held ?? takeNext();
  return {id:replacement, mask:fit(replacement), held:next, swapped:true};
}
