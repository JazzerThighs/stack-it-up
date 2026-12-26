import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBrowserFixture} from '../fixtures/browser.mjs';
import {openProfile,legacyGame,readValues,modeKeys} from '../../web/platform/profile.js';
import {adaptEngine} from '../../web/engine/wasm.js';
import {captureGame,restoreGame} from '../../web/game/checkpoint.js';
import {createLocalGame} from '../../web/ui/local-game.js';
import {createSessionStore} from '../../web/platform/session-store.js';
import {createFreeSession} from '../../web/free-placement/session.js';
import {createFreeRules} from '../../web/free-placement/settings.js';
import {exportBackup,previewBackup,restoredValues} from '../../web/platform/backup.js';
import {setViewAppearance,getViewAppearance} from '../../web/ui/view-appearance.js';
import {createSettingsStore} from '../../web/ui/settings-store.js';
import {orbitSchema} from '../../web/ui/orbit-schema.js';
import {createLaunchPreference} from '../../web/platform/launch.js';

const wasm=new WebAssembly.Module(readFileSync(new URL('../../dist/cube_stack.wasm',import.meta.url)));
function makeEngine(){
  const engine=adaptEngine(new WebAssembly.Instance(wasm).exports);
  engine.game_init(2345);
  return engine;
}
const memory=values=>({getItem:k=>values[k]??null,setItem:(k,v)=>{values[k]=v;}});
const screen='stack-it-up.last-screen.v1',orbit='stack-it-up.settling-orbit';
const spin='stack-it-up.family-demo.spin-degrees',address='stack-it-up.bluetooth.macHistory';
const initial=makeEngine();
assert(initial.game_hold());assert(initial.game_turn(3));
const legacy={
  [legacyGame]:JSON.stringify({version:1,words:initial.exportState(),chooseNext:true}),
  [orbit]:JSON.stringify({version:1,values:{orbitSettling:false}}),
  [screen]:'game',[spin]:'0',[address]:'["private"]','unrelated':'ignore',
};
const original=structuredClone(legacy);
function host(previous=null){
  let token='',values={},fail=false,hold=null;
  const writes=[];
  async function invoke(command,args){
    if(command==='load_profile')return {token,values:structuredClone(values),previous:!!previous};
    if(command==='previous_profile')return structuredClone(previous);
    assert.equal(command,'save_profile');
    const {expected}=args;
    writes.push(args);
    if(hold)await hold;
    if(fail)throw 'write';
    if(expected!==token)throw 'changed';
    values=structuredClone(args.values);
    token=String(writes.length);
    return token;
  }
  return {invoke,writes,legacy:()=>memory(legacy),get values(){return values;},
    fail:v=>{fail=v;},hold:v=>{hold=v;}};
}
const native=host(),profile=await openProfile(native);
assert.deepEqual(native.values,readValues(memory(legacy)));
assert.equal(native.values[spin],'0');
assert(!native.values[address]&&!native.values.unrelated);
assert.deepEqual(legacy,original);
const other=await openProfile(native);
let release;
native.hold(new Promise(resolve=>{release=resolve;}));
profile.storage.setItem(screen,'free');
const saving=profile.flush();
profile.storage.setItem(screen,'solver');profile.storage.setItem(screen,'explorer');
assert.equal(native.writes.length,2);
assert.equal(native.writes[1].values[screen],'free');
release();await saving;
assert.equal(native.writes.length,3);
assert.equal(native.values[screen],'explorer');
other.storage.setItem(screen,'solver');
assert.equal(await other.flush(),false);
assert.equal(other.status,'changed');
assert.equal(native.values[screen],'explorer');
native.fail(true);profile.storage.setItem(screen,'game');
assert.equal(await profile.flush(),false);assert.equal(profile.status,'unsaved');
assert.equal(native.values[screen],'explorer');
native.fail(false);assert(await profile.flush());
assert.equal(native.values[screen],'game');
assert.equal(profile.status,'ready');
const blocked=await openProfile({invoke:async()=>{throw 'unsupported';}});
blocked.storage.setItem(screen,'game');
assert(!await blocked.flush());assert(blocked.protected);
await assert.rejects(blocked.replace({}),/protected/);
const noMigration=host();
const denied=await openProfile({...noMigration,legacy(){throw Error('denied');}});
assert.equal(denied.status,'migration');assert.equal(noMigration.writes.length,0);
console.log('PASS: allowlisted migration, serialized coalescing, stale writer rejection, retry and protected formats.');

