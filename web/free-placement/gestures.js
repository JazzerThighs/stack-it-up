import {captureBoardPointer,releaseBoardPointer} from '../input/board-pointer.js';
import {pickCubeFace} from '../input/drag.js';
import {pointerRay} from '../render/camera.js';
import {orbitSettings} from '../input/orbit-settings.js';
import {stopOrbitMotion} from '../input/settling-orbit.js';
import {identity,quaternion,multiply,dragRotation,slerp,viewAxisFrame} from '../input/orbit-math.js';
import {pieceCells,centroid,boundedShift,modelPose,releasePose} from './gesture-pose.js';

const inverse=([x,y,z,w])=>[-x,-y,-z,w];
export function bindPieceGestures(renderer,{getMask,getOccupied,canDrag,invalidate,commit,toggle,animations}) {
  const canvas=renderer.canvas;
  let translating=false, drag=null, frame=0;

  function clear() {
    const interrupted = Boolean(frame || drag);
    if (frame) cancelAnimationFrame(frame);
    frame=0;
    const id=drag?.id;
    drag=null;
    if(id!=null)releaseBoardPointer(canvas,id);
    renderer.piecePose=null;
    renderer.setPlacementGhost(0,0);
    invalidate();
    return interrupted;
  }
  toggle.onclick=()=>{
    clear();
    translating=!translating;
    toggle.textContent=translating?'Translation':'Rotation';
    toggle.setAttribute('aria-pressed',String(translating));
    toggle.title=translating?'Drag along the clicked face. Switch to rotation.':'Drag to rotate the piece. Switch to translation.';
  };

  function update(e) {
    const d=drag;
    if(translating) {
      const {origin,dir}=pointerRay(renderer,e),a=d.hit.axis;
      if(Math.abs(dir[a])<1e-7) return;
      const t=(d.hit.p[a]-origin[a])/dir[a];
      if(t<0) return;
      const delta=boundedShift(d.cells,origin.map((v,i)=>i===a?0:v+t*dir[i]-d.hit.p[i]));
      d.destination=d.center.map((v,i)=>v+delta[i]);
    } else {
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!dx && !dy) return;
      if(!d.rotating && Math.hypot(dx,dy)<orbitSettings.orbitDeadZone) return;
      d.rotating=true;
      d.viewQ=multiply(dragRotation(dx,dy,'XY',orbitSettings),d.viewQ);
      d.q=multiply(inverse(d.camera),d.viewQ);
    }
    d.x=e.clientX;d.y=e.clientY;
    d.target=releasePose(d.cells,d.destination,d.q);
    renderer.piecePose=modelPose(d.q,d.center,d.destination);
    renderer.setPlacementGhost(d.target.mask,getOccupied());
    invalidate();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0 || !e.isPrimary || !canDrag() || (e.buttons & 2)) return;
    const hit=pickCubeFace(renderer,e);
    if(!hit || drag || !captureBoardPointer(canvas,e,clear)) return;
    e.stopImmediatePropagation();e.preventDefault();
    clear();stopOrbitMotion();
    const mask=getMask(),cells=pieceCells(mask),center=centroid(cells),camera=quaternion(renderer.orientation);
    drag={id:e.pointerId,hit,cells,center,camera,viewQ:camera,rotating:false,q:identity,destination:center,
      target:{mask,center,q:identity},x:e.clientX,y:e.clientY};
    renderer.setPlacementGhost(mask,getOccupied());
    invalidate();
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId) return;
    e.stopImmediatePropagation();update(e);
  },true);
  canvas.addEventListener('pointerup',e=>{
    if(!drag || drag.id!==e.pointerId) return;
    e.stopImmediatePropagation();
    if(!releaseBoardPointer(canvas,e.pointerId)){clear();return;}
    update(e);
    const d=drag,goal=d.target;
    drag=null;
    clear();
    commit(goal.mask,viewAxisFrame(goal.q));
    if(!animations.checked || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The newly committed mesh is at the ghost. Animate its residual pose to rest.
    const residual=multiply(d.q,inverse(goal.q));
    const delta=d.destination.map((v,a)=>v-goal.center[a]);
    if(Math.abs(residual[3])>0.999999 && Math.hypot(...delta)<0.001) return;
    const start=performance.now(),duration=Math.max(1,orbitSettings.orbitSettleTime);
    const settle=now=>{
      const t=Math.min(1,(now-start)/duration),ease=t*t*(3-2*t);
      if(t===1){clear();return;}
      renderer.piecePose=modelPose(slerp(residual,identity,ease),goal.center,goal.center.map((v,a)=>v+delta[a]*(1-ease)));
      renderer.setPlacementGhost(goal.mask,getOccupied());
      invalidate();frame=requestAnimationFrame(settle);
    };
    settle(start);
  },true);
  for(const type of ['pointercancel','lostpointercapture']) canvas.addEventListener(type,e=>{
    if(drag?.id===e.pointerId) clear();
  });
  return clear;
}
