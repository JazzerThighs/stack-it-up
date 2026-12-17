import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {adaptTransport} from '../web/engine/transport.js';
import {pieces} from '../web/engine/pieces.js';
import {createFreeSession} from '../web/free-placement/session.js';
import {createFreeRules} from '../web/free-placement/settings.js';
import {createRandomizer} from '../web/free-placement/randomizer.js';
import {captureFreeGame,restoreFreeGame} from '../web/free-placement/checkpoint.js';
import {createSessionStore} from '../web/platform/session-store.js';
import {pieceCells,centroid} from '../web/free-placement/gesture-pose.js';
import {cubeRotations} from '../web/input/orbit-math.js';
import {transformPoint} from '../web/render/transforms.js';
import {createBrowserFixture} from './fixtures/browser.mjs';

const module=new WebAssembly.Module(readFileSync(new URL('../dist/cube_stack.wasm',import.meta.url)));
const engine=()=>adaptTransport(new WebAssembly.Instance(module).exports);
const storageFor=map=>({
  getItem:key=>map.get(key)??null,
  setItem(key,value){map.set(key,value);}
});
function open(map=new Map(),options={}) {
  const wasm=engine(),settings=createFreeRules(null);
  for(const [key,value] of Object.entries(options))assert(settings.set(key,value));
  const storage=storageFor(map),store=createSessionStore('free',{storage:()=>storage});
  let seed=123456;
  const session=createFreeSession(wasm,settings,{store,seed:()=>++seed});
  const checkpoint=()=>structuredClone(captureFreeGame(wasm,session.game,settings.values));
  return {map,wasm,settings,storage,store,session,checkpoint};
}

function moveTo(session,mask) {
  const cells=pieceCells(session.game.mask),target=pieceCells(mask);
  const a=centroid(cells),b=centroid(target);
  const rotation=cubeRotations.find(rotation=>cells.every(p=>{
    const q=transformPoint(p.map((v,i)=>v-a[i]),{rotation,offset:b});
    return target.some(t=>t.every((v,i)=>v===q[i]));
  }));
  assert(rotation);
  assert(session.move(mask,rotation));
}

for(const mode of ['bag','double','history','random']) {
  const ids=[1,3,4,5,6,7,9];
  const first=createRandomizer(ids,mode,()=>0.5);
  const copy=createRandomizer(ids,mode,()=>0.5,first.snapshot());
  assert.deepEqual(Array.from({length:22},copy),Array.from({length:22},first));
  const a=open(new Map(),{pool:ids,randomizer:mode,gravity:'random',timing:'always'});
  const original=a.wasm.exportState();
  a.session.start();
  assert(a.session.hold());
  const v=a.checkpoint();
  assert(!a.session.hold());
  assert.deepEqual(a.checkpoint(),v);
  assert(a.session.place());
  assert(a.session.hold());
  const b=open(new Map(a.map));
  assert.equal(b.session.status,'restored');
  assert.deepEqual(b.checkpoint(),a.checkpoint());
  assert.equal(b.session.hold(),false);
  assert.deepEqual(b.wasm.freeEvents(),[]);
  assert.deepEqual(a.wasm.exportState(),original);
  assert.deepEqual(b.wasm.exportState(),original);
  assert.deepEqual(Array.from({length:20},a.session.game.draw),Array.from({length:20},b.session.game.draw));
  assert.deepEqual(a.session.game.draw.snapshot(),b.session.game.draw.snapshot());
  assert.deepEqual(a.session.game.seeds,b.session.game.seeds);
}
console.log('PASS: all four randomizers resume identical draws, Hold flags, gravity state and a separate Wasm board.');

// Twenty real random-gravity placements. Two L pieces clear a complete ring
// before gravity runs, so this game can continue indefinitely.
{
  const a=open(new Map(),{pool:[3],gravity:'random',timing:'clear',freeRingFace:true});
  const ring=0b111101111;
  const first=pieces[2].placements.find(m=>pieces[2].placements.includes(ring^m));
  assert(first);
  a.session.start();
  moveTo(a.session,first);
  a.session.place();
  const b=open(new Map(a.map));
  const faces=[[],[]];
  for(const [index,run] of [a,b].entries()) {
    const place=run.wasm.placeFreePiece;
    run.wasm.placeFreePiece=(...args)=>{faces[index].push(args[4]);return place(...args);};
  }
  for(let n=0;n<20;n++) {
    for(const run of [a,b]) {
      moveTo(run.session,n%2?first:ring^first);
      assert(run.session.place());
    }
    assert.deepEqual(b.checkpoint(),a.checkpoint());
  }
  assert.equal(a.session.game.clears,10);
  assert.equal(faces[0].length,20);
  assert(new Set(faces[0]).size>3);
  assert.deepEqual(faces[1],faces[0]);
  assert.equal(a.wasm.exportFreeState()[4],b.wasm.exportFreeState()[4]);
  const c=open(new Map(b.map));
  assert.deepEqual(c.checkpoint(),b.checkpoint());
  assert.equal(c.session.game.placed,21);
  assert.equal(c.session.game.ids.find(Boolean),21);
}
console.log('PASS: twenty matching gravity faces across a reload, ten ring clears, last plane and placement IDs.');

