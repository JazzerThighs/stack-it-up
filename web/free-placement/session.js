import {pieces} from '../engine/pieces.js';
import {IDENTITY,composeRotation} from '../render/transforms.js';
import {createSessionStore} from '../platform/session-store.js';
import {pieceCells,centroid} from './gesture-pose.js';
import {resolveSpawn} from './spawn.js';
import {advanceSeed} from './randomizer.js';
import {captureFreeGame,makeDraw,restoreFreeGame} from './checkpoint.js';

const newSeed=()=>1+Math.floor(Math.random()*0xffffffff);

// Own one logical position. Rendering, camera motion and animation frames never
// advance the queue. Only a completed action may publish a revision.
export function createFreeSession(engine,settings,{store=createSessionStore('free'),seed=newSeed}={}) {
  const restored=store.open(data=>({position:restoreFreeGame(engine,data),rules:data.rules}));
  let game=restored?.position;
  if(restored)settings.restore(restored.rules);
  function save(fresh=false) {
    if(game)store.write(captureFreeGame(engine,game,settings.values),{fresh});
  }
  function dealQueue() {
    game.draw=makeDraw(game.seeds,settings.values);
    game.queue=Array.from({length:5},game.draw);
  }
  function takeNext() {
    game.queue.push(game.draw());
    return game.queue.shift();
  }
  function spawn(next) {
    const result=resolveSpawn(next,game.occupied,game.held,takeNext);
    const center=result.mask?centroid(pieceCells(result.mask)):null;
    game.piece=result.id;
    game.mask=result.mask;
    game.patternPose=center?{center,origin:center,rotation:IDENTITY}:null;
    game.held=result.held;
    game.autoHeld=result.swapped;
    if(game.autoHeld)game.holdUsed=true;
    game.over=!game.mask;
  }
  function start(fresh=false) {
    engine.resetFreeGame();
    game={
      board:new Uint32Array(27),ids:new Uint32Array(27),occupied:0,placed:0,clears:0,
      stackShapes:Array(27).fill(null),held:null,holdUsed:false,
      seeds:{queue:seed(),gravity:seed()}
    };
    dealQueue();
    spawn(takeNext());
    save(fresh);
  }
  function rulesChanged(redeal) {
    if(!game)return;
    if(redeal)dealQueue();
    save();
  }
  function hold() {
    if(game.over || game.holdUsed)return false;
    const next=game.held || takeNext();
    game.held=game.piece;
    game.holdUsed=true;
    spawn(next);
    save();
    return true;
  }
  function move(mask,rotation) {
    if(game.over || !pieces[game.piece-1].placements.includes(mask))return false;
    const prior=game.patternPose;
    game.patternPose={origin:prior.origin,center:centroid(pieceCells(mask)),rotation:composeRotation(rotation,prior.rotation)};
    game.mask=mask;
    save();
    return true;
  }
  function place() {
    const {piece,mask,patternPose,occupied}=game;
    if(game.over || (mask & occupied))return null;
    const gravity=advanceSeed(game.seeds.gravity);
    const result=engine.placeFreePiece(piece,mask,settings.rules(),settings.values.freeSliceGravity,
      Math.floor(gravity*6/0x100000000));
    if(!result)return null;
    const before=game.stackShapes.slice(),source={mask};
    for(let i=0;i<27;i++)if(mask & (1<<i))before[i]={source,origin:i,rotation:IDENTITY,patternPose};
    const events=engine.freeEvents();
    game.seeds.gravity=gravity;
    game.board=result.slice(0,27);
    game.ids=result.slice(28,55);
    game.occupied=game.board.reduce((bits,id,i)=>id ? bits|(1<<i) : bits,0);
    game.stackShapes=Array.from(game.board,(id,i)=>id?before[result[55+i]]:null);
    game.clears=result[27];
    game.placed++;
    game.holdUsed=false;
    spawn(takeNext());
    save();
    return {before,events,piece,mask,placement:game.placed};
  }
  return {
    get game(){return game;},get status(){return store.status;},
    start,hold,move,place,rulesChanged,
    flush(){if(store.status==='unsaved')save();}
  };
}
