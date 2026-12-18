import {startupDefaults} from '../ui/startup-defaults.js';
// Backing surfaces and decorative motion belong to this display. Never write
// to the seven appearance profiles or use these values for mesh generation.
const key='stack-it-up.device-quality.v1';
const limits={full:2,balanced:1.5,saver:1};
const valid=value=>value==='auto'||Object.hasOwn(limits,value);
// MatchMedia objects stay live when an external pointer connects. Only
// allocate one across the canvas, mask and post-processing passes.
let pointer;
const touchDisplay=()=>!!(pointer??=globalThis.matchMedia?.('(pointer: coarse)'))?.matches;
export function createQuality({storage=()=>globalThis.localStorage,
  coarse=touchDisplay,
  ratio=()=>globalThis.devicePixelRatio||1}={}){
  let choice=valid(startupDefaults.app.deviceQuality)?startupDefaults.app.deviceQuality:'auto';
  try{
    const value=storage()?.getItem(key);
    if(valid(value))choice=value;
  }catch{}
  const effective=()=>choice==='auto'?(coarse()?'balanced':'full'):choice;
  function set(value){
    if(!valid(value))throw Error('Unknown display quality');
    choice=value;
    try{
      const store=storage();
      store?.setItem(key,value);
      return store?.getItem(key)===value;
    }catch{return false;}
  }
  return {set,get choice(){return choice;},get effective(){return effective();},
    get motion(){return choice!=='saver';},
    get pixelRatio(){return Math.min(ratio(),limits[effective()]);}};
}
export const quality=createQuality();
