import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configureBuiltDefaults} from './fixtures/behavior-defaults.mjs';
import {createBrowserFixture} from './fixtures/browser.mjs';
import {client,official} from './packing-fixture.mjs';

const release=JSON.parse(fs.readFileSync(new URL('../dist/build-info.json',import.meta.url)));
const assets=new URL('../dist/'+release.assets+'/',import.meta.url);
await configureBuiltDefaults(assets);
const html=fs.readFileSync(new URL('explorer/index.html',assets),'utf8');
const records=new Map();
const storage={getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)};
const newest=mode=>[0,1].map(slot=>storage.getItem('stack-it-up.session.'+mode+'.'+slot))
  .filter(Boolean).map(v=>JSON.parse(v)).sort((a,b)=>b.revision-a.revision)[0];
const another=(await client.query({filters:{family:official.familyId},line:official.lineNumber,offset:1})).record;
const wait=async predicate=>{
  for(let i=0;i<100&&!predicate();i++)await new Promise(r=>setTimeout(r,5));
  assert(predicate(),'Timed out waiting for the packing controller');
};
let $,views,browser,app,destination,target;
async function mount(mode,options={}){
  if(browser){views.dispose();browser.restore();}
  browser=createBrowserFixture(html,{defaultValue:'',uniformLocation:()=>({}),
    globals:{window:{},cancelAnimationFrame(){},Option:class{constructor(label,value){this.text=this.textContent=label;this.value=value;}}}});
  $=browser.$;
  for(const [id,node] of browser.elements)node.id=id;
  for(const id of ['extraEdges','extraCenters','extraCorners'])$(id).value='any';
  const make=browser.document.createElement;
  $('familyExplode').after=node=>{$('familyExplode').nextElementSibling=node;};
  browser.document.createElement=tag=>{
    const node=make(tag);
    node.add=option=>node.append(option);
    if(tag==='select')Object.defineProperty(node,'options',{get(){return this.children;}});
    return node;
  };
  destination=make();
  destination.removeEventListener=type=>{delete destination.listeners[type];};
  target=false;
  destination.getAttribute=()=>String(target);
  destination.setAttribute=(_,value)=>{target=value==='true';};
  browser.document.getElementById=id=>id==='solverTurnTarget'?destination:id==='explorerPage'?{hidden:false}:$(id);
  browser.install();
  const {initializeSpatialExplorer}=await import(new URL('explorer/spatial-explorer.js',assets));
  app=await initializeSpatialExplorer({getElementById:$},{client,sharedSettings:true,storage:()=>storage,...options});
  views=app.views;
  await views.selectMode(mode);
  views.setActive(true);
}
async function select(mode){
  views.setActive(false);
  await views.selectMode(mode);
  views.setActive(true);
}
const family=()=>views.physicalTurnTarget('explorer');
const left=()=>views.physicalTurnTarget('solver');
const right=()=>views.physicalTurnTarget('solver',true);
const pose=cube=>cube.cells.map(c=>[c.piece,c.color,c.assemblyOrigin,c.solidRotation?.join(',')]);
const visibleSave=()=>assert($('packingSaveWarning').hidden,$('packingSaveMessage').textContent);

await mount('family');
await wait(()=>$('familyExploreProgress').textContent.includes('Packing found'));
visibleSave();
assert.equal(app.current.lineNumber,official.lineNumber);
assert(newest('family'));
assert(!newest('solver'));
await $('familyLockShapes').onclick();
await $('familyLockColors').onclick();
await app.query({line:another.lineNumber});
assert.equal(family().session.turnCount,0);
const reset=pose(family());
await family().play(6);
await family().play(13);
const familyPose=pose(family());
family().orientation=[0,0,-1,0,1,0,1,0,0];
$('familyInspectFilters').checked=true;
$('familyInspectFilters').onchange();
$('countMaxO').value='0';
await $('countMaxO').listeners.change();
$('symmetry').value='self';
await $('symmetry').listeners.change();
assert.match($('status').textContent,/^0 matching/);
assert.equal(newest('family').payload.filters.symmetry,'self');
assert.deepEqual(pose(family()),familyPose);
await select('practice');
assert(!$('familySelect').disabled);
$('practiceA').value=official.lineNumber;
$('practiceB').value=another.lineNumber;
await $('practiceLoad').onsubmit({preventDefault(){}});
await left().play(2);
await right().performTurn(17);
await $('practiceViewTarget').onclick();
const start=pose(left()),end=pose(right());
assert.equal(left().session.turnCount,1);
assert.equal(right().session.turnCount,1);
assert.equal(newest('solver').payload.tab,'target');
await select('family');
assert.deepEqual(pose(family()),familyPose);
assert($('familySelect').disabled);
assert.equal($('countMaxO').value,'0');
assert.equal($('symmetry').value,'self');
assert.equal(app.current.lineNumber,another.lineNumber);
assert.equal(family().lockedAssembly,'retained');
visibleSave();
await mount('family');
visibleSave();
assert.deepEqual(pose(family()),familyPose);
assert.equal($('familyLockShapes').textContent,'Unlock Shapes');
assert.equal($('familyLockColors').textContent,'Unlock Colors');
assert.equal($('countMaxO').value,'0');
assert.equal($('symmetry').value,'self');
assert.deepEqual(family().orientation,[0,0,-1,0,1,0,1,0,0]);
assert.equal(family().session.turnCount,2);
assert.equal(Object.getOwnPropertyDescriptor(family().cells[0],'assemblyOrigin').enumerable,false);
family().undo();
assert.equal(family().session.turnCount,1);
family().reset();
assert.deepEqual(pose(family()),reset);
await $('resetPackingFilters').onclick();
await wait(()=>$('familyExploreProgress').textContent.includes('Packing found'));
assert($('familyExploreTitle').textContent.includes('Detected: Family '+official.familyId));
console.log('PASS: recovered locked starter, retained cuts, camera, inspection outside filters, Reset, Undo and recomputed detection.');

