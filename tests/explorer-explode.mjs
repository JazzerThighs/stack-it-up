import assert from 'node:assert/strict';
import {packingCells} from '../web/explorer/model.js';
import {pieceMasks,shape} from '../web/explorer/explode/model.js';
import {centerRotation,completions,demoNeighbor,faceCenter,outerOwners,repack,routeTo,setFaces} from '../web/explorer/explode/constraints.js';
import {slots,notation} from '../web/explorer/explode/model.js';
import {turn} from '../web/explorer/model.js';
const sample='000000f 00000f0 0040e00 0780000 3018000 4024100';
const start=packingCells({masks:sample.split(' ').map(m=>parseInt(m,16))},Array(27).fill('w'));
const initial=pieceMasks(start), owners=outerOwners(initial);
assert.equal(new Set(owners).size,6);
owners.forEach((owner,s)=>{const faces=setFaces(initial[owner]).map(notation);if(faces.length)assert(faces.includes(slots[s]));});
let state=start,locks=Array(6).fill(false);
for(const i of [1,2,3,4]){
  const masks=pieceMasks(state),analysis=completions(masks,locks);
  assert(analysis.fits[i].has('O'));
  const word=routeTo(masks,analysis.options[i].get('O'));
  state=word.reduce(turn,state);locks[i]='O';
  locks.forEach((l,k)=>{if(l)assert.equal(shape(pieceMasks(state)[k]),l);});
}
const finished=completions(pieceMasks(state),locks).witness;
assert.deepEqual(pieceMasks(routeTo(pieceMasks(state),finished).reduce(turn,state)),finished);
assert.equal(finished.filter(m=>shape(m)==='O').length,4);
const repositioned=repack(pieceMasks(state),locks,2);
assert.notEqual(repositioned[2],pieceMasks(state)[2]);
const after=pieceMasks(routeTo(pieceMasks(state),repositioned).reduce(turn,state));
locks.forEach((l,i)=>{if(l)assert.equal(shape(after[i]),l);});
const pivot=centerRotation(initial,initial.map((m,i)=>i===5?shape(m):false),1);
assert.equal(pivot.quarters,1);
assert.equal(shape(pieceMasks(pivot.route.reduce(turn,start))[5]),shape(initial[5]));
const owner=start[faceCenter(1)].piece,ids=Array.from({length:27},(_,i)=>i);
const finalIds=pivot.route.reduce(turn,ids);
for(const i of ids.filter(i=>start[i]?.piece===owner)){
  const x=Math.floor(i/9),y=Math.floor(i/3)%3,z=i%3;
  assert.equal(finalIds[z*9+y*3+2-x],i);
}
const fourLocks=['J','Z','L','S',false,false];
const partial=completions(initial,fourLocks);
assert(!partial.fits[4].has('L'));
const legalPartial=partial.options[4].get('L');
const partialState=pieceMasks(routeTo(initial,legalPartial).reduce(turn,start));
assert.equal(shape(partialState[4]),'L');
fourLocks[4]='L';
assert.equal(completions(partialState,fourLocks).witness,null);
console.log('PASS: center-aligned satellites, four simultaneous O shapes, manual repacking and rigid center pivot endpoints.');
import {centers,menuAnchor,atCube,normals,pickScene,sceneOrientation} from '../web/explorer/explode/scene.js';
import {pointerRay,projectPoint} from '../web/render/camera.js';
for(const perspective of [true,false]){
  const rect={left:0,top:0,width:1200,height:850};
  const camera={orientation:sceneOrientation,perspective,unit:125,canvas:{getBoundingClientRect:()=>rect}};
  for(const [index,center] of centers.entries()){
    const [x,y]=projectPoint(camera,atCube(center,[0,0,0]));
    const ray=pointerRay(camera,{clientX:600+x*camera.unit,clientY:425-y*camera.unit});
    for(const size of [.6,1.15]){
      const resized=pickScene(ray,centers,size);
      assert.deepEqual(resized.center,center);
      assert.equal(resized.scale,index?size:1);
      assert(Math.abs(Math.abs(resized.p[resized.axis])-1.5)<1e-8);
    }
    const hit=pickScene(ray);
    assert.deepEqual(hit.center,center);
    assert(Math.abs(Math.abs(hit.p[hit.axis])-1.5)<1e-8);
    if(!index)continue;
    const normal=normals[index-1],axis=normal.findIndex(Boolean);
    const corner=normal.map((v,i)=>v?1.52*v:i===1?1:-1);
    assert.deepEqual(menuAnchor(index-1,true),atCube(center,corner));
    assert(normal[axis]*(menuAnchor(index-1,false)[axis]-menuAnchor(index-1,true)[axis])>0);
  }
}
console.log('PASS: all seven scene cubes pick in local sticker coordinates and menus anchor to outward faces.');

// Follow successive demo edges on real cells and verify every intermediate checkpoint.
let walking=start;
for(let hop=0;hop<4;hop++){
  const from=pieceMasks(walking),{target,order}=demoNeighbor(from);
  assert(target.some(mask=>!from.includes(mask)));
  assert(target.some((mask,i)=>shape(mask)===shape(from[i])));
  const built=Array(6).fill(0);
  for(const i of order){
    built[i]=target[i];
    walking=routeTo(pieceMasks(walking),built).reduce(turn,walking);
    assert(built.every((mask,j)=>!mask || mask===pieceMasks(walking)[j]));
  }
  assert.deepEqual(pieceMasks(walking),target);
}
console.log('PASS: shared-shape demo neighbors and piece-by-piece legal turn playback.');