// An overlapping drag is a valid pose. A rejected lock must not consume any RNG.
const a=open();
a.session.start();
const firstId=a.session.game.piece;
assert(a.session.hold());
const heldPiece=a.session.game.held;
assert.equal(firstId,heldPiece);
assert(a.session.place());
const overlap=pieces[a.session.game.piece-1].placements.find(m=>m&a.session.game.occupied);
moveTo(a.session,overlap);
const prior=a.checkpoint();
assert.equal(a.session.place(),null);
assert.deepEqual(a.checkpoint(),prior);
const b=open(a.map);
assert.equal(b.session.status,'restored');
assert.deepEqual(b.checkpoint(),prior);
const occupied=b.session.game.stackShapes.filter(Boolean);
assert.equal(occupied.length,4);
assert(occupied.every(c=>c.source===occupied[0].source));
b.settings.set('pool',[9]);
b.settings.set('randomizer','history');
b.session.rulesChanged(true);
b.settings.set('freeSliceGravity',false);
b.session.rulesChanged(false);
const c=open(b.map);
assert.deepEqual(c.checkpoint(),b.checkpoint());
assert.equal(c.session.game.held,firstId);
assert.equal(c.session.game.piece,prior.piece);
assert.deepEqual(c.session.game.queue,[9,9,9,9,9]);
assert.equal(c.settings.values.freeSliceGravity,false);
console.log('PASS: overlapping pose, shared segment origins, changed pool, live rule edits and rejected locks.');

// Forge a structurally invalid record with a valid storage checksum. Native
// rejection and all JS validation failures must leave a live game untouched.
const valid=c.checkpoint(),other=engine(),untouched=other.exportFreeState();
for(const edit of [
  d=>d.words.pop(), d=>d.words[1]++, d=>d.words[2]++, d=>d.words[3]++, d=>d.words[4]=10,
  d=>d.words[5]=-1,d=>d.words[32]=2**32,d=>d.words[7]=1.5,
  d=>d.seeds.gravity=0, d=>d.queue[2]=0, d=>d.held=15, d=>d.mask=0,
  d=>d.patternPose.rotation.fill(1), d=>d.patternPose.center[0]+=1,
  d=>d.segments.find(Boolean).origin=29,d=>d.segments.find(Boolean).mask=0,
  d=>d.rules.pool=[],d=>d.rules.gravity='sideways',
  d=>d.randomizer.order=[],d=>d.randomizer.pool[0]=1,d=>d.randomizer.first=true,
  d=>d.randomizer.history.pop(), d=>d.over=true, d=>d.autoHeld=true,
]) {
  const bad=structuredClone(valid);
  edit(bad);
  assert.throws(()=>restoreFreeGame(other,bad),String(edit));
  assert.deepEqual(other.exportFreeState(),untouched);
}
assert.equal(other.importFreeState(Array(513).fill(0)),false);
assert.equal(other.importFreeState(null),false);
assert.equal(other.importFreeState(valid.words),true);
assert.deepEqual(other.exportFreeState(),valid.words);
assert.equal(other.importFreeState(untouched.slice(1)),false);
assert.deepEqual(other.exportFreeState(),valid.words);
console.log('PASS: malformed board, pose, queue, history, segment and rule records rejected before changing live state.');

{
  const {map,store,session,checkpoint}=open();
  session.start();
  const initial=checkpoint();
  assert(store.write({...initial,mask:1}));
  const recovered=open(map);
  assert.equal(recovered.session.status,'recovered');
  assert.deepEqual(recovered.checkpoint(),initial);
  recovered.session.hold();
  assert.deepEqual(open(map).checkpoint(),recovered.checkpoint());
  const safe=new Map(map);
  session.hold();
  assert.equal(session.status,'changed');
  assert.deepEqual(map,safe);
  const latest=[...map].sort((a,b)=>JSON.parse(b[1]).revision-JSON.parse(a[1]).revision)[0][0];
  map.set(latest,'{"truncated":');
  assert.deepEqual(open(map).checkpoint(),initial);
  map.set(latest,JSON.stringify({version:2,mode:'free'}));
  const future=new Map(map),older=open(map);
  assert.equal(older.session.status,'newer');
  older.session.hold();
  older.session.start(true);
  assert.deepEqual(map,future);
  for(const key of map.keys())map.set(key,'?');
  const broken=open(map);
  assert.equal(broken.session.status,'damaged');
  broken.session.start();
  broken.session.hold();
  assert.deepEqual([...map.values()],['?','?']);
  broken.session.start(true);
  assert.deepEqual(open(map).checkpoint(),broken.checkpoint());
  assert([...map.values()].includes('?'));
  const quota=open(new Map()),write=quota.storage.setItem;
  quota.session.start();
  const before=quota.checkpoint();
  quota.storage.setItem=()=>{throw Error('quota');};
  quota.session.hold();
  assert.equal(quota.session.status,'unsaved');
  assert.deepEqual(open(quota.map).checkpoint(),before);
  quota.storage.setItem=write;
  quota.session.flush();
  assert.deepEqual(open(quota.map).checkpoint(),quota.checkpoint());
  const blocked=createSessionStore('free',{storage(){throw Error('denied');}});
  const practice=createFreeSession(engine(),createFreeRules(null),{store:blocked});
  practice.start();
  assert(practice.hold() && practice.place());
  assert.equal(practice.status,'unavailable');
}
console.log('PASS: fallback, stale writers, protected future and damaged saves, denied storage and quota retry.');