await mount('practice');
visibleSave();
assert.equal($('practicePanel').dataset.active,'target');
assert.equal(app.current.lineNumber,another.lineNumber);
assert.deepEqual(pose(left()),start);
assert.deepEqual(pose(right()),end);
assert(!$('practiceDemonstrate').disabled);
await $('practiceViewStart').onclick();
target=true;
destination.listeners.click();
assert.equal(newest('solver').payload.turnTarget,true);
await mount('practice');
assert.equal(target,true);
assert.equal($('practicePanel').dataset.active,'start');
assert.equal(destination.textContent,'Turns: Target Cube');
assert.equal(left().history.length,1);
// Export one document from all four modes, including Hold in both games.
const {createSessionStore}=await import(new URL('platform/session-store.js',assets));
const {createEngine}=await import(new URL('engine/wasm.js',assets));
const {createLocalGame}=await import(new URL('ui/local-game.js',assets));
const {createFreeSession}=await import(new URL('free-placement/session.js',assets));
const {createFreeRules}=await import(new URL('free-placement/settings.js',assets));
const engine=await createEngine();
engine.game_init(97531);
const gameSave=createLocalGame({engine:()=>engine,started:()=>true,chooseNext:()=>false,storage:()=>storage});
assert(!gameSave.restore().restored);
assert(engine.game_hold());
assert(gameSave.save());
const freeSave=createFreeSession(engine,createFreeRules(null),{
  store:createSessionStore('free',{storage:()=>storage}),seed:()=>13579,
});
freeSave.start();
assert(freeSave.hold());
const heldPosition=engine.exportState();
const backups=await import(new URL('platform/backup.js',assets));
const {openProfile}=await import(new URL('platform/profile.js',assets));
const beforeUpgrade=Object.fromEntries(records);
let restoredSnapshot;
const upgrade=await openProfile({invoke:async(command,args)=>{
  if(command==='load_profile')return {token:'post-upgrade',values:{},previous:true};
  if(command==='previous_profile')return structuredClone(beforeUpgrade);
  assert.equal(command,'save_profile');
  assert.equal(args.expected,'post-upgrade');
  restoredSnapshot=args.values;
  return 'after-restore';
}});
const joined=await backups.exportBackup(await upgrade.beforeUpdate(),{client});
const parsed=await backups.previewBackup(joined,{client});
assert.deepEqual(parsed.included,['game','free','family','solver']);
assert.equal(restoredSnapshot,undefined);
await upgrade.replace(backups.restoredValues({},parsed));
assert.deepEqual(restoredSnapshot,parsed.values);
for(const mode of parsed.included){
  assert.deepEqual(JSON.parse(parsed.values['stack-it-up.session.'+mode+'.0']),newest(mode));
}
const different={...client,info:{...client.info,dataset:'other'}};
await assert.rejects(backups.previewBackup(joined,{client:different}),/verified/);
assert.deepEqual(engine.exportState(),heldPosition);
assert.deepEqual(pose(left()),start);
assert.deepEqual(pose(right()),end);
console.log('PASS: one backup preserves all four modes and refuses a mismatched catalog without changing the live positions.');
const moving=left();
let finishTurn;
moving.animate=()=>new Promise(resolve=>{finishTurn=resolve;});
const partial=moving.play(9);
views.setActive(false);
finishTurn();
await partial;
assert.deepEqual(pose(moving),start);
await mount('practice');
assert.deepEqual(pose(left()),start);
assert.deepEqual(pose(right()),end);
console.log('PASS: Solver restores both aligned cubes, independent tab and smart-cube destination. Pause discards unfinished turns.');

