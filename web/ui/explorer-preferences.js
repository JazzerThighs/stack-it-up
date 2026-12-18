import {appStorage} from '../platform/storage.js';
import {preferenceStorage} from './preference-storage.js';
import {createSettingsStore} from './settings-store.js';
import {startupDefaults} from './startup-defaults.js';

const defaults=startupDefaults.explorer;
const fields={
  positionalColors:{value:defaults.positionalColors},showSolved:{value:defaults.showSolved},
  showScrambled:{value:defaults.showScrambled},familyInspectFilters:{value:defaults.familyInspectFilters},
  familyDemoSpeed:{value:defaults.familyDemoSpeed,min:100,max:2000,step:10,rangePolicy:'reject'},
  familyDemoSpin:{value:defaults.familyDemoSpin,min:0,max:360,step:1,rangePolicy:'reject'},
};
const scalarKeys={
  familyInspectFilters:'stack-it-up.family-inspect',
  familyDemoSpeed:'stack-it-up.family-demo.turn-ms',familyDemoSpin:'stack-it-up.family-demo.spin-degrees',
};
let storage;
try{storage=appStorage();}catch{}
export const explorerPreferences=createSettingsStore({storageKey:'stack-it-up.explorer-preferences',version:1,fields},preferenceStorage(fields,scalarKeys,storage));
export function bindExplorerPreferences(root){
  const $=id=>root.getElementById(id),prefs=explorerPreferences;
  for(const id of ['familyExportSize','familyExportGap','familyExportLayout']){
    const control=$(id);
    if(control)control.value=String(startupDefaults.app[id]);
  }
  function refresh(){
    for(const id of ['showSolved','showScrambled','positionalColors'])$(id).checked=prefs.values[id];
    $('canonicalColors').checked=!prefs.values.positionalColors;
    for(const id of ['familyDemoSpeed','familyDemoSpin'])$(id).value=String(prefs.values[id]);
    $('familyDemoSpeedValue').textContent=(prefs.values.familyDemoSpeed/1000).toFixed(2)+' s';
    $('familyDemoSpinValue').textContent=prefs.values.familyDemoSpin?prefs.values.familyDemoSpin+'°/s':'Off';
  }
  for(const id of ['showSolved','showScrambled'])$(id).onchange=()=>prefs.set(id,$(id).checked);
  for(const id of ['positionalColors','canonicalColors'])$(id).onchange=()=>{if(prefs.values.positionalColors!==(id==='positionalColors'))prefs.set('positionalColors',id==='positionalColors');};
  for(const id of ['familyDemoSpeed','familyDemoSpin'])$(id).oninput=()=>prefs.set(id,Number($(id).value));
  $('resetFamilyDemo').onclick=()=>prefs.reset('familyDemo');
  refresh();return prefs.subscribe(refresh);
}