const current=makeEngine();
const local=createLocalGame({engine:()=>current,chooseNext:()=>true,started:()=>true,storage:()=>profile.storage});
assert.deepEqual(local.restore(),{restored:true,chooseNext:true});
assert.deepEqual(current.exportState(),initial.exportState());
assert(!current.game_undo(),'cold launch must have no synthetic Undo board');
assert(local.save());
for(let i=0;i<8;i++)if(current.game_turn(i))assert(local.save());
await profile.flush();
const latest=captureGame(current,true);
assert(latest.visuals.rotations.some(r=>r!==latest.visuals.rotations[13]));
const recovered=makeEngine();
assert(restoreGame(recovered,structuredClone(latest)).restored);
assert.deepEqual(captureGame(recovered,true),latest);
assert(!recovered.game_undo());
assert(recovered.importState(initial.exportState()));
assert(recovered.game_undo());
assert.deepEqual(recovered.exportState(),latest.words);
const invalid=structuredClone(latest);invalid.visuals.rotations[0]=99;
assert.throws(()=>restoreGame(recovered,invalid));
assert.deepEqual(recovered.exportState(),latest.words);
const cut=makeEngine(),pieces=cut.exportState();
pieces[4]=2;
pieces.splice(22,3,1,1,1);
pieces.splice(49,3,1,1,2);
assert(cut.importState(pieces));
const fragments=captureGame(cut,false);
// Two separate pieces had the same original shape before a clear.
fragments.visuals.cuts=[15,15];
fragments.visuals.stack[2][1]=0;
assert(restoreGame(recovered,fragments).restored);
const [a,b,c]=recovered.snapshot().stackShapes;
assert.equal(a.source,b.source);
assert.notEqual(a.source,c.source);
assert.deepEqual(captureGame(recovered,false),fragments);
fragments.visuals.stack[1][1]=0;
assert.throws(()=>restoreGame(recovered,fragments));
const free=createFreeSession(makeEngine(),createFreeRules(null),{
  store:createSessionStore('free',{storage:()=>profile.storage}),seed:()=>34567,
});
free.start();assert(free.hold());
const orbitStore=createSettingsStore(orbitSchema,profile.storage);
assert(orbitStore.set('orbitSnap',!createSettingsStore(orbitSchema).values.orbitSnap));
const launch=storage=>createLaunchPreference({installed:true,location:{},storage:()=>storage});
launch(profile.storage).remember('free');
assert(await profile.flush());
// Discard the live stores and engine. An installed cold launch must use
// the native snapshot even with stale pre-migration WebView data present.
const reopened=await openProfile(native);
assert.equal(reopened.status,'ready');
assert.equal(launch(reopened.storage).initial(),'free');
assert.deepEqual(createSettingsStore(orbitSchema,reopened.storage).values,orbitStore.values);
const nextEngine=makeEngine();
const nextGame=createLocalGame({engine:()=>nextEngine,started:()=>true,chooseNext:()=>true,storage:()=>reopened.storage});
assert(nextGame.restore().restored);
assert.deepEqual(captureGame(nextEngine,true),latest);
const nextFree=createFreeSession(nextEngine,createFreeRules(null),{
  store:createSessionStore('free',{storage:()=>reopened.storage}),
});
assert.equal(nextFree.game.held,free.game.held);
assert.deepEqual(nextFree.game.queue,free.game.queue);
assert.deepEqual(legacy,original);
console.log('PASS: cold launch restores both games, changed camera settings and selected screen from the same profile.');
console.log('PASS: legacy Hold migration, no launch Undo, manual import Undo and presentation round trip.');

