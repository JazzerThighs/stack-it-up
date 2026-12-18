import '../fixtures/behavior-defaults.mjs';
import assert from 'node:assert/strict';
import {bindLayout,stageLayout,visibleFrame} from '../../web/shell/layout.js';
import {cancelBoardPointer,checkBoardPointer} from '../../web/input/board-pointer.js';
import {installCubeDrag} from '../../web/input/drag.js';
import {bindPieceGestures} from '../../web/free-placement/gestures.js';

for(const [width,height] of [[320,550],[360,634],[390,730],[430,790]])
  assert.deepEqual(stageLayout(width,height),{docked:false,vertical:true});
for(const [width,height] of [[628,230],[844,305],[1140,470]])
  assert.deepEqual(stageLayout(width,height),{docked:true,vertical:false});
assert.deepEqual(stageLayout(1080,850),{docked:false,vertical:false});
assert.deepEqual(stageLayout(548,420),{docked:true,vertical:true});
assert.deepEqual(stageLayout(1280,760),{docked:true,vertical:false});
assert.deepEqual(visibleFrame({innerHeight:640}),{top:0,height:640});
const viewport=Object.assign(new EventTarget(),{offsetTop:24.2,height:366.4,scale:1});
const win=Object.assign(new EventTarget(),{innerWidth:320,innerHeight:640,visualViewport:viewport});
assert.deepEqual(visibleFrame(win),{top:24,height:366});
viewport.scale=2;
assert.deepEqual(visibleFrame(win),{top:0,height:640});

globalThis.document={addEventListener(){}};
const noop=()=>{};
function board() {
  const events={},bounds={left:0,top:0,width:400,height:400};
  let captured=null;
  const canvas={
    style:{},getBoundingClientRect:()=>bounds,
    addEventListener:(type,handler)=>events[type]=handler,
    setPointerCapture:id=>{assert.equal(captured,null);captured=id;},
    hasPointerCapture:id=>captured===id,
    releasePointerCapture:id=>{assert.equal(captured,id);captured=null;},
  };
  return {
    canvas,bounds,get captured(){return captured;},orientation:[1,0,0,0,1,0,0,0,1],unit:100,
    pickHit:()=>({axis:2,p:[0,0,1.5]}),
    sliceCandidates:()=>[{base:0,baseSign:1,vx:1,vy:0}],
    setState(state,preview){this.preview=preview;},
    setPlacementGhost(mask){this.ghost=mask;},
    emit(type,id,dx=0,extra={}){
      events[type]({pointerId:id,pointerType:'touch',isPrimary:true,button:0,buttons:1,
        clientX:200+dx,clientY:200,preventDefault:noop,stopImmediatePropagation:noop,...extra});
    },
    start(id){this.emit('pointerdown',id);this.emit('pointermove',id,90);},
  };
}
function cube(){
  const renderer=board();
  renderer.moves=[];
  installCubeDrag(renderer,noop,{
    state:[],invalidate:noop,setBusy:v=>renderer.busy=v,play:move=>renderer.moves.push(move),
    animate:async(_,sample)=>sample(1),
  });
  return renderer;
}
const first=cube(),second=cube();
first.emit('pointerdown',1,0,{isPrimary:false});
assert.equal(first.captured,null);
first.start(2);
assert(first.busy && first.preview.t>0.28);
first.emit('pointerup',3);
second.start(3);
assert.equal(second.captured,null);
assert.equal(first.captured,2);
first.bounds.left+=3;
checkBoardPointer();
assert.equal(first.busy,false);
assert.equal(first.captured,null);
assert(!first.preview);
first.emit('pointerup',2);
assert.deepEqual(first.moves,[]);

for(const event of ['lostpointercapture','pointercancel']){
  second.start(5);
  second.emit(event,5);
  assert(!second.busy && !second.preview);
  second.emit('pointerup',5);
  assert.deepEqual(second.moves,[]);
}
second.start(6);
second.bounds.height-=10;
second.emit('pointerup',6);
await Promise.resolve();
assert.deepEqual(second.moves,[],'release before observer delivery');
second.start(7);
second.emit('pointerup',7);
assert.deepEqual(second.moves,[0]);

const free=board(),commits=[],toggle={setAttribute:noop};
bindPieceGestures(free,{getMask:()=>15,getOccupied:()=>0,canDrag:()=>true,invalidate:noop,
  commit:mask=>commits.push(mask),toggle,animations:{checked:false}});
for(const mode of ['Rotation','Translation']){
  if(mode==='Translation')toggle.onclick();
  free.start(8);
  assert(free.piecePose && free.ghost);
  assert(cancelBoardPointer());
  assert(!free.ghost && !free.piecePose && free.captured===null);
  free.emit('pointerup',8,90);
  free.start(9);
  free.bounds.width+=12;
  free.emit('pointerup',9,90);
  assert(!free.ghost && !free.piecePose);
  assert.deepEqual(commits,[]);
}
free.start(10);
free.emit('pointerup',10,90);
assert.equal(commits.length,1);
assert(!cancelBoardPointer());

const props={},classes={},bar={offsetHeight:54},stage={
  getBoundingClientRect:()=>({width:628,height:238}),
  classList:{toggle:(key,value)=>classes[key]=value},
};
const root={documentElement:{style:{setProperty:(key,value)=>props[key]=value}},
  querySelector:()=>bar,querySelectorAll:selector=>selector==='.views'?[stage]:[],getElementById:()=>({})};
let disconnected=false,resize;
globalThis.ResizeObserver=class{
  constructor(fn){resize=fn;}
  observe(){}
  disconnect(){disconnected=true;}
};
const dispose=bindLayout({root,win,invalidate:noop});
assert.deepEqual(classes,{docked:true,vertical:false,'narrow-hud':true});
first.start(11);
viewport.dispatchEvent(new Event('scroll'));
assert.equal(first.captured,11,'unchanged viewport must not interrupt play');
viewport.scale=1;
viewport.dispatchEvent(new Event('resize'));
assert(!first.busy && !first.preview);
assert.equal(props['--shell-height'],'366px');
assert.equal(props['--shell-top'],'24px');
bar.offsetHeight=62;
resize();
assert.equal(props['--bar-height'],'62px');
dispose();
viewport.height=540;
viewport.dispatchEvent(new Event('resize'));
assert(disconnected && props['--shell-height']==='366px');
first.orbitController.dispose();
second.orbitController.dispose();
console.log('PASS: measured viewport, keyboard, zoom, split and dock layouts, competing pointers, interrupted turns and Free Placement gestures.');