// Stop a scramble while the second turn is in flight, after the first was committed.
await $('practiceSwap').onclick();
const practice=left();
const original=practice.animate;
let frames=0,finishScramble;
$('practiceA').value=official.lineNumber;
$('practiceB').value=official.lineNumber;
await $('practiceLoad').onsubmit({preventDefault(){}});
practice.animate=async function(...args){
  if(++frames===2)return new Promise(resolve=>{finishScramble=resolve;});
  return original.apply(this,args);
};
const scramble=$('practiceScramble').onclick();
await wait(()=>finishScramble);
const completed=pose(practice);
assert.equal(newest('solver').payload.left.moves.length,1);
views.setActive(false);
finishScramble();
await scramble;
await mount('practice');
assert.deepEqual(pose(left()),completed);
assert.equal(left().session.turnCount,1);
assert.equal($('practiceDemonstrate').textContent,'Demonstrate path');
const unrelated=await client.record(1);
assert.notEqual(unrelated.familyId,official.familyId);
$('practiceB').value=unrelated.lineNumber;
await $('practiceLoad').onsubmit({preventDefault(){}});
await mount('practice');
assert($('practiceDemonstrate').disabled);
assert.match($('practiceStatus').textContent,/Comparison only/);
console.log('PASS: an interrupted scramble reopens at the last committed turn. An incompatible pair stays comparison-only.');

await select('family');
await $('familyLockColors').onclick();
await $('familyLockShapes').onclick();
await app.query({line:official.lineNumber});
const beforeExplode=family().orientation.slice();
$('familyExplode').onclick();
const menu=()=>family().host.children.find(c=>c.className==='explode-layer').children[1];
function command(value){
  const select=menu().children[1];
  select.value=value;select.onchange();
}
const choose=$('familyExplode').nextElementSibling;
assert.equal(choose.hidden,false);
choose.onclick();
const dialog=family().host.children.find(c=>c.id==='explodeSets');
assert(dialog.open);
const [,sets,,actions]=dialog.children;
assert.equal(sets.children.length,6);
for(const [index,button] of sets.children.entries()){
  button.onclick();
  assert(button.textContent.startsWith('Set '+(index+1)));
  assert(actions.children.find(b=>b.textContent==='Undo packer action').disabled);
}
const firstOwner=family().explode.snapshot().owners[0];
sets.children[firstOwner].onclick();
actions.children.find(b=>b.textContent==='Lock current shape').onclick();
assert(!dialog.open);
assert(family().explode.snapshot().locks[firstOwner]);
menu().children[0].onclick();
const savedLocks=family().explode.snapshot();
assert(savedLocks.locks.some(Boolean));
const beforeAction=pose(family()),rev=newest('family').revision;
let steps=0,finishGroup;
const active=family();
active.animate=async function(...args){
  if(++steps===2)return new Promise(resolve=>{finishGroup=resolve;});
  return original.apply(this,args);
};
command('next');
await wait(()=>finishGroup);
assert.equal(active.history.length,1);
assert.equal(newest('family').revision,rev,'no partial Explode saves');
views.setActive(false);
finishGroup();
await Promise.resolve();
assert.deepEqual(pose(active),beforeAction);
await mount('family');
assert.deepEqual(pose(family()),beforeAction);
assert.deepEqual(family().explode.snapshot(),savedLocks);
assert.match(family().host.children.find(c=>c.className==='explode-layer').children[0].textContent,/packing/i);
command('next');
await wait(()=>!family().explode.working);
assert(family().session.turnCount>1);
const afterAction=pose(family());
await mount('family');
assert.deepEqual(pose(family()),afterAction);
family().undo();
assert.deepEqual(pose(family()),beforeAction);
assert.deepEqual(family().explode.snapshot().locks,savedLocks.locks);
$('familyExplode').onclick();
assert.deepEqual(family().orientation,beforeExplode);
console.log('PASS: interrupted Explode rolls back as a group. Completed actions, constraints, menus, both camera poses and grouped Undo survive a restart.');

