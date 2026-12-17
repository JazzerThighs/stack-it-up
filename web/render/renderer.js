import {quality} from '../platform/quality.js';
import {runtime} from '../performance/runtime.js';
import {materialUniforms} from './materials.js';
import {shaderFields} from './shader-settings.js';
import {controlSettings} from '../input/control-settings.js';
import {getViewAppearance,hasViewAppearance,withViewAppearance,subscribeViewAppearance,appearanceViewFor} from '../ui/view-appearance.js';
import {retainedStack} from './retained-stack.js';
import {extraCubieColor} from './extra-colors.js';
import {assemblyUsesSolids} from './assembly.js';
import {activeAssembly,activeGroups} from './active-assembly.js';
import {sliceForTurn,animateSlices} from '../explorer/exploration-mesh.js';
import {displaySettings} from '../ui/display-settings.js';
import {angularPiece} from './angular-mesh.js';
import {jellyStyleKey} from './visual-settings.js';
import {visualSettings} from './visual-settings.js';
import {gameboyPiece} from './gameboy-mesh.js';
import {activePieceColor} from '../engine/queue-pieces.js';
import {registerRenderer,graphicsNotice} from './recovery.js';
import {vertexCoverage,withCoverage} from './transparency.js';
import {activeCubie,rebuildSlots} from './active-cubie.js';
import {mergeFragments,joinMeshes,exposedFragment,neighborCell} from './cell-fragments.js';
import {matrix, orbitTilt} from '../input/orbit-math.js';
import {orbitSettings} from '../input/orbit-settings.js';
import {flipCameraFrame} from '../engine/coordinates.js';
import {CAMERA_DISTANCE, projectPoint, viewPoint} from "./camera.js";
import {compositeParts} from "./piece-mesh.js";
import { S } from "../engine/snapshot.js";
import { sceneDecorations } from "./decorations.js";
import { renderPackets } from "./pipeline.js";
import { VS, fragmentFor, materialKey } from "./shaders.js";
import {
  colors,
  faceLabels,
  faces,
  xyz,
  rgb,
  box,
  wire,
  surfaceGrid,
  cubieShape,
  balloon,
  rotateCell,
  overlapMarks,
} from "./geometry.js";
import {
  installCubeDrag,
  stickerCenter,
  sliceCandidates,
} from "../input/drag.js";
import { CubeStack, moveLabels } from "../engine/coordinates.js";
let context;
export function configureRenderer(value) {
  context = value;
}
class Renderer {
  constructor(
    canvas,
    labels,
    { stack = false, onOrbit, onLayout, inputContext = context, observeContext } = {},
  ) {
    this.onLayout = onLayout;
    this.canvas = canvas;
    this.labels = labels;
    this.isStack = stack;
    this.resetView();
    this.perspective = true;
    this.xray = true;
    this.gravity = 0;
    this.activeOutlines = false;
    this.breathing = true;
    this.appearance = "jelly";
    this.modelShape = "angular";
    this.controlGrid = true;
    this.stackGrid = true;
    this.combinedGrid = true;
    this.activeOpacity = 1;
    this.centerOpacity = 1;
    this.stackOpacity = 1;
    const gl = (this.gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      stencil: true,
      powerPreference: "low-power",
    }));
    if (!gl)
      throw new Error(
        "WebGL 2 is unavailable. Please enable hardware acceleration or try a current browser.",
      );
    observeContext?.(gl);
    this.buffers = new Set();
    this.initializeProgram();
    this.activeLines = this.buffer();
    this.centers = this.buffer();
    this.overlaps = this.buffer();
    this.grid = this.buffer();
    this.solid = this.buffer();
    this.lines = this.buffer();
    this.empty = this.buffer();
    this.stackMesh = this.buffer();
    this.ghostSolid = this.buffer();
    this.ghostLines = this.buffer();
    this.previewLines = this.buffer();
    this.combined = false;
    this.ghost = null;
    this.preview = 0;
    this.activeOnly = this.buffer();
    this.identityMesh = this.buffer();this.identityMesh.lightingClass='Solids';
    this.floatingMesh = this.buffer();
    this.bandMesh = this.buffer();this.bandMesh.lightingClass='Pieces';
    this.bandCache = new Map();
    this.decorBuffers = {};
    this.transparentBuffer = this.buffer();
    this.cancelDrag = installCubeDrag(this, onOrbit, inputContext);
    this.inputContext = inputContext;
    this.requestDraw = () => (inputContext?.invalidate || (() => this.draw()))();
    registerRenderer(this);
    this.stopViewAppearance=subscribeViewAppearance((id,field,activated)=>{
      const own=appearanceViewFor(this.displayId);
      if(own?own!==id && !(own==='family' && id==='familyOuter' && this.explode?.enabled):this.session||!['active','stack','reconstructed'].includes(id) || (id==='reconstructed' && (this.isStack || this.state?.freePlacement)))return;
      if(!field || ['effect','surfaceShader','illustrationShader','colorProcessing'].includes(field))this.materialLayout=null;
      const rebuildActiveOutline=(id==='active'||id==='reconstructed') && ['wireMergeWhole','wireMergeSet','outlineWhole','outlineFragments','outlineExtras'].includes(field);
      if(!rebuildActiveOutline&&!activated&&field&&(Object.hasOwn(shaderFields,field)||/^(outline|opacity|wire|light|ascii|dither|transparency)/.test(field)||['effect','size','opacity','explodeSpacing','explodeOuterGrids','explodeMenus'].includes(field))){this.requestDraw();return;}
      this.stackEvent=null;this.explorationSignature=null;
      if(this.sourceMesh)this.setMesh(this.sourceMesh);
      if(this.cells||this.state)this.setState(this.cells||this.state,this.currentAnimation||this.animation);
      this.requestDraw();
    });
    canvas.addEventListener("webglcontextlost", e => {
      e.preventDefault();
      this.contextLost = true;
      runtime.recovery(false);
      graphicsNotice("Graphics paused. Waiting for browser recovery; your puzzle is unchanged.");
    });
    canvas.addEventListener("webglcontextrestored", () => {
      try { this.restoreGraphics(); graphicsNotice("Graphics restored. Your puzzle is unchanged.", 3500); }
      catch (error) { graphicsNotice("Graphics recovery failed. Try Reset graphics."); console.error(error); }
    });
  }
  selectMaterials(){
    const view=appearanceViewFor(this.displayId);
    // Settings changes invalidate the key. Layout changes can also reveal
    // another profile without changing any settings.
    const layout=[view,this.explode?.enabled,this.combined,this.isStack,!!this.state?.[S.FLOATING]].join(':');
    if(this.materialLayout===layout)return;
    const ids=view?[view,...(this.explode?.enabled?['familyOuter']:[])]:
      this.isStack?['stack']:['active',...(this.combined?['stack']:[]),...(this.state?.[S.FLOATING]?['reconstructed']:[])];
    const key=materialKey(ids.map(id=>getViewAppearance(id)));
    this.initializeProgram(key);
    this.materialLayout=layout;
  }
  disposePrograms(){
    for(const {program} of this.programs.values())this.gl.deleteProgram(program);
    this.programs.clear();
    this.materialLayout=null;
  }
  initializeProgram(key='') {
    this.programs??=new Map();
    if(this.programs.has(key)){
      const entry=this.programs.get(key);
      this.programs.delete(key);this.programs.set(key,entry);
      this.program=entry.program;this.uniforms=entry.uniforms;
      return;
    }
    const gl = this.gl;
    this.program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VS],
      [gl.FRAGMENT_SHADER, fragmentFor(key)],
    ]) {
      let shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(this.program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(this.program));
    this.uniforms = Object.fromEntries(
      [...materialUniforms,"outlineMode","solidDepth","outlineDepth","outlineRadius","wireModelAlpha","wireWidth","wireColor","wireFollowShader","wireAlpha","viewOwner", "mixedEffects", "transparencyGrain", "transparencyResponse", "gameboyLighting", "fixedShape", "ditherSeed", "modelRotation", "modelScale", "modelOffset", "screenDoor", "orientation", "scale", "unlit", "opacity", "breath", "surfacePulse", "cameraDistance", "appearance", "pixelRatio", "lightDirection", "lightIntensity", "lightAmbient", "ditherLevels", "ditherSize", "ditherContrast", "ditherMidpoint"].map((n) => [
        n,
        gl.getUniformLocation(this.program, n),
      ]),
    );
    this.programs.set(key,{program:this.program,uniforms:this.uniforms});
    if(this.programs.size>6){
      const oldest=this.programs.keys().next().value;
      gl.deleteProgram(this.programs.get(oldest).program);
      this.programs.delete(oldest);
    }
  }
  restoreGraphics() {
    const gl = this.gl;
    if (gl.isContextLost?.()) {
      gl.getExtension('WEBGL_lose_context')?.restoreContext();
      return false;
    }
    const buffers = [...this.buffers];
    this.outlineMask?.destroy();this.outlineMask=null;
    this.asciiPass?.destroy(); this.ditherPass?.destroy(); this.viewEffectsPass?.destroy();this.viewEffectsPass=null;
    this.asciiPass = this.ditherPass = null;
    this.disposePrograms();
    this.initializeProgram();
    this.buffers.clear();
    this.contextLost = false;
    for (const target of buffers) {
      gl.deleteBuffer(target.buffer); gl.deleteBuffer(target.coverageBuffer);
      gl.deleteVertexArray(target.vao);
      const replacement = this.buffer();
      this.buffers.delete(replacement);
      Object.assign(target, replacement);
      this.buffers.add(target);
      if (target.data) this.upload(target, target.data);
    }
    this.contextLost = false;
    this.requestDraw();
    runtime.recovery(true);
    return true;
  }

  buffer() {
    let gl = this.gl;
    const vao = gl.createVertexArray(),
      buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [i, name] of ["position", "normal", "color"].entries()) {
      let loc = gl.getAttribLocation(this.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, i * 12);
    }
    const coverageBuffer=gl.createBuffer(),loc=gl.getAttribLocation(this.program,'coveragePosition');
    gl.bindBuffer(gl.ARRAY_BUFFER,coverageBuffer);gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,12,0);
    const target = { vao, buffer, coverageBuffer, count: 0 };
    this.buffers?.add(target);
    return target;
  }
  upload(target, data) {
    target.data = data;
    if (this.contextLost) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const coverage=data.coverage || Float32Array.from(Array.from({length:data.length/9},(_,v)=>vertexCoverage(data,v*9)).flat());
    gl.bindBuffer(gl.ARRAY_BUFFER,target.coverageBuffer);gl.bufferData(gl.ARRAY_BUFFER,coverage,gl.STATIC_DRAW);
    runtime.upload(data.byteLength+coverage.byteLength);
    target.count = data.length / 9;
  }
  setMesh(data) {
    if(!this._appearanceScope)getViewAppearance('stack',this);
    if(!this._appearanceScope&&hasViewAppearance('stack'))return withViewAppearance('stack',this,()=>{this._appearanceScope=true;try{return this.setMesh(data);}finally{this._appearanceScope=false;}});
    this.stackPackets=null;
    this.stackEvent=null;
    this.sourceMesh = data;
    if(this.state && (displaySettings.stackPieces==='retained'||typeof displaySettings.stackPieces==='object')){this.upload(this.stackMesh,retainedStack(this.state,(m,o)=>context.engine.bandMesh(m,o),this.modelShape,displaySettings.stackPieces).mesh());return;}
    const parts=this.state ? compositeParts(this.state.slice(0,27),this.state.slice(27,54),colors,(mask,cornerO)=>context.engine.bandMesh(mask,cornerO),this.modelShape,true,0,displaySettings.stackPieces) : [data];
    this.upload(this.stackMesh,joinMeshes(parts));
  }
  setPlacementGhost(mask,occupied) {
    if ((this.placementGhostMask || 0)===mask && (!mask || this.placementGhostOverlap===(mask & occupied))) return;
    this.placementGhostMask=mask;
    this.placementGhostOverlap=mask & occupied;
    if (!mask) return;
    this.placementGhost ??= this.buffer();
    const lines=[];
    for(let i=0;i<27;i++) if(mask & (1<<i))
      wire(lines,xyz(i),0.49,occupied & (1<<i)?[1,.32,.45]:[.65,1,.83]);
    this.upload(this.placementGhost,new Float32Array(lines));
  }
  updateOverlapMarks() {
    if (this.isStack || !this.state) return;
    const vertices = [], state = this.state, thickness = displaySettings.overlapThickness;
    const active = state[S.ACTIVE] | state[S.FLOATING];
    for (let i = 0; thickness && i < 27; i++) {
      if (!state[i] || !(active & (1 << i))) continue;
      const start = vertices.length;
      overlapMarks(vertices, xyz(i), thickness);
      if (this.animation?.kind === 'turn') rotateCell(vertices, start, i, this.animation.move, this.animation.t);
    }
    this.upload(this.overlaps, new Float32Array(vertices));
  }
  setState(s, animation = null) {
    if(!this._appearanceScope){getViewAppearance('active',this);this.onState?.(s,animation,this.preview);}
    if(!this._appearanceScope&&hasViewAppearance('active'))return withViewAppearance('active',this,()=>{this._appearanceScope=true;try{return this.setState(s, animation);}finally{this._appearanceScope=false;}});
    this.gridKey = null;
    this.state = s;
    this.rebuildSolidIdentities=assemblyUsesSolids(displaySettings.activePieces);
    this.rebuildSlots=rebuildSlots(s,this.rebuildSlots);
    this.animation = animation;
    this.gravity = s[S.GRAVITY];
    const activeGeometry = [], floatingGeometry = [],identityGeometry=[];
    const rebuiltGeometry=[],rebuiltSolids=[];
    const separateRebuild=!this.isStack && !s.freePlacement && !!s[S.FLOATING] && hasViewAppearance('reconstructed');
    const styleGroup=(rebuilt,generate)=>rebuilt?withViewAppearance('reconstructed',this,generate):generate();
    const grid = [],
      activeLines = [],
      lines = [],
      solid = [],
      empty = [],
      ghostSolid = [],
      ghostLines = [],
      preview = [],
      centers = [];
    this.cellGenerator=(m,o)=>context.engine.bandMesh(m,o);
    // Tag ranges as they are built, before a turn moves vertices out of their source cells.
    const wireGroups=new Map(),cellGroups=[];
    const mark=(vertices,category,shape,cell,role)=>{
      if(!wireGroups.has(vertices))wireGroups.set(vertices,[]);
      const ranges=wireGroups.get(vertices);
      if(ranges.at(-1)?.category!==category || ranges.at(-1)?.shape!==shape || ranges.at(-1)?.cell!==cell || ranges.at(-1)?.role!==role)ranges.push({first:vertices.length/9,category,shape,cell,role,
        outlineLayer:(shape & s[S.FLOATING])?'reconstructed':'active'});
    };
    let assembledMask=0;
    this.activeKinds=Array(27).fill('cubies');
    if(!this.isStack) {
      const activeProfile=getViewAppearance('active');
      for(const [id,mask] of activeGroups(s,activeProfile,this.preview)) {
        const current=id==='current'||id==='spare';
        const rebuilt=separateRebuild && !current;
        styleGroup(rebuilt,()=>{
          const outline=rebuilt?getViewAppearance('reconstructed'):activeProfile;
          const extra=id.startsWith('extra:');
          const assembly=activeAssembly(s,mask,current,extra,outline,displaySettings.activePieces);
          const category=extra?'wireExtras':assembly.whole?'wireWhole':'wireFragments';
          for(let i=0;i<27;i++)if(mask&(1<<i))cellGroups[i]=[category,mask,i];
          const kind=typeof displaySettings.activePieces==='string'&&!s.freePlacement&&current&&(s[S.ACTIVE]&(1<<13))?'solids':assembly.kind;
          for(let i=0;i<27;i++)if(mask&(1<<i))this.activeKinds[i]=kind;
          if(kind!=='whole')return;
          assembledMask|=mask;
          const board=Array.from({length:27},(_,i)=>mask&(1<<i)?((s[S.FLOATING]&(1<<i))?(s[S.REBUILD_COLORS+i]||1):activePieceColor(s[S.PIECE],s[S.ACTIVE],i)):0);
          const palette=colors.slice();if(!(mask&s[S.ACTIVE])&&!board.some((c,i)=>c&&s[S.REBUILD_COLORS+i]))palette[1]='#ffffff';
          let parts;
          if(typeof displaySettings.activePieces==='object'&&!assembly.whole&&s.floatingShapes&&!current){
            const retainedState=new Uint32Array(54);retainedState.set(board);retainedState.fill(1,27);
            retainedState.stackShapes=s.floatingShapes.map((p,i)=>mask&(1<<i)?p:null);
            parts=[retainedStack(retainedState,this.cellGenerator,this.modelShape,'retained',palette).mesh()];
          }else parts=compositeParts(board,Array(27).fill(1),palette,(m,o)=>context.engine.bandMesh(m,o),this.modelShape);
          const dest=rebuilt?rebuiltGeometry:(mask&s[S.ACTIVE])?activeGeometry:floatingGeometry;
          const splitOutline=outline['outline'+category.slice(4)] && !outline.wireMergeSet && !(outline.wireMergeWhole && category==='wireWhole');
          if(splitOutline){
            const fragments=mergeFragments(parts);
            for(let cell=0;cell<27;cell++){
              if(!fragments[cell].length)continue;
              const start=dest.length;
              mark(dest,category,mask,cell,'outline');
              for(const v of fragments[cell])dest.push(v);
              if(animation?.kind==='turn')rotateCell(dest,start,cell,animation.move,animation.t);
            }
          }
          let mesh;
          if(animation?.kind==='turn') {
            this.activeSliceCache??=new Map();
            const key=[mask,this.modelShape,board.join(','),palette.join(','),jellyStyleKey(),animation.move,!assembly.whole?JSON.stringify(s.floatingShapes):''].join(':');
            if(!this.activeSliceCache.has(key)){if(this.activeSliceCache.size>=64)this.activeSliceCache.delete(this.activeSliceCache.keys().next().value);this.activeSliceCache.set(key,sliceForTurn(parts,animation.move));}
            mesh=animateSlices(this.activeSliceCache.get(key),animation.move,animation.t);
          } else mesh=joinMeshes(parts);
          mark(dest,category,mask,undefined,splitOutline?'surface':undefined);
          for(const v of mesh)dest.push(v);
        });
      }
    }
    if (!this.isStack) surfaceGrid(grid);
    if (this.isStack) wire(lines, [0, 0, 0], 1.5, [0.29, 0.38, 0.4]);
    else
      for (let i = 0; i < 27; i++) {
        if (i === 13 && !((s[S.ACTIVE]|s[S.FLOATING]) & (1 << i))) continue;
        const floating = !!(s[S.FLOATING] & (1 << i));
        const p = xyz(i),
          active = !!((s[S.ACTIVE] | s[S.FLOATING]) & (1 << i)),
          startLine = lines.length,
          startSolid = solid.length,
          startEmpty = empty.length,
          startCenter = centers.length,
          startActiveLine = activeLines.length;
        if (active) wire(activeLines, p, 0.445, [1, 0.95, 0.77]);
        if (active) {
          if(!(assembledMask & (1<<i)) && !floating && p.filter(v=>v!==0).length===1)mark(centers,...cellGroups[i]);
          if (!(assembledMask & (1<<i))) styleGroup(separateRebuild && floating,()=>activeCubie(
            !floating && p.filter((v) => v !== 0).length === 1
              ? centers
              : solid,
            p,
            0.438 * (animation?.kind === "spawn" ? animation.t : 1),
            floating
              ? s[S.REBUILD_COLORS + i]
                ? rgb(colors[s[S.REBUILD_COLORS + i]])
                : s[S.BAND_IDS+i] ? [1,1,1] : rgb(extraCubieColor(i))
              : rgb(colors[activePieceColor(s[S.PIECE],s[S.ACTIVE],i)]),
            i,s,this,
          ));
        } else box(empty, p, 0.438, [0.13, 0.18, 0.21]);
        if (animation?.kind === "turn")
          for (const [out, start] of [
            [lines, startLine],
            [solid, startSolid],
            [empty, startEmpty],
            [centers, startCenter],
            [activeLines, startActiveLine],
          ])
            rotateCell(out, start, i, animation.move, animation.t);
        const identity=this.activeKinds[i]==='solids' && (s.rebuildIds?.[i] || s[S.REBUILD_COLORS+i]);
        const destination = separateRebuild && floating ? (identity?rebuiltSolids:rebuiltGeometry) : identity?identityGeometry:floating && !s[S.REBUILD_COLORS+i] ? floatingGeometry : activeGeometry;
        if(solid.length>startSolid)mark(destination,...cellGroups[i]);
        for (let j=startSolid;j<solid.length;j++) destination.push(solid[j]);
      }
    const bands = [],bandCoverage=[];
    this.upload(this.bandMesh, withCoverage(new Float32Array(bands),new Float32Array(bandCoverage)));
    this.upload(this.identityMesh,new Float32Array(identityGeometry));
    this.upload(this.activeLines, new Float32Array(activeLines));
    this.upload(this.centers, new Float32Array(centers));
    this.updateOverlapMarks();
    if (!this.isStack && this.ghost) {
      for (let i = 0; i < 27; i++)
        if (this.ghost.mask & (1 << i)) {

          wire(ghostLines, xyz(i), 0.47, [0.85, 1, 0.92]);
        }
    }
    if (!this.isStack && this.preview)
      for (let i = 0; i < 27; i++)
        if (this.preview & (1 << i)) wire(preview, xyz(i), 0.49, [1, 1, 1]);

    for(const [target,vertices] of [[this.activeOnly,activeGeometry],[this.floatingMesh,floatingGeometry],[this.centers,centers],[this.identityMesh,identityGeometry]])
      target.wireGroups=wireGroups.get(vertices);
    if(separateRebuild){
      this.reconstructedMesh??=this.buffer();this.reconstructedSolids??=this.buffer();
      this.reconstructedSolids.lightingClass='Solids';
    }
    for(const [target,vertices] of [[this.reconstructedMesh,rebuiltGeometry],[this.reconstructedSolids,rebuiltSolids]]){
      if(!target || (!target.count && !vertices.length))continue;
      target.wireGroups=wireGroups.get(vertices);
      this.upload(target,new Float32Array(vertices));
    }
    this.upload(this.activeOnly, new Float32Array(activeGeometry));
    this.upload(this.floatingMesh, new Float32Array(floatingGeometry));
    this.upload(this.grid, new Float32Array(grid));
    this.upload(this.solid, new Float32Array(solid));
    this.upload(this.empty, new Float32Array(empty));
    this.upload(this.lines, new Float32Array(lines));
    this.upload(this.ghostSolid, new Float32Array(ghostSolid));
    this.upload(this.ghostLines, new Float32Array(ghostLines));
    this.upload(this.previewLines, new Float32Array(preview));
  }
  prepareStackEvent(from,to,event) {
    if(!this._appearanceScope&&hasViewAppearance('stack'))return withViewAppearance('stack',this,()=>{this._appearanceScope=true;try{return this.prepareStackEvent(from,to,event);}finally{this._appearanceScope=false;}});
    if(this.stackEvent===event)return;
    this.stackEvent=event;
    const source=event.kind===2?from:to;
    this.stackWireState=source;
    const retained=(displaySettings.stackPieces==='retained'||typeof displaySettings.stackPieces==='object')?retainedStack(source,(m,o)=>context.engine.bandMesh(m,o),this.modelShape,displaySettings.stackPieces):null;
    const parts=retained?[]:compositeParts(source.slice(0,27),source.slice(27,54),colors,(mask,cornerO)=>context.engine.bandMesh(mask,cornerO),this.modelShape,true,0,displaySettings.stackPieces);
    const fragments=retained?.fragments||mergeFragments(parts);
    this.stackCellBuffers ??= Array.from({length:81},()=>this.buffer());
    for(let phase=0;phase<3;phase++) {
      const t=phase/2,transforms=Array.from({length:27},(_,i)=>this.stackTransform(event,i,t));
      for(let i=0;i<27;i++) {
        const mesh=exposedFragment(fragments[i],i,(axis,side)=>{
          const neighbor=neighborCell(i,axis,side);
          return neighbor<0 || (retained&&!retained.joined(i,axis,side)) || !fragments[neighbor].length || transforms[neighbor].scale<=0 ||
            transforms[i].scale!==transforms[neighbor].scale ||
            transforms[i].offset.some((v,a)=>Math.abs(v-transforms[neighbor].offset[a])>1e-6);
        });
        this.upload(this.stackCellBuffers[phase*27+i],mesh);
      }
    }
  }
  stackTransform(event,i,t) {
    const cell=xyz(i),affected=!!(event.mask&(1<<i));
    const scale=affected ? event.kind===2?1-t:(event.kind===1||event.kind===4)?t:1 : 1;
    const offset=cell.map((v,k)=>v*(1-scale)+(event.kind===3?(xyz(event.origins[i])[k]-v)*(1-t):0));
    return {scale,offset};
  }
  stackFrame(from,to,event,t) {
    this.prepareStackEvent(from,to,event);
    this.stackPackets=[];
    for(let i=0;i<27;i++) {
      const phase=t<=0?0:t>=1?2:1;
      const target=this.stackCellBuffers[phase*27+i];if(!target.count)continue;
      const {scale,offset}=this.stackTransform(event,i,t);
      if(scale<=0)continue;
      this.stackPackets.push({id:'stack',target,type:this.gl.TRIANGLES,wireCell:i,modelScale:scale,offset,breathe:1,unlit:false});
    }
  }

  draw() {
    if (this.inputContext?.visible === false) return;
    for(const id of ['active','stack'])if(hasViewAppearance(id)){const config=getViewAppearance(id,this);this[id+'Opacity']=config.opacity/100;if(id==='active')this.centerOpacity=config.opacity/100;}
    if (this.contextLost || this.gl.isContextLost?.()) return;
    const gl = this.gl,
      rect = this.canvas.getBoundingClientRect(),
      dpr = quality.pixelRatio;
    if (!rect.width || !rect.height) return;
    const width = Math.max(1, Math.round(rect.width * dpr)),
      height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.labels.width = width;
      this.labels.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.stencilMask(255);
    gl.clearStencil(0);
    gl.disable(gl.STENCIL_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    this.selectMaterials();
    gl.useProgram(this.program);
    // Canvas bounds exclude the HUD and toolbar in both viewing modes.
    const margin = controlSettings.showArrows ? 6.4 : 5.8;
    const verticalPadding = 24;
    const viewId=this.isStack?'stack':'active';
    const zoom=(hasViewAppearance(viewId)?getViewAppearance(viewId,this).size:displaySettings[this.isStack?'gameStackSize':'gameActiveSize'])/100;
    const unit = (this.unit = zoom*Math.max(
      8,
      Math.min((rect.width - 24) / margin, (rect.height - verticalPadding) / margin),
    ));
    this.onLayout?.(rect.width, rect.height, unit, (p) => this.project(p));
    gl.uniform1f(this.uniforms.cameraDistance, this.perspective ? CAMERA_DISTANCE : 0);
    gl.uniform1f(this.uniforms.breath, 1);
    gl.uniformMatrix3fv(this.uniforms.orientation, false, this.orientation);
    gl.uniform2f(
      this.uniforms.scale,
      (2 * unit) / rect.width,
      (2 * unit) / rect.height,
    );
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.uniform1i(this.uniforms.unlit, 0);
    gl.uniform1f(this.uniforms.opacity, 1);
    gl.disable(gl.BLEND);
    const breath =
      quality.motion && this.breathing && this.animation?.kind !== "turn"
        ? 0.90 +
          0.14 *
            Math.sin(
              ((globalThis.performance?.now() || 0) * Math.PI * 2) / 3200,
            )
        : 1;
    const packets = [],
      add = (id, target, type, opacity = 1, unlit = false, breathe = 1, pulse = 0) => {
        if (target.count && (opacity > 0 || ['stack','active','floating','centers'].includes(id)))
          packets.push({ id, target, type, opacity, unlit, breathe, pulse,
            ...(this.piecePose && ['active','centers','outlines'].includes(id) ? this.piecePose : {}) });
      };
    if (this.isStack || this.combined) {
      if(this.stackPackets) for(const p of this.stackPackets) packets.push({...p,opacity:this.stackOpacity});
      else add("stack", this.stackMesh, gl.TRIANGLES, this.stackOpacity);
    }
    if (!this.isStack) {
      if (!this.xray && !this.combined) add("empty", this.empty, gl.TRIANGLES);
      add(
        "centers",
        this.centers,
        gl.TRIANGLES,
        this.centerOpacity,
        false,
        breath,
      );
      add(
        "active",
        this.activeOnly,
        gl.TRIANGLES,
        this.activeOpacity,
        false,
        breath,
      );
      add(
        "floating",
        this.floatingMesh,
        gl.TRIANGLES,
        this.activeOpacity,
        false,
        breath,
      );
      for(const target of [this.reconstructedMesh,this.reconstructedSolids]){
        if(target?.count)packets.push({id:'floating',appearanceId:'reconstructed',target,type:gl.TRIANGLES,
          opacity:getViewAppearance('reconstructed').opacity/100,breathe:breath});
      }
      add("active", this.identityMesh, gl.TRIANGLES, this.activeOpacity, false, breath);
      add("floating", this.bandMesh, gl.TRIANGLES, this.activeOpacity, false, 1, quality.motion && this.breathing && this.animation?.kind !== "turn" ? (breath - 1.04) * 0.10 : 0);

      add("recent", this.ghostLines, gl.LINES, 0.45, true);
      if (this.activeOutlines)
        add("outlines", this.activeLines, gl.LINES, 1, true, breath);
      if (this.placementGhostMask) add("choice",this.placementGhost,gl.LINES,1,true);
      else add("overlaps", this.overlaps, displaySettings.overlapThickness > 1 ? gl.TRIANGLES : gl.LINES, 0.95, true);
      add("choice", this.previewLines, gl.LINES, 1, true);
    }
    const gridKey = this.rearGridOnly ? this.perspective + ":" + this.orientation.join(",") : "all";
    if (this.gridKey !== gridKey) {
      const grid = [];
      surfaceGrid(grid, this.rearGridOnly ? (p) => { const q=viewPoint(this,p); q[2]-=this.perspective ? 1.5/CAMERA_DISTANCE : 0; return q; } : null);
      this.upload(this.grid, new Float32Array(grid));
      this.gridKey = gridKey;
    }
    if (
      this.isStack
        ? this.stackGrid
        : this.combined
          ? this.combinedGrid
          : this.controlGrid
    )
      add("grid", this.grid, gl.LINES, 0.45, true);
    this.sceneDecorations(add, unit);
    this.renderPackets(packets);
    const ctx = this.labels.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
  }
  renderPackets(packets) {
    return renderPackets.call(this, packets, context);
  }

  sceneDecorations(add, unit) {
    return sceneDecorations.call(this, add, unit, this.sceneContext || context);
  }

  resetView(frontOnPositiveZ = false) {
    this.orbitController?.cancel();
    const tilt = matrix(orbitTilt(orbitSettings));
    const pose = frontOnPositiveZ ? tilt : flipCameraFrame(tilt);
    this.orientation = pose;
    // Keep the classic drag camera in the same pose for its next update.
    const horizontal = Math.hypot(pose[2], pose[8]);
    this.pitch = Math.atan2(pose[5], horizontal);
    this.yaw = horizontal > 1e-8 ? Math.atan2(-pose[2], pose[8]) : 0;
    this.roll = horizontal > 1e-8 ? Math.atan2(-pose[3], pose[4]) : Math.atan2(pose[1], pose[0]);
  }
  resetOrientation() {
    this.orbitController?.cancel();
    const cy = Math.cos(this.yaw),
      sy = Math.sin(this.yaw),
      cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch);
    this.orientation = [
      cy,
      sy * sp,
      -sy * cp,
      0,
      cp,
      sp,
      sy,
      -cy * sp,
      cy * cp,
    ];
    if (this.roll) {
      const c = Math.cos(this.roll), s = Math.sin(this.roll);
      for (let i = 0; i < 9; i += 3) {
        const x = this.orientation[i], y = this.orientation[i+1];
        this.orientation[i] = c*x - s*y;
        this.orientation[i+1] = s*x + c*y;
      }
    }
  }
  orbit(dx, dy) {
    const c = Math.cos(dx),
      s = Math.sin(dx),
      a = Math.cos(dy),
      b = Math.sin(dy);
    for (let i = 0; i < 9; i += 3) {
      const [x, y, z] = this.orientation.slice(i, i + 3),
        u = c * x + s * z,
        v = -s * x + c * z;
      this.orientation.splice(i, 3, u, a * y - b * v, b * y + a * v);
    }
  }
  project(p) { return projectPoint(this,p); }

}

export { Renderer, colors, faceLabels };
