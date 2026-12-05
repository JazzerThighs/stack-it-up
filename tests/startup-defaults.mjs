import assert from 'node:assert/strict';
import fs from 'node:fs';
import {startupDefaults,createStartupDefaults,applyStartupDefaults,hasStartupControl} from '../web/ui/startup-defaults.js';
import {createSettingsStore} from '../web/ui/settings-store.js';
// The author's function is authoritative, including resets and saved-value precedence.
const original=startupDefaults.appearance.cubieScale;
startupDefaults.appearance.cubieScale=72;
const schema=JSON.parse(fs.readFileSync(new URL('../data/appearance-settings.json',import.meta.url)));
const saved=new Map();const storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
const a=createSettingsStore(schema,storage);assert.equal(a.values.cubieScale,72);
a.set('cubieScale',85);
const b=createSettingsStore(schema,storage);assert.equal(b.values.cubieScale,85);
b.reset('cubie');assert.equal(b.values.cubieScale,72);
assert.equal(JSON.parse(saved.get(schema.storageKey)).values.cubieScale,72);
startupDefaults.appearance.cubieScale=original;
assert.notEqual(createStartupDefaults(),startupDefaults,'Defaults function creates independent values');
// Initialization is root-specific and never rewrites live choices on reuse.
const controls=new Map(Object.keys(startupDefaults.game).map(id=>[id,{}]));
const root={getElementById:id=>controls.get(id)};
applyStartupDefaults(root,'game');assert.equal(controls.get('scienceMode').checked,startupDefaults.game.scienceMode);
controls.get('scienceMode').checked=!startupDefaults.game.scienceMode;
applyStartupDefaults({getElementById:id=>controls.get(id)},'game');
assert.equal(controls.get('scienceMode').checked,!startupDefaults.game.scienceMode);
const other=new Map(Object.keys(startupDefaults.explorer).map(id=>[id,{}]));
applyStartupDefaults({getElementById:id=>other.get(id)},'explorer');
assert.equal(other.get('familySelect').value,startupDefaults.explorer.familySelect);
for(const [scope,nodes] of [['game',controls],['explorer',other]]) {
  // The game model was deliberately changed above to check once-only startup.
  for(const [id,value] of Object.entries(startupDefaults[scope])) {
    if(!hasStartupControl(scope,id) || scope==='game'&&id==='scienceMode')continue;
    assert.equal(nodes.get(id)[typeof value==='boolean'?'checked':'value'],typeof value==='boolean'?value:String(value),scope+'.'+id);
  }
}
// Every authored default must have a corresponding field; catch typo/no-op edits.
for(const domain of ['appearance','display','controls','orbit']){
 const schema=JSON.parse(fs.readFileSync(new URL(`../data/${domain}-settings.json`,import.meta.url)));
 for(const id of Object.keys(startupDefaults[domain]))assert(Object.hasOwn(schema.fields,id),`${domain}.${id} exists`);
 const module=await import(`../web/ui/${domain}-schema.js`);
 createSettingsStore(module[domain+'Schema']);
}
for(const scope of ['game','explorer']){
 const html=fs.readFileSync(new URL(scope==='game'?'../web/index.html':'../web/explorer/index.html',import.meta.url),'utf8');
 for(const id of Object.keys(startupDefaults[scope]).filter(id=>hasStartupControl(scope,id)))assert(html.includes(`id="${id}"`),`${scope}.${id} exists`);
}
console.log('PASS: curated defaults precede saved preferences, resets use curated values, startup runs once per root and every default names a real setting.');

// Exercise a customized bag and partial legacy preferences independently of the game.
const {bindFreeRules}=await import('../web/free-placement/settings.js');
const free=new Map();
const control=id=>{if(!free.has(id))free.set(id,{});return free.get(id);};
const persisted=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>persisted.get(key)??null,setItem:(key,v)=>persisted.set(key,v)}});
Object.assign(startupDefaults.freePlacement,{gravity:'random',pool:[2,8],freeFullFace:false});
assert.deepEqual(bindFreeRules(control,()=>{}).pool(),[2,8]);
assert.equal(control('freeGravity').value,'random');
assert.equal(control('freeFullFace').checked,false);
persisted.set('stack-it-up.free-placement.settings.v1',JSON.stringify({gravity:'2',rings:true}));
persisted.set('stack-it-up.free-placement.settings.v2',JSON.stringify({pool:[10],freeRingFace:false}));
assert.deepEqual(bindFreeRules(control,()=>{}).pool(),[3,4]);
assert.equal(control('freeGravity').value,'down');
assert.equal(control('freeTiming').value,'always');
assert.equal(control('freeRingFace').checked,false);
assert.equal(control('freeRingSlice').checked,true);
console.log('PASS: Free Placement uses authored defaults, restores paired bags and preserves explicit false overrides.');

control('resetFreeRules').onclick();
assert.deepEqual(bindFreeRules(control,()=>{}).pool(),[2,8]);
assert.equal(control('freeGravity').value,'random');
assert.equal(control('freeRingSlice').checked,startupDefaults.freePlacement.freeRingSlice);