const {captureCube,restoreCube,restoreFamily}=await import(new URL('explorer/checkpoint.js',assets));
const {CubeSession}=await import(new URL('explorer/cube-session.js',assets));
const s=new CubeSession();
s.load(family().initial);
for(let i=0;i<1040;i++)s.commit(i%15);
const snapshot=captureCube({session:s,orientation:beforeExplode,yaw:0,pitch:0,roll:0});
const copy=restoreCube(JSON.parse(JSON.stringify(snapshot))).session;
assert.deepEqual(pose(copy),pose(s));
assert.equal(copy.turnCount,1040);
assert.equal(copy.history.length,1024);
copy.reset();
assert.equal(copy.turnCount,0);
assert.deepEqual(pose(copy),pose(family()));
for(const corrupt of [
  p=>p.current[0][2]=p.current[1][2],p=>p.current[3][3]=24,p=>p.moves.push(30),
  p=>p.initial[0][0]=99,p=>p.camera.orientation.fill(0),p=>p.moves.pop(),
]){
  const bad=structuredClone(snapshot);
  corrupt(bad);
  assert.throws(()=>restoreCube(bad));
}
const clean=newest('family').payload;
const {validateFilters}=await import(new URL('explorer/saved-filters.js',assets));
const check=validateFilters(client.info);
const older=structuredClone(clean.filters);
delete older.symmetry;
assert(check(older),'older saves without a symmetry choice remain valid');
assert(!check({...older,symmetry:'invalid'}));
const decode=p=>restoreFamily(p,client,()=>true);
const previousHash={...clean,sourceSha256:'0'.repeat(64)};
assert.equal((await decode(previousHash)).source.lineNumber,official.lineNumber);
const invalid={...previousHash,source:{...clean.source,masks:another.masks,extras:another.extras}};
const writer=createSessionStore('safety',{storage:()=>storage});
writer.open(decode);
writer.write(clean);
writer.write({...clean,cube:{...clean.cube,moves:[45]}});
const fallback=createSessionStore('safety',{storage:()=>storage});
assert.equal((await fallback.open(decode)).source.lineNumber,official.lineNumber);
assert.equal(fallback.status,'recovered');
fallback.write(invalid);
const protect=createSessionStore('safety',{storage:()=>storage});
assert.equal((await protect.open(decode)).source.lineNumber,official.lineNumber);
assert.equal(protect.status,'unverified');
assert.equal(protect.write(clean,{fresh:true}),false);
assert.deepEqual(newest('safety').payload,invalid);
console.log('PASS: bounded replay, invalid cell and camera rejection, older generation fallback, catalog revalidation and protected mismatches.');

const prior=structuredClone(records);
await mount('family',{storage:()=>{throw Error('Storage denied');}});
await family().play(0);
assert.match($('packingSaveMessage').textContent,/Storage unavailable/);
assert.deepEqual(records,prior);
console.log('PASS: unavailable storage leaves the packing playable and displays a warning.');

let unblock;
const slow={...client,record:id=>id===another.lineNumber?new Promise(resolve=>{unblock=()=>resolve(another);}):client.record(id)};
await mount('practice',{client:slow});
$('practiceA').value=another.lineNumber;
const pending=$('practiceLoad').onsubmit({preventDefault(){}});
const previous=newest('solver').payload;
views.setActive(false);
unblock();await pending;
assert.deepEqual(newest('solver').payload,previous);
console.log('PASS: a late pair lookup cannot replace the saved Solver after suspension.');

const faulty={...storage,setItem(){throw Error('Quota exceeded');}};
await mount('family',{storage:()=>faulty});
await family().play(3);
assert.match($('packingSaveMessage').textContent,/Could not save/);
faulty.setItem=storage.setItem;
$('packingSaveRetry').onclick();
visibleSave();
const retried=pose(family());
await mount('family');
assert.deepEqual(pose(family()),retried);
console.log('PASS: retry writes the current position after a transient quota error.');

// A whole-cube rotation built from two layer turns makes the visible cuts
// differ from the Reset frame before the player captures a locked starter.
family().reset();
await family().play(9);
await family().play(16);
await wait(()=>!$('familyLockShapes').disabled);
await $('familyLockShapes').onclick();
const rebased=pose(family()),floor=pose({cells:family().checkpointCells});
assert(floor.some((c,i)=>c[2]!==i));
assert(rebased.every((c,i)=>c[2]===i));
await mount('family');
assert.equal(family().lockedAssembly,'retained');
assert.deepEqual(pose(family()),rebased);
family().undo();
family().undo();
assert.deepEqual(pose(family()),floor);
console.log('PASS: a lock captured after turning keeps the new cut frame and earlier Undo floor across restart.');
const heldFamily=family();
for(let round=0;round<10;round++){
  await select('practice');
  const a=left(),b=right();
  assert(heldFamily.paused&&!a.paused&&!b.paused);
  await select('family');
  assert(a.paused&&b.paused&&!family().paused);
  assert.equal(family(),heldFamily);
  assert.deepEqual(pose(family()),floor);
}
console.log('PASS: 20 Explorer and Solver switches preserve the puzzle and suspend the hidden views.');
views.dispose();browser.restore();