// Reopen after every spawn until both an automatic swap and a top out have
// occurred. Neither recovery may trigger another swap or consume another draw.
{
  const run=open();
  let swapped=false,topped=false;
  for(let n=0;n<30 && !(swapped && topped);n++) {
    run.session.start(true);
    for(let step=0;step<12 && !run.session.game.over;step++) {
      assert(run.session.place());
      const {autoHeld,over}=run.session.game;
      swapped ||= autoHeld && !over;
      topped ||= over;
      const resumed=open(new Map(run.map));
      assert.deepEqual(resumed.checkpoint(),run.checkpoint());
      if(autoHeld)assert.equal(resumed.session.hold(),false);
      if(over)assert.equal(resumed.session.place(),null);
    }
  }
  assert(swapped && topped);
}
console.log('PASS: automatic Hold rescue and final top out resume without a second draw.');

// Load the built controller with the real Wasm engine and mock WebGL. Start a
// plane clear, reopen a copy before even one animation frame, then interrupt it.
{
  const run=open(new Map(),{pool:[2],gravity:'toward',timing:'always'});
  run.session.start();
  run.session.hold();
  const middle=0b010010010010010010010010010;
  for(let y=0;y<3;y++) {
    const row=(1<<1 | 1<<10 | 1<<19) << (3*y);
    const mask=pieces[1].placements.find(m=>(m&middle)===row && !(m&run.session.game.occupied));
    moveTo(run.session,mask);
    if(y<2)assert(run.session.place());
  }
  const profile=new Map(run.map);
  run.session.place();
  const expected=run.checkpoint();
  assert.equal(expected.words[3],1);
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  const reducedMotion={matches:true};
  const fixture=createBrowserFixture(html,{globals:{
    localStorage:storageFor(profile),matchMedia:()=>reducedMotion,confirm:()=>true
  }});
  const {$,flush}=fixture;
  fixture.install();
  try {
    $('explorer').explorerReady=Promise.resolve();
    const {context}=await import('../dist/app.js');
    for(let i=0;i<100 && $('engineStatus').textContent!=='Ready';i++) {
      flush({time:performance.now()+1000});
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.equal($('engineStatus').textContent,'Ready');
    assert.equal(context.renderers.length,0);
    await $('freeTab').onclick();
    assert.equal(Number($('freeCount').textContent),2);
    assert.equal($('freeGravity').value,'toward');
    assert.equal($('freeHeldShape').title,pieces[1].name);
    assert.match($('freeStatus').textContent,/restored/);
    reducedMotion.matches=false;
    const {viewport}=await import('../dist/ui/viewport-preferences.js');
    viewport.set('animations',true);
    assert(context.animations.checked);
    const animation=$('freePlace').onclick();
    assert.match($('freeStatus').textContent,/Clearing plane/);
    assert.equal($('freePlace').disabled,true);
    assert.deepEqual(open(new Map(profile)).checkpoint(),expected);
    const revision=[...profile].filter(([key])=>key.startsWith('stack-it-up.session.free.'));
    await $('freePlace').onclick();
    await $('explorerTab').onclick();
    await animation;
    await $('freeTab').onclick();
    assert.equal(Number($('freeCount').textContent),3);
    assert.equal($('freeScore').textContent,'1 cleared');
    assert.deepEqual([...profile].filter(([key])=>key.startsWith('stack-it-up.session.free.')),revision);
    assert.deepEqual(context.engine.exportFreeState(),expected.words);
    $('freeHoldPiece').onclick();
    assert(open(new Map(profile)).session.game.holdUsed);
    $('freeTurns').children[0].onclick();
    assert.equal(open(new Map(profile)).session.status,'restored');
    $('freeNew').onclick();
    const reset=open(new Map(profile)).session.game;
    assert.equal(reset.placed,0);
    assert.equal(reset.held,null);
    assert.equal(reset.occupied,0);
  } finally { fixture.restore(); }
}
console.log('PASS: built UI restores a held T and saved pose, commits before animation and interrupts a plane clear exactly once.');
