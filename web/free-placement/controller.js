import {viewport} from '../ui/viewport-preferences.js';
import {pieces} from '../engine/pieces.js';
import {createRandomizer} from './randomizer.js';
import {bindFreeRules} from './settings.js';
import {createAnimations,copyState} from '../ui/animations.js';
import {applyStackShapeEvent} from '../engine/stack-shapes.js';
import {S,SNAPSHOT_WORDS} from '../engine/snapshot.js';
import {pieceCells,centroid} from './gesture-pose.js';
import {IDENTITY,composeRotation} from '../render/transforms.js';
import {Renderer} from '../render/renderer.js';
import {createPieceHud} from '../ui/piece-hud.js';
import {createGameFacemaps} from '../ui/face-map.js';
import {subscribeViewAppearance} from '../ui/view-appearance.js';
import {bindOrbitToggle} from '../input/orbit-settings.js';
import {bindPieceGestures} from './gestures.js';
import {resolveSpawn} from './spawn.js';
import {transform} from './pose.js';



export function bindFreeGame($, context, views, syncDisplay, onOrbit) {
  let board, piece, mask, occupied, queue, placed, clears, held, holdUsed, autoHeld, over;
  let state, hud, maps, drawPiece, resolving=false;
  const settings=bindFreeRules($,()=>{if(state)dealQueue();});
  const controls = [];
  let cancelGesture;
  const scene = Object.create(context, {
    state: {get:()=>state},
    busy: {value:true}, // Skip Rubik's turn hints and arrows.
    lockMode: {value:false},
    attachedNodes: {value:[]}
  });

  const {animate}=createAnimations(Object.create(scene,{renderers:{value:views}}));
  function dealQueue() {
    drawPiece=createRandomizer(settings.pool(),settings.values.randomizer);
    queue=Array.from({length:5},drawPiece);
    if (piece) refreshHud();
  }
  function takeNext() {
    queue.push(drawPiece());
    return queue.shift();
  }
  function spawn(next) {
    occupied = board.reduce((bits,id,i)=>id ? bits | (1<<i) : bits,0);
    const result=resolveSpawn(next,occupied,held,takeNext);
    piece=pieces[result.id-1];
    mask=result.mask;
    const center=mask?centroid(pieceCells(mask)):null;
    state.patternPose=center?{center,origin:center,rotation:IDENTITY}:null;
    held=result.held;
    autoHeld=result.swapped;
    if (autoHeld) holdUsed=true;
    over = !mask;
  }
  function movePiece(next,rotation){
    const prior=state.patternPose;
    state.patternPose={origin:prior.origin,center:centroid(pieceCells(next)),rotation:composeRotation(rotation,prior.rotation)};
    mask=next;
    render();
  }
  function refreshHud() {
    hud.refresh(piece.id, held || 0, queue);
    $('freeTarget').setAttribute('aria-label',piece.name+' tetromino');
    $('freeHoldStatus').textContent = holdUsed ? 'After placement' : held ? 'Swap' : 'Empty';
    $('freeHoldPiece').disabled = resolving || over || holdUsed;
    $('freeHoldPiece').setAttribute('aria-label','Hold / swap: '+(pieces[held-1]?.name || 'empty'));
  }
  function render(boardChanged=false) {
    cancelGesture?.();
    state[S.PIECE]=piece.id;
    state[S.ACTIVE]=mask;
    state[S.OVER]=Number(over);
    state[S.OCCUPIED_COUNT]=board.filter(Boolean).length;
    state[S.REVISION]++;
    refreshHud();
    $('freeCount').textContent=placed;
    $('freeScore').textContent=clears+' cleared';
    $('freePlace').disabled=resolving || over || Boolean(mask & occupied);
    const notice=autoHeld ? 'Held '+pieces[held-1].name+'. ' : '';
    $('freeStatus').textContent=over ? notice+'Top out. No placement fits the '+piece.name+' piece.'
      : mask & occupied ? 'Overlap. Move or rotate the piece.' : notice+'Ready to place.';
    for (const {button,axis,sign,rotate} of controls) button.disabled=over || !transform(mask,axis,sign,rotate);
    for (const r of views) {
      r.setState(state);
      if (boardChanged) r.setMesh(new Float32Array());
    }
    maps(state);
    context.invalidate();
  }
  function start() {
    context.engine.resetFreeGame();
    board=new Uint32Array(27);
    state=new Uint32Array(SNAPSHOT_WORDS);
    state.set(context.state.subarray(S.FACE_CELLS,S.FACE_CELLS+54),S.FACE_CELLS);
    state.freePlacement=true;
    state.stackShapes=Array(27).fill(null);
    held=null;
    holdUsed=false;
    placed=clears=0;
    dealQueue();
    spawn(takeNext());
    render(true);
  }
  function hold() {
    if (resolving || over || holdUsed) return;
    const next=held || takeNext();
    held=piece.id;
    holdUsed=true;
    spawn(next);
    render();
  }
  async function place() {
    if (resolving || over || mask & occupied) return;
    cancelGesture();
    const result=context.engine.placeFreePiece(piece.id,mask,settings.rules(),settings.values.freeSliceGravity);
    if (!result) return;
    // Preserve each cubie's original mesh segment through clears and gravity.
    const before=state.stackShapes.slice(),source={mask};
    for(let i=0;i<27;i++) if(mask & (1<<i)) before[i]={source,origin:i,rotation:IDENTITY,patternPose:state.patternPose};
    const events=context.engine.freeEvents();
    try {
      if (events.length && context.animations.checked) {
        resolving=true;
        for(const {button} of controls) button.disabled=true;
        for(const id of ['freePlace','freeHoldPiece','freeNew']) $(id).disabled=true;
        let from=copyState(state);
        from[S.ACTIVE]=0;
        for(let i=0;i<27;i++) if(mask & (1<<i)) {
          from[i]=piece.id;
          from[S.IDS+i]=placed+1;
        }
        let shapes={stack:before,floating:Array(27).fill(null)};
        from.stackShapes=shapes.stack;
        for(const event of events) {
          if ($('freePage').hidden || !context.animations.checked) break;
          shapes=applyStackShapeEvent(shapes,event);
          const to=copyState(from);
          to.set(event.board,S.BOARD);
          to.set(event.ids,S.IDS);
          to.stackShapes=shapes.stack;
          $('freeStatus').textContent=event.kind===2?'Clearing plane…':'Settling pieces…';
          views.forEach(r=>r.setState(from));
          maps(from);
          await animate(event.kind===2?400:180,t=>{
            for(const r of views) r.stackFrame(from,to,event,t);
          });
          from=to;
        }
      }
    } finally {
      resolving=false;
      $('freeNew').disabled=false;
      board=result.slice(0,27);
      state.set(board,S.BOARD);
      state.set(result.subarray(28,55),S.IDS);
      state.stackShapes=Array.from(board,(id,i)=>id ? before[result[55+i]] : null);
      clears=result[27];
      placed++;
      holdUsed=false;
      spawn(takeNext());
      render(true);
    }
  }
  function layout() {
    cancelGesture?.();
    const combined=viewport.values.combined, map=viewport.values.stageFaceMap;
    $('freeViews').classList.toggle('combined',combined && !map);
    $('freeViews').classList.toggle('show-face-map',map);
    $('freeSplit').textContent=map?'Hide face map':combined?'Split Stack':'Combine cubes';
    $('freeMapToggle').setAttribute('aria-pressed',String(map));
    views[0].combined=combined || map;
    if (state) views[0].setState(state);
    context.invalidate();
  }
  function show() {
    if (!context.engine || !context.state) return;
    if (state) {layout();return;}
    hud=createPieceHud(id=>$('free'+id[0].toUpperCase()+id.slice(1)));
    maps=createGameFacemaps([$('freeLayers')]);
    for (const [canvas,labels,stack] of [['freeBoard','freeLabels',false],['freeStack','freeStackLabels',true]]) {
      const r=new Renderer($(canvas),$(labels),{stack,onOrbit,inputContext:scene});
      r.sceneContext=scene;
      r.pickHit=()=>null; // Camera drags never initiate Rubik's turns in this mode.
      views.push(r);
    }
    views[0].xray=viewport.values.xray;
    syncDisplay();
    for (const rotate of [false,true]) {
      for (const sign of [-1,1]) for (const [axis,letter] of ['X','Y','Z'].entries()) {
        const button=document.createElement('button');
        button.type='button';
        button.textContent=letter+(sign<0?'−':'+');
        button.setAttribute('aria-label',(rotate?'Rotate ':'Move ')+letter+(sign<0?' negative':' positive'));
        button.onclick=()=>{
          const next=transform(mask,axis,sign,rotate);
          if (!resolving && !over && next) {
            const rotation=IDENTITY.slice();
            if(rotate){
              const a=(axis+1)%3,b=(axis+2)%3;
              rotation[a*3+a]=rotation[b*3+b]=0;
              rotation[a*3+b]=sign;rotation[b*3+a]=-sign;
            }
            movePiece(next,rotation);
          }
        };
        $(rotate?'freeTurns':'freeMoves').append(button);
        controls.push({button,axis,sign,rotate});
      }
    }
    cancelGesture=bindPieceGestures(views[0],{
      getMask:()=>mask,getOccupied:()=>occupied,canDrag:()=>!over && !resolving && Boolean(mask),
      invalidate:context.invalidate,animations:context.animations,toggle:$('freeDragMode'),
      commit:movePiece
    });
    new MutationObserver(()=>{if($('freePage').hidden) cancelGesture();}).observe($('freePage'),{attributes:true,attributeFilter:['hidden']});
    $('freeHoldPiece').onclick=hold;
    $('freePlace').onclick=place;
    $('freeNew').onclick=()=>{if(over || !placed || confirm('Start a new Free Placement Game?')) start();};
    bindOrbitToggle($('freeOrbitToggle'));
    $('freeResetView').onclick=()=>{views.forEach(r=>r.resetView());context.invalidate();};
    $('freeSplit').onclick=()=>{
      if(viewport.values.stageFaceMap)viewport.set('stageFaceMap',false);
      else viewport.set('combined',!viewport.values.combined);
    };
    $('freeMapToggle').onclick=()=> $('toggleFacemaps').click();
    document.addEventListener('keydown',e=>{
      if ($('freePage').hidden || document.querySelector('dialog[open]') || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select,[contenteditable]')) return;
      if (e.key.toLowerCase()==='c') {e.preventDefault();hold();}
    });
    const resize=new ResizeObserver(()=>{
      const stage=$('freeViews'),rect=stage.getBoundingClientRect();
      if(!rect.width) return;
      stage.classList.toggle('vertical',rect.height>rect.width);
      stage.style.setProperty('--tools-space',($('freeTools').offsetHeight+20)+'px');
      context.invalidate();
    });
    resize.observe($('freeViews'));
    resize.observe($('freeTools'));
    subscribeViewAppearance(()=>{refreshHud();maps(state);});
    layout();
    start();
  }
  return {show,layout,printState(){
    if(resolving || !state)throw Error('Finish the current Free Placement move before exporting.');
    return state;
  },draw(){views.forEach(v=>v.draw());},animating:()=>Boolean(mask && !over)};
}
