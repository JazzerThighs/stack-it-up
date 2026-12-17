import {appStorage} from '../platform/storage.js';
import {preferenceStorage} from './preference-storage.js';
import {createSettingsStore} from './settings-store.js';
import {startupDefaults} from './startup-defaults.js';

export const viewportFlags = [
  'combined','animations','stageFaceMap','queueForecast','placementGlow','controlGrid',
  'stackGrid','combinedGrid','rearGridOnly','activeOutlines','customLayers','xray','topOutNewGame',
];
const order=startupDefaults.layerOrder;
const validOrder=value=>Array.isArray(value) && value.length===order.length &&
  new Set(value).size===order.length && value.every(id=>order.includes(id));
const fields=Object.fromEntries(viewportFlags.map(id=>[id,{value:startupDefaults.game[id]}]));
fields.layerOrder={value:order.slice(),validate:validOrder};
let storage;
try {storage=appStorage();} catch {}
// Existing installations keep the original top-out key.
const storageKey='stack-it-up.viewport';
export const viewport=createSettingsStore({storageKey,version:1,fields},preferenceStorage(fields,{topOutNewGame:'stack-it-up.topout-new'},storage));

export function bindViewportControls($){
  function refresh(){
    for(const id of viewportFlags)$(id).checked=viewport.values[id];
  }
  for(const id of viewportFlags){
    const input=$(id);
    input.addEventListener('change',()=>viewport.set(id,input.checked));
  }
  refresh();
  return viewport.subscribe(refresh);
}
