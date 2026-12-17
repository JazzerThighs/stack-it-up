import {viewport} from '../ui/viewport-preferences.js';
import {pieces} from '../engine/pieces.js';
import {createFreeSession} from './session.js';
import {bindFreeRules} from './settings.js';
import {createAnimations,copyState} from '../ui/animations.js';
import {applyStackShapeEvent} from '../engine/stack-shapes.js';
import {S,SNAPSHOT_WORDS} from '../engine/snapshot.js';
import {IDENTITY} from '../render/transforms.js';
import {Renderer} from '../render/renderer.js';
import {createPieceHud} from '../ui/piece-hud.js';
import {createGameFacemaps} from '../ui/face-map.js';
import {subscribeViewAppearance} from '../ui/view-appearance.js';
import {bindOrbitToggle} from '../input/orbit-settings.js';
import {bindPieceGestures} from './gestures.js';
import {transform} from './pose.js';

const saveNotices={
  restored:'Saved game restored.',
  recovered:'Recovered the previous save.',
  unavailable:'Changes won’t be saved. Storage is unavailable.',
  unsaved:'Changes not saved. Check available storage.',
  damaged:'Save damaged. Select New game to resume saving.',
  newer:'Newer save protected. Changes won’t be saved.',
  oversize:'Save too large. Changes won’t be saved.',
  changed:'Save changed elsewhere. Reopen to load it.'
};

export function bindFreeGame($, context, views, syncDisplay, onOrbit) {
  let session, state, hud, maps, resolving=false;
  const settings=bindFreeRules($,redeal=>{
    session?.rulesChanged(redeal);
    if(state && !resolving)render();
  });
  // Restore the rules even if another screen opens first. A fresh profile
  // does not draw its first queue or allocate views until this game is shown.
  function prepare() {
    session??=createFreeSession(context.engine,settings);
  }
  const controls = [];
  let cancelGesture;
  const scene = Object.create(context, {
    state: {get:()=>state},
    visible: {get:()=>context.freeVisible},
    busy: {value:true}, // Skip Rubik's turn hints and arrows.
    lockMode: {value:false},
    attachedNodes: {value:[]}
  });

  const {animate,finish}=createAnimations(Object.create(scene,{renderers:{value:views}}));
  function movePiece(next,rotation) {
    if(!resolving && session.move(next,rotation))render();
  }
  function refreshHud() {
    const {piece:id,held,queue,holdUsed,over}=session.game;
    const piece=pieces[id-1];
    hud.refresh(piece.id,held || 0,queue);
    $('freeTarget').setAttribute('aria-label',piece.name+' tetromino');
    $('freeHoldStatus').textContent = holdUsed ? 'After placement' : held ? 'Swap' : 'Empty';
    $('freeHoldPiece').disabled = resolving || over || holdUsed;
    $('freeHoldPiece').setAttribute('aria-label','Hold / swap: '+(pieces[held-1]?.name || 'empty'));
  }
  function render(boardChanged=false) {
    cancelGesture?.();
    const {piece:id,mask,held,holdUsed,autoHeld,over,placed,clears,occupied,queue,
      board,ids,stackShapes,patternPose}=session.game;
    const piece=pieces[id-1];
    state.set(board,S.BOARD);
    state.set(ids,S.IDS);
    state.set(queue,S.QUEUE);
    state[S.HELD]=held || 0;
    state[S.HOLD_USED]=Number(holdUsed);
    state[S.PIECES]=placed;
    state[S.CLEARS]=clears;
    state.stackShapes=stackShapes;
    state.patternPose=patternPose;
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
    const noticeText=saveNotices[session.status];
    if(noticeText)$('freeStatus').textContent+=' '+noticeText;
    for (const {button,axis,sign,rotate} of controls) button.disabled=resolving || over || !transform(mask,axis,sign,rotate);
    for (const r of views) {
      r.setState(state);
      if (boardChanged) r.setMesh(new Float32Array());
    }
    maps(state);
    context.invalidate();
  }
  function newGame() {
    if(resolving)return;
    if(session.status==='damaged') {
      if(!confirm('Start a new Free Placement game and resume saving? The damaged save cannot be loaded.'))return;
    } else if(!session.game.over && session.game.placed && !confirm('Start a new Free Placement Game?'))return;
    session.start(true);
    render(true);
  }
  function hold() {
    if(!resolving && session.hold())render();
  }
  async function place() {
    if(resolving)return;
    cancelGesture();
    // The completed position, next spawn and Hold are saved synchronously.
    // Only the copied pre-placement frame and event trace drive the animation.
    const transition=session.place();
    if(!transition)return;
    const {before,events,piece,mask,placement}=transition;
    try {
      if (events.length && context.animations.checked) {
        resolving=true;
        for(const {button} of controls) button.disabled=true;
        for(const id of ['freePlace','freeHoldPiece','freeNew']) $(id).disabled=true;
        let from=copyState(state);
        from[S.ACTIVE]=0;
        for(let i=0;i<27;i++) if(mask & (1<<i)) {
          from[i]=piece;
          from[S.IDS+i]=placement;
        }
        let shapes={stack:before,floating:Array(27).fill(null)};
        from.stackShapes=shapes.stack;
        for(const event of events) {
          if (scene.visible === false || $('freePage').hidden || !context.animations.checked) break;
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
    prepare();
    if(!session.game)session.start();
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
          const {mask,over}=session.game;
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
      getMask:()=>session.game.mask,getOccupied:()=>session.game.occupied,
      canDrag:()=>!session.game.over && !resolving && Boolean(session.game.mask),
      invalidate:context.invalidate,animations:context.animations,toggle:$('freeDragMode'),
      commit:movePiece
    });
    $('freeHoldPiece').onclick=hold;
    $('freePlace').onclick=place;
    $('freeNew').onclick=newGame;
    bindOrbitToggle($('freeOrbitToggle'));
    $('freeResetView').onclick=()=>{views.forEach(r=>r.resetView());context.invalidate();};
    $('freeSplit').onclick=()=>{
      if(viewport.values.stageFaceMap)viewport.set('stageFaceMap',false);
      else viewport.set('combined',!viewport.values.combined);
    };
    $('freeMapToggle').onclick=()=> $('toggleFacemaps').click();
    document.addEventListener('keydown',e=>{
      if (scene.visible === false || $('freePage').hidden || document.querySelector('dialog[open]') || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,textarea,select,[contenteditable]')) return;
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
    state=new Uint32Array(SNAPSHOT_WORDS);
    state.set(context.state.subarray(S.FACE_CELLS,S.FACE_CELLS+54),S.FACE_CELLS);
    state.freePlacement=true;
    render(true);
  }
  function pause() {
    if(session?.status==='unsaved') {
      session.flush();
      if(state && !resolving && session.status==='saved')render();
    }
    cancelGesture?.();
    views.forEach(view => view.cancelDrag?.());
    finish();
  }
  return {prepare,show,layout,pause,
    cancelGesture:()=>cancelGesture?.() || views.some(view=>view.cancelDrag?.()),
    printState(){
    if(resolving || !state)throw Error('Finish the current Free Placement move before exporting.');
    return state;
  },draw(){views.forEach(v=>v.draw());},animating:()=>Boolean(session?.game?.mask)};
}
