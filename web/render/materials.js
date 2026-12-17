import {quality} from '../platform/quality.js';
import {S} from '../engine/snapshot.js';
import {IDENTITY,transformPoint,turnTransform} from './transforms.js';
import {CubeStack} from '../engine/coordinates.js';
import {rgb,xyz} from './geometry.js';
import {shaderDefaults,presetStages,shaderCodes,usesPattern} from './shader-settings.js';

export const materialUniforms=['material','illustration','illustrationMix','inkDensity','drawingInk','paperColor','colorStrength','hueAngle','accentColor','screenStyle','colorMode','filterTint','filterMix','patternParams','patternSpace','surfaceMix','tone','scanPhase','pieceBasis[0]','pieceOrigin[0]','undoTurn','turnSlice'];
const spaces=['screen','cube','piece','cubie'];
const legacyProfiles=new Map();
export function legacyShader(effect){
  if(!legacyProfiles.has(effect))legacyProfiles.set(effect,{...shaderDefaults,...presetStages(effect),effect});
  return legacyProfiles.get(effect);
}

// Each source cell carries a rigid frame. Inverting it before lookup keeps a
// shared pattern continuous across the cut surfaces of a retained piece.
export function patternFrames(view,layer){
  const state=layer==='stack' && view.stackPackets?view.stackWireState:view.state;
  const cells=view.geometry?.readyCells||view.cells;
  const basis=new Float32Array(27*9),origin=new Float32Array(27*3);
  for(let i=0;i<27;i++){
    const cell=cells?.[i];
    const source=layer==='stack'?state?.stackShapes?.[i]:
      (state?.[S.FLOATING]&(1<<i))?state.floatingShapes?.[i]:null;
    const pose=layer==='stack'?source?.patternPose:state?.patternPose;
    const r=pose?.rotation||cell?.solidRotation||source?.rotation||(layer!=='stack' && state?.solidRotations?.[i])||IDENTITY;
    const index=cell?.assemblyOrigin??source?.origin;
    const inverse=[r[0],r[3],r[6],r[1],r[4],r[7],r[2],r[5],r[8]];
    const local=pose?transformPoint(xyz(index??i).map((v,a)=>v-pose.center[a]),{rotation:inverse,offset:pose.origin}):
      index!=null?xyz(index):transformPoint(xyz(i),{rotation:inverse});
    basis.set(r,i*9);
    origin.set(local,i*3);
  }
  return {basis,origin};
}

export function materialBinder(view,animated){
  const {gl,uniforms:u}=view,frames=new Map();
  let previous,previousLayer;
  const seconds=animated?performance.now()*.001:0;
  return (s,p)=>{
    const layer=p.id==='stack'?'stack':p.id==='packing'?'packing':'active';
    if(s===previous && layer===previousLayer)return;
    previous=s;previousLayer=layer;
    gl.uniform1i(u.material,shaderCodes.surfaceShader[s.surfaceShader]);
    gl.uniform1i(u.illustration,shaderCodes.illustrationShader[s.illustrationShader]);
    gl.uniform1i(u.screenStyle,shaderCodes.screenShader[s.screenShader]);
    gl.uniform1i(u.colorMode,shaderCodes.colorProcessing[s.colorProcessing]);
    gl.uniform1f(u.colorStrength,s.shaderColorStrength/100);
    gl.uniform1f(u.surfaceMix,s.shaderSurfaceStrength/100);
    gl.uniform1f(u.illustrationMix,s.illustrationShader==='none'?0:s.shaderIllustrationStrength/100);
    gl.uniform3fv(u.tone,[s.shaderBrightness/100,s.shaderContrast/100,s.shaderSeed]);
    if(s.colorProcessing==='hue')gl.uniform1f(u.hueAngle,s.shaderHue*Math.PI/180);
    if(s.colorProcessing==='splash')gl.uniform3fv(u.accentColor,rgb(s.shaderAccent));
    if(s.illustrationShader!=='none'||s.colorProcessing==='duotone'){
      gl.uniform1f(u.inkDensity,s.shaderInkDensity/100);
      gl.uniform3fv(u.drawingInk,rgb(s.shaderInk));
      gl.uniform3fv(u.paperColor,rgb(s.shaderPaper));
    }
    if(!usesPattern(s))return;
    gl.uniform3fv(u.filterTint,rgb(s.shaderTint));
    gl.uniform1f(u.filterMix,s.shaderPreserveColors?0:s.shaderColorInfluence/100);
    const angle=s.shaderRotation*Math.PI/180;
    gl.uniform3fv(u.patternParams,[Math.cos(angle),Math.sin(angle),100/s.shaderScale]);
    gl.uniform1f(u.scanPhase,(seconds*s.shaderSpeed)%20);
    const space=spaces.indexOf(s.shaderSpace);
    gl.uniform1i(u.patternSpace,space);
    if(space<2)return;
    if(!frames.has(layer))frames.set(layer,patternFrames(view,layer));
    const {basis,origin}=frames.get(layer);
    gl.uniformMatrix3fv(u['pieceBasis[0]'],false,basis);
    gl.uniform3fv(u['pieceOrigin[0]'],origin);
    // Game turns are baked into the active mesh. Explorer applies its turn
    // after the source positions have already been captured by the vertex shader.
    const turn=layer==='active' && view.animation?.kind==='turn'?view.animation:null;
    if(turn){
      const [,axis,slice,side]=CubeStack.moves[turn.move%15];
      gl.uniformMatrix3fv(u.undoTurn,false,turnTransform(turn.move,-turn.t));
      gl.uniform3fv(u.turnSlice,[axis,slice==='wide'?side-1:slice-1,slice==='wide'?1.5:.5]);
    }else gl.uniform3fv(u.turnSlice,[0,0,0]);
  };
}

export function animateMaterials(view,profiles){
  const active=quality.motion && profiles.some(s=>s.shaderSpeed>0 && (
    (s.illustrationShader==='hologram' && s.shaderIllustrationStrength>0) ||
    (['plasma','lava','aurora','caustics','galaxy'].includes(s.surfaceShader) && s.shaderSurfaceStrength>0) ||
    (['vhs','ripple'].includes(s.screenShader) && s.shaderScreenStrength>0)
  )) && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(!active && view.shaderFrame){cancelAnimationFrame(view.shaderFrame);view.shaderFrame=0;}
  if(active && !view.shaderFrame && globalThis.requestAnimationFrame && view.requestDraw){
    view.shaderFrame=requestAnimationFrame(()=>{
      view.shaderFrame=0;
      if(quality.motion && !view.destroyed && !view.paused && !view.contextLost && !document.hidden && view.canvas.isConnected!==false && view.canvas.getBoundingClientRect().width)
        view.requestDraw();
    });
  }
  return active;
}
