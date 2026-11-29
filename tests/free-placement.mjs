import {cubeRotations,quaternion} from '../web/input/orbit-math.js';
import {transformPoint} from '../web/render/transforms.js';
import {pieceCells,centroid,modelPose,releasePose} from '../web/free-placement/gesture-pose.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {adaptTransport} from '../web/engine/transport.js';
import {pieces} from '../web/engine/pieces.js';
import {resolveSpawn} from '../web/free-placement/spawn.js';
import {transform} from '../web/free-placement/pose.js';

import {createRandomizer} from '../web/free-placement/randomizer.js';

const {instance} = await WebAssembly.instantiate(await readFile(new URL('../dist/cube_stack.wasm', import.meta.url)));
const engine = adaptTransport(instance.exports);
const original = engine.exportState();
for (const piece of pieces) {
  const reachable = new Set([piece.placements[0]]);
  for (const mask of reachable) {
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      for (const rotate of [false, true]) {
        const next = transform(mask, axis, sign, rotate);
        if (next) reachable.add(next);
      }
    }
  }
  assert.deepEqual(reachable, new Set(piece.placements), piece.name);
}

const occupied = board => board.slice(0,27).reduce((bits,id,i)=>id ? bits | (1 << i) : bits,0);
const o = pieces[0];
const floating = o.placements.find(mask => !(mask & 0b000000111000000111000000111));
engine.resetFreeGame();
assert.equal(occupied(engine.placeFreePiece(o.id,floating,10)),floating);
assert.equal(engine.placeFreePiece(o.id,floating,10),null);
assert.equal(engine.placeFreePiece(o.id,1,10),null);
engine.resetFreeGame();
const fallen=engine.placeFreePiece(o.id,floating,10 | 32 | 128 | 256);
assert.notEqual(occupied(fallen),floating);
for (let i=0;i<27;i++) if(fallen[i]) {
  assert.equal(fallen[28+i],1);
  assert.ok(floating & (1<<fallen[55+i]),'Retained mesh origin belongs to the shape before gravity');
}

// Fill the middle Z plane with three bars, each extended into a neighboring plane.
const middle = 0b010010010010010010010010010;
let used = 0;
engine.resetFreeGame();
for (let y=0;y<3;y++) {
  const row = (1<<1 | 1<<10 | 1<<19) << (3*y);
  const piece = pieces[1];
  const mask = piece.placements.find(p => (p & middle)===row && !(p & used));
  assert(mask);
  used |= mask;
  const result = engine.placeFreePiece(piece.id,mask,10);
  assert.equal(result[27],y===2 ? 1 : 0);
  assert.equal(occupied(result),y===2 ? used & ~middle : used);
}
const trace=engine.freeEvents();
assert.deepEqual(trace.map(e=>e.kind),[2]);
assert.equal(trace[0].mask,middle);
assert.deepEqual(engine.exportState(),original);
console.log('PASS: every catalog pose reachable, manual collision rejection, gravity, middle-plane clears and separate game state.');

for(const axis of [0,1,2]) for(const level of [0,1,2]) {
  const stride=[9,3,1][axis];
  const plane=Array.from({length:27},(_,i)=>Math.floor(i/stride)%3===level ? 1<<i : 0).reduce((a,b)=>a|b);
  const ring=plane ^ (1<<(13+(level-1)*stride));
  const pair=pieces[2].placements.filter(p=>(p&ring)===p);
  const first=pair.find(p=>pair.includes(ring^p));
  assert(first);
  for(const rule of [2,4,8,16]) {
    engine.resetFreeGame();
    engine.placeFreePiece(3,first,rule);
    const board=engine.placeFreePiece(3,ring^first,rule);
    assert.equal(board[27],Number(rule===(level===1?16:4)));
  }
}

engine.resetFreeGame();
used=0;
for(let y=0;y<3;y++) {
  const row=(1<<1 | 1<<10 | 1<<19) << (3*y);
  const mask=pieces[1].placements.find(p=>(p&middle)===row && !(p&used));
  used |= mask;
  const board=engine.placeFreePiece(2,mask,10|32);
  if(y<2) assert.equal(occupied(board),used);
  else {
    assert.equal(occupied(board)&~middle,0);
    assert.deepEqual([...new Set(engine.freeEvents().map(e=>e.kind))],[2,3]);
  }
}

for(const mode of ['bag','double','history','random']) {
  const ids=[1,4,7,8,9],draw=createRandomizer(ids,mode);
  for(let sample=0;sample<100;sample++) {
    const batch=Array.from({length:ids.length*(mode==='double'?2:1)},draw);
    assert(batch.every(id=>ids.includes(id)));
    if(mode==='bag'||mode==='double') for(const id of ids)
      assert.equal(batch.filter(value=>value===id).length,mode==='bag'?1:2);
  }
  const single=createRandomizer([8],mode);
  assert(Array.from({length:30},single).every(id=>id===8));
}
console.log('PASS: face and interior rings on all axes, clear-before-gravity trace, and all four randomizers.');

const onlyO=pieces[0].placements[0];
const blocked=0x7ffffff ^ onlyO;
const noDraw=()=>assert.fail('Occupied hold or a fitting spawn must preserve the queue');
assert.deepEqual(resolveSpawn(1,blocked,2,noDraw),{id:1,mask:onlyO,held:2,swapped:false});
for(const replacement of [1,2]) {
  const expected={id:replacement,mask:replacement===1?onlyO:0,held:3,swapped:true};
  assert.deepEqual(resolveSpawn(3,blocked,replacement,noDraw),expected);
  let draws=0;
  assert.deepEqual(resolveSpawn(3,blocked,null,()=>{draws++;return replacement;}),expected);
  assert.equal(draws,1);
}
console.log('PASS: blocked spawn swaps once, draws only for empty hold, and checks the replacement for top out.');

// Every quarter-turn snaps about the four cubies' centroid to a real catalog pose.
for (const piece of pieces) {
  for (const mask of piece.placements) {
    const cells=pieceCells(mask),center=centroid(cells);
    for(const rotation of cubeRotations) {
      const q=quaternion(rotation),pose=modelPose(q,center,center);
      const pivot=transformPoint(center,pose);
      assert(pivot.every((v,a)=>Math.abs(v-center[a])<1e-6));
      assert(piece.placements.includes(releasePose(cells,center,q).mask));
    }
    assert.equal(releasePose(cells,center).mask,mask);
  }
}
console.log('PASS: centroid rotation, wall snapping and all 24 attitudes for every free placement.');