const options={makeEngine,openClient:()=>{throw Error('Games must not load the catalog');}};
const data=readValues(profile.storage);
setViewAppearance('active','opacity',0);
data['stack-it-up.view-appearance']=JSON.stringify({version:1,views:{
  active:getViewAppearance('active'),reconstructed:{inheritActive:true}
}});
const text=await exportBackup(data,options);
assert(!text.includes('private')&&!text.includes('macHistory'));
const preview=await previewBackup(text,options);
assert.deepEqual(preview.included,['game','free']);
assert.equal(preview.values[spin],'0');
assert.equal(JSON.parse(preview.values[orbit]).values.orbitSettling,false);
assert.equal(JSON.parse(preview.values['stack-it-up.view-appearance']).views.active.opacity,0);
assert.equal(JSON.parse(preview.values['stack-it-up.view-appearance']).views.reconstructed.inheritActive,true);
await assert.rejects(previewBackup(text.replace('StackItUp-backup','StackItUp-state'),options));
const changedBackup=JSON.parse(text);
assert.equal(changedBackup.values[screen],'free');
changedBackup.values[screen]='solver';
await assert.rejects(previewBackup(JSON.stringify(changedBackup),options),/damaged/);
await assert.rejects(previewBackup('x'.repeat(2097153),options));
await assert.rejects(exportBackup({...data,[address]:'[]'},options));
await assert.rejects(exportBackup({...data,[orbit]:'{"version":1,"values":{"orbitSettling":"false"}}'},options));
await assert.rejects(exportBackup({...data,[spin]:'9999'},options));
const corrupt={};
const fake=createSessionStore('game',{storage:()=>memory(corrupt)});
fake.open(()=>null);fake.write(invalid);
await assert.rejects(exportBackup(corrupt,options),/verified/);
assert.throws(()=>restoredValues({...data,[modeKeys('free')[1]]:'{"version":7}'},preview),/newer/);
const replacement=restoredValues({...data,[modeKeys('solver')[0]]:'keep'},preview);
assert.equal(replacement[modeKeys('solver')[0]],'keep');
assert(!Object.hasOwn(replacement,legacyGame));
native.fail(true);await assert.rejects(profile.replace(replacement));
assert.equal(profile.storage.getItem(legacyGame),original[legacyGame]);
native.fail(false);await profile.replace(replacement);
profile.storage.setItem(screen,'solver');
await profile.flush();
assert.deepEqual(native.values,replacement,'pagehide cannot resave the old live board');
console.log('PASS: isolated backup preview, schema and engine rejection, retained settings and atomic profile replacement.');

// Run the actual built bootstrap with a WebView bridge double. Settings must
// observe the migrated cache during import, before the app creates its stores.
const dist=new URL('../../dist/',import.meta.url);
const live=host(preview.values);
let reloaded=false;
const fixture=createBrowserFixture(readFileSync(new URL('index.html',dist),'utf8'),{
  globals:{isTauri:true,localStorage:memory(legacy),__TAURI__:{core:live},cancelAnimationFrame(){},
    location:{hash:'',search:'',reload(){reloaded=true;}}},
});
fixture.install();
try{
  const {$,flush}=fixture;
  await import(new URL('boot.js',dist));
  for(let n=0;n<240&&$('engineStatus').textContent!=='Ready';n++){
    flush();await new Promise(r=>setTimeout(r,10));
  }
  assert.equal($('engineStatus').textContent,'Ready',$('startupError').textContent);
  const {context}=await import(new URL('app.js',dist));
  assert.deepEqual(context.engine.exportState(),initial.exportState());
  const {orbitSettings}=await import(new URL('input/orbit-settings.js',dist));
  assert.equal(orbitSettings.orbitSettling,false);
  assert(!live.values[address]);
  $('profileBackup').onclick();
  assert(!$('backupPrevious').hidden);
  await $('backupPrevious').onclick();
  assert.match($('backupStatus').textContent,/Pre-update positions loaded/);
  assert($('backupRestore').hidden);
  assert(!reloaded);
  await $('backupPreview').onclick();
  assert(!$('backupRestore').hidden,$('backupStatus').textContent);
  assert.deepEqual(context.engine.exportState(),initial.exportState());
  await $('backupCreate').onclick();
  assert($('backupText').value.includes('StackItUp-backup'),$('backupStatus').textContent);
  await $('backupPreview').onclick();
  assert(!$('backupRestore').hidden,$('backupStatus').textContent);
  $('backupText').value='different';$('backupText').oninput();
  assert($('backupRestore').hidden);
  await $('backupPreview').onclick();
  assert($('backupRestore').hidden);
  assert(!reloaded);
  $('backupText').value=text;$('backupText').oninput();
  await $('backupPreview').onclick();
  assert(!$('backupRestore').hidden,$('backupStatus').textContent);
  await $('backupRestore').onclick();
  assert(reloaded,$('backupStatus').textContent);
  assert.deepEqual(live.values,preview.values);
  assert.deepEqual(legacy,original);
  console.log('PASS: built bootstrap hydrates settings and Hold. Only a confirmed preview restores and reloads.');
}finally{fixture.restore();}
