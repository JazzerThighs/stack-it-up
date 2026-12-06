import {S} from '../../engine/snapshot.js';
import {gameCellStickers} from '../../ui/face-map.js';
import {familyCellStickers} from '../family-facemaps.js';
import {appearanceViewFor,withViewAppearance} from '../../ui/view-appearance.js';

function material(color){
  if(/^#[0-9a-f]{6}$/i.test(color))return color;
  const match=/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
  if(!match)throw Error('Cannot resolve cubie color '+color);
  return '#'+match.slice(1).map(channel=>Number(channel).toString(16).padStart(2,'0')).join('');
}
// Copy only actual surfaces, never wireframes, hover guides or placement ghosts.
// Renderer buffers are shared with subsequent frames and must stay attached.
function surfaces(buffers){
  return buffers.filter(b=>b?.data?.length).map(b=>b.data.slice());
}
export function gamePrintSnapshot(state,title,renderer){
  if(!state)throw Error('Start the game before exporting its cube.');
  const stickers=gameCellStickers(state);
  const geometry=renderer && {
    stack:surfaces([renderer.stackMesh]),
    active:surfaces([renderer.activeOnly,renderer.floatingMesh,renderer.centers,renderer.identityMesh,
      renderer.reconstructedMesh,renderer.reconstructedSolids]),
    activeMask:state[S.ACTIVE]|state[S.FLOATING],
  };
  return {title,frame:'game',geometry,cells:stickers.map((s,i)=>{
    const bit=1<<i;
    const active=(state[S.ACTIVE]|state[S.FLOATING])&bit;
    const label=active?(state[S.FLOATING]&bit?'floating':'active'):(s?'stack '+state[S.IDS+i]:'empty');
    return {color:s?material(s.color):'#DDDDDD',label:s?.overlap?label+' over stack '+state[S.IDS+i]:label};
  })};
}
export function explorerPrintSnapshot(view,title){
  if(!view?.cells || view.destroyed || view.busy || view.currentAnimation || view.demoPlaying || view.explode?.working || (view.orbitOnly && !view.readOnly)){
    throw Error('Finish the current turn or playback before exporting.');
  }
  const stickers=withViewAppearance(appearanceViewFor(view.displayId),view,config=>
    familyCellStickers(config?{...view,assembly:config}:view,view.cells));
  return {title,frame:'explorer',cells:stickers.map((s,i)=>({
    color:s?material(s.color):'#DDDDDD',label:view.cells[i]?.piece>=0?'piece '+(view.cells[i].piece+1):'extra',
  }))};
}

export async function captureExplorerPrint(view,title){
  const generation=view?.generation,cells=view?.cells,geometry=view?.geometry;
  if(geometry && !await geometry.ready())throw Error('Retry graphics before exporting.');
  if(view?.generation!==generation || view?.cells!==cells || view?.geometry!==geometry ||
     geometry && (geometry.pending || geometry.readyKey!==geometry.base.key)){
    throw Error('The cube changed during export. Please try again.');
  }
  const snapshot=explorerPrintSnapshot(view,title);
  const stack=surfaces([view.solid,...(view.fixedSolidBuffers||[])]);
  if(!stack.length)throw Error('The cube has no prepared surfaces to print.');
  return {...snapshot,geometry:{stack}};
}
