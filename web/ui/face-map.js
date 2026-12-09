import {S} from '../engine/snapshot.js';
import {activePieceColor} from '../engine/queue-pieces.js';
import {landedState} from './animations.js';
import {createStickerGrid,solidSticker} from './sticker-grid.js';
import {getViewAppearance,hasViewAppearance} from './view-appearance.js';
import {displaySettings} from './display-settings.js';
import {assemblyKind} from '../render/assembly.js';
import {activeAssembly,activeGroups} from '../render/active-assembly.js';
import {extraCubieColor} from '../render/extra-colors.js';
import {identifyMask} from '../explorer/family-exploration.js';
import {placedTetracubeColor} from '../render/tetracube-colors.js';
import {rebuildSlots} from '../render/active-cubie.js';
import {pieceIdentitySlots} from '../render/piece-mesh.js';
import {rgb} from '../render/geometry.js';

function gameStickers(state, currentStyle, rebuiltStyle, stack, slots, legacyActive, spatialStack, preview) {
  const stackMasks = new Map(), slotsByCell=[], stackSlots = pieceIdentitySlots(state,state.subarray(S.IDS,S.IDS+27));
  for(const [key,mask] of activeGroups(state,currentStyle,preview)){
    const current=key==='current'||key==='spare',extra=key.startsWith('extra:');
    const {kind}=activeAssembly(state,mask,current,extra,current?currentStyle:rebuiltStyle);
    for(let i=0;i<27;i++)if(mask&(1<<i))slotsByCell[i]={current,extra,kind};
  }
  const stackKey = i => state[S.IDS+i]+':'+state[i];
  for (let i=0;i<27;i++) {
    if (state[i]) {
      const key=stackKey(i);
      stackMasks.set(key,(stackMasks.get(key)||0)|(1<<i));
    }
  }
  return Array.from({length:27},(_,i)=>{
    if (slotsByCell[i]) {
      const {extra,current,kind}=slotsByCell[i];
      const active=current?currentStyle:rebuiltStyle;
      const color=current ? active.palette[activePieceColor(state[S.PIECE],state[S.ACTIVE],i)]
        : state[S.REBUILD_COLORS+i] ? active.palette[state[S.REBUILD_COLORS+i]]
        : extra ? extraCubieColor(i,active) : '#ffffff';
      const legacyBall=current && !state.freePlacement && legacyActive && (state[S.ACTIVE] & (1<<13));
      let sticker;
      if (legacyBall) sticker={kind:'ball',color:'rgb('+rgb(color).map(v=>Math.round(255*(v*.6+.4))).join(',')+')'};
      else if (kind==='solids' && current) sticker={kind:'ball',color};
      else if (kind==='solids') {
        const slot=slots.get(state.rebuildIds?.[i]) ?? Math.max(0,(state[S.BAND_IDS+i]||state[S.REBUILD_COLORS+i]||1)-1);
        sticker=solidSticker(slot,color,extra,active);
      } else sticker={kind:extra?'extra':'filled',color};
      sticker.overlap=!!state[i];
      return sticker;
    }
    if (!state[i]) return null;
    const mask=stackMasks.get(stackKey(i)), valid=!!identifyMask(mask);
    const color=stack.palette[state[i]];
    if (assemblyKind(stack,valid)==='solids') return solidSticker(stackSlots.get(state[S.IDS+i]),color,false,stack);
    const spatial=spatialStack && placedTetracubeColor(mask);
    return {kind:'filled',color:spatial||color};
  });
}

export function gameCellStickers(state,slots=rebuildSlots(state),preview=0){
  const active=getViewAppearance('active'),stack=getViewAppearance('stack');
  const rebuilt=state.freePlacement?active:getViewAppearance('reconstructed');
  return gameStickers(state,active,rebuilt,stack,slots,!hasViewAppearance('active'),
    !hasViewAppearance('stack') && displaySettings.stackPieces!=='retained',preview);
}

export function createGameFacemaps(hosts) {
  const grids=hosts.map(host => createStickerGrid(host));
  let prevState,prevMove,before,after,slots=new Map();
  return (state,animation,preview=0) => {
    if (!state) return;
    const moving=animation?.kind==='turn';
    if (!moving || prevState!==state || animation.move!==prevMove) {
      slots=rebuildSlots(state,slots);
      before=gameCellStickers(state,slots,preview);
      after=moving?gameCellStickers(landedState(state,animation.move),slots):before;
      prevState=state;prevMove=moving?animation.move:null;
    }
    for(const render of grids) render(state,before,after,moving?animation.t:0);
  };
}
