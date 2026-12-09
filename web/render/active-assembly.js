import {S} from '../engine/snapshot.js';
import {SHAPE_RULES,RULE_CHECKS} from '../engine/game-contract.js';
import {choices} from '../engine/queue-pieces.js';
import {pieces,pieceByLetter} from '../engine/pieces.js';
import {identifyMask} from '../explorer/family-exploration.js';
import {assemblyKind} from './assembly.js';

// Match shape only. Occupancy, the other released groups and the current
// piece's progress must not change which silhouette this group earns.
function matchesGroup(state,mask,letter,current){
  // Outside faces have a definite handedness. Interior planes can be seen
  // from either side, so identifyMask returns J/L or S/Z there.
  const pieces=letter.split('/').map(pieceByLetter);
  const core=!!(mask&(1<<13));
  const middle=core || pieces.length>1;
  if(current){
    // The game accepts planar queue pieces on outside faces, or on a
    // middle plane for a core placement. A middle J/L can miss the core.
    if(middle && !core)return false;
    const allowed=choices(state[S.PIECE]);
    return pieces.some(piece=>allowed.includes(piece.id));
  }
  const first=31-Math.clz32(mask);
  const rule=state.groupRequirements?.[first];
  const rules=state.gameplayRules;
  if(rules!==undefined && rules!==0xffffffff && !(rules&SHAPE_RULES)){
    // Legacy connected, facebound reconstruction excludes spatial and
    // middle-plane shapes, including a J/L that misses the core.
    const facebound=(rules&(1<<RULE_CHECKS.fragmentsConnected)) && (rules&(1<<15));
    return !facebound || (!pieces[0].spatial && !middle);
  }
  // Native group_requirement_at already intersects the original shape,
  // queue pool and free choices for this particular released group.
  if(rule===undefined || rule&((1<<16)|(1<<17)))return true;
  return pieces.some(piece=>rule&(1<<(piece.id-1)));
}

// Catalog masks include both mirrors of planar pieces. Resolve handedness
// in the game's face coordinates once, rather than on every animation frame.
const candidates=new Map();
for(const piece of pieces)for(const mask of piece.placements){
  if(!candidates.has(mask))candidates.set(mask,identifyMask(mask));
}

// The engine can supply more than four cells to give the player alternative
// builds. Only a single four-cell choice can be assembled at any one time.
function currentFit(state,inventory,profile,preview){
  let blocked=0,wrong=0,available=0,mirror=0;
  const opposite=state[S.PIECE]===8?'F':state[S.PIECE]===9?'D':null;
  for(const [mask,letter] of candidates){
    if((mask&inventory)!==mask || !letter)continue;
    if(!matchesGroup(state,mask,letter,true)){
      if(profile.showWrongShapes){
        if(letter===opposite)mirror ||= mask;
        wrong ||= mask;
      }
      continue;
    }
    if(mask===preview)return mask;
    // A covered fit still has the right shape. Prefer an open alternative
    // when several choices fit, without tying detection to a pending turn.
    let occupied=false;
    for(let bits=mask;bits;bits&=bits-1){
      if(state[31-Math.clz32(bits&-bits)]){occupied=true;break;}
    }
    if(occupied)blocked ||= mask;
    else {
      available ||= mask;
      if(!preview)break;
    }
  }
  return available || blocked || mirror || wrong;
}

export function activeGroups(state,profile,preview=0){
  const groups=new Map();
  for(let i=0;i<27;i++)if((state[S.ACTIVE]|state[S.FLOATING])&(1<<i)){
    const floating=!!(state[S.FLOATING]&(1<<i));
    const id=!floating?'current':state.rebuildIds?.[i]?'rebuild:'+state.rebuildIds[i]:
      state[S.BAND_IDS+i]?'band:'+state[S.BAND_IDS+i]:'extra:'+i;
    groups.set(id,(groups.get(id)||0)|(1<<i));
  }
  const inventory=groups.get('current');
  if(inventory && !state.freePlacement && profile.whole==='whole'){
    let count=0;
    for(let bits=inventory;bits;bits&=bits-1)count++;
    if(count>4){
      const fit=currentFit(state,inventory,profile,preview || state.placementMask);
      if(fit){
        groups.set('current',fit);
        groups.set('spare',inventory^fit);
      }
    }
  }
  return groups;
}

export function activeAssembly(state,mask,current,extra,profile,mode=profile){
  const detected=!extra && identifyMask(mask);
  const rejected=detected && !state.freePlacement && profile.whole==='whole' &&
    profile.showWrongShapes===0 && !matchesGroup(state,mask,detected,current);
  const whole=!!detected && !rejected;
  let kind=assemblyKind(mode,whole,extra);
  // A retained source can itself be the rejected shape after loading a
  // saved game. Keep the cells separate even with retained fragments on.
  if(kind==='whole' && (rejected || (current && !whole && !state.freePlacement && profile.whole==='whole')))kind='cubies';
  return {whole,kind};
}
