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
export function gamePrintSnapshot(state,title){
  if(!state)throw Error('Start the game before exporting its cube.');
  const stickers=gameCellStickers(state);
  return {title,frame:'game',cells:stickers.map((s,i)=>{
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
