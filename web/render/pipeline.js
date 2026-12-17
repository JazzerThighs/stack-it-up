import {quality} from '../platform/quality.js';
import {runtime} from '../performance/runtime.js';
import {viewport} from '../ui/viewport-preferences.js';
import {OutlineMask} from './outline-mask.js';
import {wireframePackets} from './wireframes.js';
import {hoverIdentityPackets} from './hover-identities.js';
import {categorySeed} from './transparency.js';
import {IDENTITY,transformPoint} from './transforms.js';
import {appearanceIndex} from "./appearance.js";
import {DitherPass} from "./dither-pass.js";
import {AsciiPass} from "./ascii-pass.js";
import {visualSettings,lightDirection} from "./visual-settings.js";
import {usesPattern} from './shader-settings.js';
import {animateMaterials,materialBinder,legacyShader} from './materials.js';
import {scopedShaders,getViewAppearance,hasViewAppearance,withViewAppearance} from '../ui/view-appearance.js';
import {ViewEffectsPass} from './view-effects-pass.js';
export function lightingMode(packet,shape,settings=visualSettings) {
  const kind=packet.lightingClass || packet.target.lightingClass ||
    (['stack','packing'].includes(packet.id)?'Pieces':['active','centers','floating'].includes(packet.id)?'Cubies':'Other');
  const mode=settings['light'+kind]??1;
  return mode===2 || (mode===0 && shape==='gameboy');
}
export function renderPackets(packets, context) {
  const scopedGame=!this.session&&(hasViewAppearance('active')||hasViewAppearance('stack'));
  const own=this.isStack?'stack':'active';
  if(scopedGame&&!this.combined&&!this._packetAppearanceScope&&hasViewAppearance(own))return withViewAppearance(own,this,()=>{
    this._packetAppearanceScope=true;try{return renderPackets.call(this,packets,context);}finally{this._packetAppearanceScope=false;}
  });
  const { layerOrder } = context;
  const custom = context.customLayers ?? viewport.values.customLayers;
  const gl = this.gl;
  packets=wireframePackets(this,hoverIdentityPackets(this,packets));
  const rebuilding=packets.some(p=>p.appearanceId==='reconstructed');
  const exploded=packets.some(p=>p.appearanceId==='familyOuter');
  const mixed=exploded || (scopedGame&&this.combined)||rebuilding;
  const profiles=exploded?[getViewAppearance('family'),getViewAppearance('familyOuter')]:mixed?[getViewAppearance('stack',this),getViewAppearance('active',this)]:null;
  if(rebuilding)profiles.push(getViewAppearance('reconstructed',this));
  packets=packets.map(p=>{
    const owner=exploded?(p.appearanceId==='familyOuter'?2:1):p.appearanceId==='reconstructed'?3:p.id==='stack'?1:['active','centers','floating'].includes(p.id)?2:0;
    const profile=mixed&&owner?profiles[owner-1]:null;
    return {...p,owner,profile,positionalLighting:lightingMode(p,profile?.modelShape||this.modelShape,profile||visualSettings)};
  });
  const pixelRatio=quality.pixelRatio;
  const single=scopedShaders.get(this)??legacyShader(this.appearance);
  const screen=single.screenShader,ascii=screen==='ascii';
  const animated=animateMaterials(this,profiles||[single]);
  const bindMaterial=materialBinder(this,animated);
  if(this.canvas?.dataset && this.canvas.dataset.appearance !== this.appearance)
    this.canvas.dataset.appearance=this.appearance || 'jelly';
  // Use the same screen pass for both line styles so switching a line's
  // shader leaves the surrounding model pixels alone.
  const maskSingle=!mixed && screen!=='none' &&
    ((!ascii && screen!=='dither') || packets.some(p=>p.wire?.alpha>0));
  let screenPass=null;
  if(maskSingle || (mixed&&profiles.some(p=>p.screenShader!=='none'))){
    screenPass=this.viewEffectsPass??=new ViewEffectsPass(gl);
    screenPass.seconds=animated?performance.now()*.001:0;
    screenPass.profiles=profiles||[{...visualSettings,...single}];
  }
  else if(!mixed&&ascii) screenPass=this.asciiPass ??= new AsciiPass(gl);
  else if(!mixed&&screen==='dither') screenPass=this.ditherPass ??= new DitherPass(gl);
  if(screenPass) screenPass.begin(this.canvas.width,this.canvas.height);
  gl.useProgram(this.program);
  gl.uniform1i(this.uniforms.outlineDepth,3);
  gl.uniform1i(this.uniforms.solidDepth,4);
  gl.uniform1i(this.uniforms.mixedEffects,mixed||maskSingle?1:0);
  gl.uniform1i(this.uniforms.appearance,appearanceIndex(this.appearance));
  gl.uniform1f(this.uniforms.pixelRatio,pixelRatio);
  gl.uniform3fv(this.uniforms.lightDirection,lightDirection());
  for(const key of ['transparencyGrain','transparencyResponse','lightIntensity','lightAmbient','ditherLevels','ditherSize','ditherContrast','ditherMidpoint'])
    gl.uniform1f(this.uniforms[key],visualSettings[key]);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.STENCIL_TEST);
  const stippled=p=>(p.profile??single).screenShader==='dither' || !!(p.profile||visualSettings).ditherTransparency || p.id==='recent';
  const draw = (p) => {
    const settings=p.profile||visualSettings;
    bindMaterial(p.profile??single,p);
    gl.uniform1i(this.uniforms.viewOwner,maskSingle?1:mixed?p.owner:0);
    gl.uniform1i(this.uniforms.appearance,appearanceIndex(p.profile?.effect||this.appearance));
    gl.uniform3fv(this.uniforms.lightDirection,lightDirection(settings));
    for(const key of ['transparencyGrain','transparencyResponse','lightIntensity','lightAmbient','ditherLevels','ditherSize','ditherContrast','ditherMidpoint'])gl.uniform1f(this.uniforms[key],settings[key]);
    gl.uniform1i(this.uniforms.gameboyLighting,p.positionalLighting?1:0);
    gl.uniform1i(this.uniforms.fixedShape,p.fixedShape?1:0);
    gl.uniformMatrix3fv(this.uniforms.modelRotation,false,p.rotation || IDENTITY);
    gl.uniform1f(this.uniforms.modelScale,p.modelScale ?? 1);
    gl.uniform3fv(this.uniforms.modelOffset,p.offset || [0,0,0]);
    gl.uniform1i(this.uniforms.ditherSeed,categorySeed(p.id));
    gl.uniform1i(this.uniforms.screenDoor,stippled(p)?1:0);
    gl.uniform1f(this.uniforms.breath, p.breathe);
    gl.uniform1f(this.uniforms.surfacePulse, p.pulse || 0);
    gl.uniform1i(this.uniforms.unlit, p.unlit ? 1 : 0);
    gl.uniform1f(this.uniforms.opacity, p.opacity);
    gl.uniform1f(this.uniforms.wireModelAlpha,p.wire?.modelAlpha??1);
    gl.uniform1f(this.uniforms.wireAlpha,p.wire?.alpha||0);
    gl.uniform1i(this.uniforms.wireFollowShader,p.wire?.followShader?1:0);
    if(p.wire){gl.uniform3fv(this.uniforms.wireColor,p.wire.color);gl.uniform1f(this.uniforms.wireWidth,p.wire.width);}
    gl.bindVertexArray(p.target.vao);
    gl.drawArrays(p.type,p.first??0,p.count??p.target.count);
  };
  const visibleOutline=p=>p.wire?.outline && p.opacity>0 && p.wire.alpha>0;
  // Custom draw order clears depth between passes. Share only the mask
  // contributors, keeping color and scene depth in their original passes.
  const sceneOutlines=custom?packets.filter(visibleOutline):undefined;
  const group = (items) => {
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    const outlines=items.filter(visibleOutline);
    items=items.filter(p=>!p.wire?.outline);
    const translucent=p=>p.opacity<1 || (p.wire?.modelAlpha??1)<1;
    for (const p of items) if (p.opacity > 0 && (!translucent(p) || stippled(p))) draw(p);
    // Sort every translucent primitive globally within this depth group. This
    // prevents submission order from masquerading as physical occlusion.
    const primitives = [];
    for (const p of items)
      if (p.opacity > 0 && translucent(p) && !stippled(p)) {
        const size = p.type === gl.LINES ? 18 : 27,
          data = p.target.data;
        // Sort by projected depth but retain source coordinates for material patterns.
        const shader=p.profile??single;
        const keepLocal=usesPattern(shader);
        for (let i=(p.first??0)*9,end=i+(p.count??p.target.count)*9; i<end; i+=size) {
          const vertices = [];
          let depth = 0;
          for (let j = i; j < i + size; j += 9) {
            const localPoint = [0, 1, 2].map((a) => {
              const cell = Math.floor(data[j + a] + 0.5);
              return cell + (data[j + a] - cell) * p.breathe + data[j + 3 + a] * (p.pulse || 0);
            });
            const center=localPoint.map(v=>Math.floor(v+.5));
            const point=p.fixedShape?transformPoint(center,p).map((v,a)=>v+(localPoint[a]-center[a])*(p.modelScale??1)):transformPoint(localPoint,p);
            depth += this.project(point)[2];
            if(keepLocal)vertices.push(...data.subarray(j,j+9));
            else vertices.push(...point, ...transformPoint(Array.from(data.slice(j+3,j+6)),{rotation:p.fixedShape?undefined:p.rotation}),...data.slice(j+6,j+9));
          }
          primitives.push({ p, vertices, keepLocal, depth: depth / (size / 9) });
        }
      }
    primitives.sort((a, b) => a.depth - b.depth);
    gl.enable(gl.BLEND);
    // The masked screen pass compares visible opacity to each owner's
    // contribution. Accumulate alpha with the same coverage as the RGB mask.
    if(screenPass && screenPass===this.viewEffectsPass)
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    else gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(!!custom);
    let run = null,keepPose=false,
      vertices = [];
    const flush = () => {
      if (!run) return;
      this.upload(this.transparentBuffer, new Float32Array(vertices));
      const pose=keepPose?{}:{breathe:1,pulse:0,rotation:IDENTITY,modelScale:1,offset:[0,0,0],fixedShape:false};
      draw({...run,...pose,target:this.transparentBuffer,first:0,count:this.transparentBuffer.count});
    };
    for (const primitive of primitives) {
      const p = primitive.p;
      if (
        !run ||
        (primitive.keepLocal && (run.rotation!==p.rotation || run.offset!==p.offset || run.modelScale!==p.modelScale ||
          run.breathe!==p.breathe || run.pulse!==p.pulse || run.fixedShape!==p.fixedShape)) ||
        run.type !== p.type || run.wire !== p.wire ||
        run.opacity !== p.opacity ||
        run.unlit !== p.unlit || run.positionalLighting !== p.positionalLighting || run.profile !== p.profile || run.owner !== p.owner
      ) {
        flush();
        vertices = [];
        run = p;keepPose=primitive.keepLocal;
      }
      vertices.push(...primitive.vertices);
    }
    flush();
    if(outlines.length){
      this.outlineMask??=new OutlineMask(gl);
      this.outlineMask.render(outlines,this,draw,pixelRatio,items.filter(p=>p.type===gl.TRIANGLES && !translucent(p)),sceneOutlines);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  if (custom) {
    for (const id of layerOrder.slice().reverse()) {
      const items = packets.filter((p) => p.id === id);
      if (!items.length) continue;
      gl.depthMask(true);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      group(items);
    }
  } else group(packets);
  gl.uniform1f(this.uniforms.breath, 1);
  gl.uniform1f(this.uniforms.opacity, 1);
  if(screenPass) screenPass.finish(pixelRatio);
  runtime.draw(this,profiles||[single]);
}
