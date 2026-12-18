import {checkBoardPointer} from '../input/board-pointer.js';
import {quality} from '../platform/quality.js';
import {getViewAppearance,hasViewAppearance,withViewAppearance,appearanceViewFor} from '../ui/view-appearance.js';
import {createGeometryPreparation} from '../workers/geometry-preparation.js';
import {WorkerGeometry,partitionKey} from './worker-geometry.js';
import {cubieScale} from '../render/cubie-size.js';
import {extraCubieColor,extraColorFields} from '../render/extra-colors.js';
import {bracketCell} from '../render/text-mesh.js';
import {CubeSession} from './cube-session.js';
import {capturePieceFragments,retainedPieceFragments} from './retained-pieces.js';
import {orbitSettings,bindOrbitToggle} from '../input/orbit-settings.js';
import {jellyStyleKey} from '../render/visual-settings.js';
import {controlSettings,subscribeControls,setControlSetting} from '../input/control-settings.js';
import {sceneDecorations} from '../render/decorations.js';
import {createMoveButtons} from '../ui/move-buttons.js';
import {S} from '../engine/snapshot.js';
import {gameboyCell} from '../render/gameboy-mesh.js';
import {unregisterRenderer} from '../render/recovery.js';
import {solidStyleKey} from '../render/identity-solids.js';
import {visualSettings} from '../render/visual-settings.js';
import {mergeFragments,joinMeshes,exposedFragment,neighborCell} from '../render/cell-fragments.js';
import {turnTransform,composeRotation,movedCell} from '../render/transforms.js';
import {CubeStack,notationMove,formatMove} from '../engine/coordinates.js';
import {explorationMeshes} from "./exploration-mesh.js";
import {CAMERA_DISTANCE} from "../render/camera.js";
import {compositeParts,jellyCell} from "../render/piece-mesh.js";
import { Renderer } from "../render/renderer.js";
import { balloon, box, xyz, rgb, rotateCell } from "../render/geometry.js";
import { renderPackets } from "../render/pipeline.js";
import { PALETTE, NOTATION, turn } from "./model.js";

// Uses the game's WebGL buffers, shaders, camera, rounded geometry and drag
// picker. Packing state is independent of the game's rules and shared context.
export class PackingCube extends Renderer {
  constructor(
    host,
    { readOnly = false, onChange = () => {}, onAvailabilityChange = () => {}, controls = true, leadingControls = [], observeContext } = {},
  ) {
    const canvas = document.createElement("canvas"),
      labels = document.createElement("canvas");
    canvas.className = "packing-canvas";
    canvas.tabIndex = 0;
    canvas.setAttribute(
      "aria-label",
      readOnly
        ? "Target packing. Drag to orbit."
        : "Packing cube. Drag a sticker to turn; right-drag or drag background to orbit.",
    );
    host.replaceChildren(canvas);
    let view;
    const context = {
      get state() {
        return view?.cells;
      },
      get busy() {
        return view?.busy || view?.geometry?.pending || !!view?.geometry?.error;
      },
      setBusy: (v) => {view.busy = v;view.onAvailabilityChange(view);},
      play: (m, t) => view.play(m, t),
      animate: (ms, fn) => view.animate(ms, fn),
      invalidate: () => view?.invalidate(),
    };
    super(canvas, labels, {
      observeContext,
      onOrbit: (dx, dy, orientation) => {
        if(orientation)view.orientation=orientation.slice();
        else if(controlSettings.freeOrbit)view.orbit(dx,dy);
        else {view.yaw=Math.atan2(Math.sin(view.yaw+dx),Math.cos(view.yaw+dx));view.pitch=Math.max(-1.4,Math.min(1.4,view.pitch+dy));view.resetOrientation();}
        view.onCamera?.();
        view.invalidate();
      },
      inputContext: context,
    });
    view = this;
    this.host = host;
    this.readOnly = readOnly;
    this.orbitOnly = readOnly;
    this.skipGameLocks = true;
    this.onChange = onChange;
    this.onAvailabilityChange = onAvailabilityChange;
    this.session = new CubeSession();
    this.busy = false;
    this.generation = 0;
    this.opacity = 1;
    this.connected = false;
    this.status = document.createElement("span");
    this.status.className = "packing-move-status";
    this.status.setAttribute("role", "status");
    const toolbar = document.createElement("div");
    toolbar.className = "packing-actions";
    toolbar.append(...leadingControls);
    const button = (text, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.onclick = fn;
      toolbar.append(b);
      return b;
    };
    if (!readOnly && controls) {
      this.moveSelect = document.createElement("select");
      this.moveSelect.setAttribute("aria-label", "Cube move");
      for (let m = 0; m < 30; m++) {
        const o = document.createElement("option");
        o.value = m;
        o.textContent = formatMove(m,"'",NOTATION);
        this.moveSelect.append(o);
      }
      toolbar.append(this.moveSelect);
      button("Turn", () => this.play(Number(this.moveSelect.value)));
      this.undoButton = button("Undo", () => this.undo());
      button("Reset", () => this.reset());
    }
    button("Reset view", () => {
      this.resetView();
      this.invalidate();
    });
    const orbitToggle=button('XYZ Orbit',()=>{});orbitToggle.className='touch-orbit-toggle';this.stopOrbitToggle=bindOrbitToggle(orbitToggle);
    toolbar.append(this.status);
    host.append(toolbar);
    if(host.id==='familyExploreCube'){
      const toggle=document.createElement('button');
      toolbar.id='familyViewportControls';
      toggle.type='button';
      toggle.className='family-tools-toggle';
      toggle.setAttribute('aria-controls',toolbar.id);
      const show=expanded=>{
        host.classList.toggle('tools-minimized',!expanded);
        toolbar.hidden=!expanded;
        toggle.textContent=expanded?'Hide controls':'Controls';
        toggle.setAttribute('aria-expanded',String(expanded));
        this.invalidate();
      };
      toggle.onclick=()=>show(toolbar.hidden);
      toggle.textContent='Hide controls';
      toggle.setAttribute('aria-expanded','true');
      host.append(toggle);
    }
    this.arrowHost=document.createElement('div');this.arrowHost.className='packing-arrow-controls';host.append(this.arrowHost);
    this.classicGrid=document.createElement('div');this.classicGrid.className='packing-classic-controls';host.append(this.classicGrid);
    this.attachedNodes=[];
    if(!readOnly){
      const arrows=createMoveButtons({moveLabels:NOTATION,renderers:[this],get state(){return null;},get busy(){return view.busy;},play:m=>this.play(m),invalidate:()=>this.invalidate(),
        getElementById:id=>id==='cubeMoves'?this.arrowHost:{checked:controlSettings[id]}});
      this.attachedNodes=arrows.attachedNodes;this.layoutArrows=arrows.layoutCubeControls;
      for(let m=0;m<30;m++){
        const b=document.createElement('button');b.type='button';b.textContent=formatMove(m,"'",NOTATION);
        b.onclick=()=>this.play(m);this.classicGrid.append(b);
      }
      this.widthButton=button('Regular turns',()=>setControlSetting('wideTurns',!controlSettings.wideTurns));
    }
    this.stopControls=subscribeControls(()=>this.syncControls());this.syncControls();
    this.observer = new ResizeObserver(() => {
      checkBoardPointer();
      this.separateControls=globalThis.getComputedStyle?.(canvas)?.getPropertyValue?.('--separate-controls')?.trim()==='1';
      this.invalidate();
    });
    this.observer.observe(host);
    this.observer.observe(canvas);
    canvas.addEventListener("keydown", (e) => {
      if (e.key === "Home") {
        this.resetView();
        this.invalidate();
        e.preventDefault();
      }
      const m = NOTATION.indexOf(e.key.toUpperCase());
      if (!readOnly && m >= 0 && m < 9 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.play(notationMove(m + (e.shiftKey ? 15 : 0), NOTATION));
      }
    });

  }
  syncControls() {
    this.wideTurns=controlSettings.wideTurns;this.perspective=controlSettings.perspectiveCamera;
    if(!controlSettings.freeOrbit&&!orbitSettings.orbitSettling){this.pitch=Math.max(-1.4,Math.min(1.4,this.pitch));this.resetOrientation();}
    this.arrowHost.hidden=this.orbitOnly || !controlSettings.showArrows;
    this.classicGrid.hidden=this.orbitOnly || !controlSettings.classicControls;
    if(this.widthButton){this.widthButton.textContent=this.wideTurns?'Wide turns':'Regular turns';this.widthButton.setAttribute('aria-pressed',String(this.wideTurns));}
    this.refreshTurnHover?.();this.invalidate();
  }
  hoverCellGeometry(i) {
    const out=[];
    if(['jelly','angular'].includes(this.modelShape) && this.meshGenerator)jellyCell(out,i,[1,1,1],this.meshGenerator,.465,this.modelShape);
    else (this.modelShape==='text'?bracketCell:this.modelShape==='gameboy'?gameboyCell:scaledBalloon)(out,xyz(i),.465,[1,1,1],this.cells[i]?.piece<0?'bomb':'loose');
    return out;
  }
  resetView() {
    super.resetView(true);
    if(this.explode?.enabled)this.explode.resetCamera();
    this.onCamera?.();
  }
  setCells(cells, {resetView = true,restored,explode} = {}) {
    if (resetView&&!restored) this.resetView();
    this.generation++;
    this.busy = false;
    this.completedTurn=null;
    if(restored){
      this.session=restored.session;
      const {orientation,yaw,pitch,roll}=restored.camera;
      Object.assign(this,{orientation,yaw,pitch,roll});
    }else this.session.load(cells);
    this.explode?.loaded(explode);
    this.retainedSource=null;
    this.explorationSignature=null;
    this.setState(this.cells);
    this.changed();
  }
  interruptTurn(){
    this.generation++;
    this.busy=false;
    this.completedTurn=null;
    this.explode?.cancel();
    this.setState(this.cells);
    this.changed();
  }
  applyAppearance(config) {
    this.assembly = this.lockedAssembly || {whole:config.whole, fragments:config.fragments, extras:config.extras};
    this.individualPieces = false;
    this.explorationGray = !!config.solidGray;
    this.explorationSolids = !this.lockedAssembly && Object.values(this.assembly).includes('solids');
    this.opacity = config.opacity / 100;
    this.zoomScale = config.size / 100;
  }
  setState(cells, animation = null) {
    const viewId=appearanceViewFor(this.displayId);
    if(viewId&&!this._appearanceScope)getViewAppearance(viewId,this);
    if(viewId&&!this._appearanceScope&&hasViewAppearance(viewId))return withViewAppearance(viewId,this,config=>{this._appearanceScope=true;try{this.applyAppearance(config);return this.setState(cells,animation);}finally{this._appearanceScope=false;}});
    if(this.destroyed)return;
    if(this.geometry&&!(this.familyExploration||this.connected)){this.geometry.dispose();this.geometry=null;}
    this.currentAnimation = animation;
    const out = [];
    if ((this.familyExploration||this.connected) && this.meshGenerator) {
      let outer=this.explode?.enabled?withViewAppearance('familyOuter',this,config=>({
        shape:config.modelShape,settings:{...visualSettings},palette:{...PALETTE},
        assembly:this.lockedAssembly || {whole:config.whole,fragments:config.fragments,extras:config.extras},
        solids:!this.lockedAssembly && [config.whole,config.fragments,config.extras].includes('solids'),gray:!!config.solidGray
      })):null;
      // Reuse the isolated center meshes when only the materials differ.
      if(outer && !this.individualPieces && outer.shape===this.modelShape &&
          outer.solids===!!this.explorationSolids && outer.gray===!!this.explorationGray &&
          JSON.stringify(outer.assembly)===JSON.stringify(this.assembly) &&
          Object.keys(outer.palette).every(k=>outer.palette[k]===PALETTE[k]) &&
          Object.keys(outer.settings).every(k=>outer.settings[k]===visualSettings[k]))outer=null;
      const signature=JSON.stringify([outer,this.explode?.enabled,this.familyExploration,cells,cells.map(c=>c?.solidRotation),cells.map(c=>c?.assemblyOrigin),this.modelShape,this.explorationSolids,this.explorationGray,this.fixedPieceColors,this.individualPieces,this.assembly,this.detectionFilters,solidStyleKey(),jellyStyleKey(),extraColorFields.map(k=>visualSettings[k]),PALETTE]);
      if(typeof Worker!=='undefined') {
        if(!this.geometry)this.geometry=new WorkerGeometry(this,()=>new Worker(new URL('../workers/geometry-worker.js',import.meta.url),{type:'module'}));
        const workerKey=signature+':'+(this.assembly==='retained'||this.assembly?.fragments==='whole'||outer?.assembly?.fragments==='whole'?JSON.stringify(this.initial):'');
        this.geometry.sync(cells,animation,workerKey,outer);
        this.invalidate();this.onFrame?.(cells,animation,workerKey);return;
      }
      if(signature!==this.explorationSignature) {
        this.explorationSignature=signature;
        let retained=null;
        if(this.assembly==='retained'||this.assembly?.fragments==='whole'){
          const key=JSON.stringify([this.modelShape,jellyStyleKey(),extraColorFields.map(k=>visualSettings[k]),PALETTE,this.initial.map(c=>c?.color)]);
          if(!this.retainedSource||this.retainedKey!==key){this.retainedSource=capturePieceFragments(this.initial,this.meshGenerator,this.modelShape);this.retainedKey=key;}
          if(this.assembly==='retained')retained=retainedPieceFragments(this.retainedSource,cells);
        }
        this.explorationGeometry=retained?retained.fragments.map((mesh,i)=>exposedFragment(mesh,i,(axis,side)=>!retained.joined(i,axis,side))):explorationMeshes(cells,this.meshGenerator,this.modelShape,this.explorationSolids,this.explorationGray,this.familyExploration?this.fixedPieceColors:true,this.individualPieces,this.detectionFilters,this.assembly==='solids',this.assembly,null,this.retainedSource);
        retained ||= this.explorationGeometry.retained;
        const fixed=visualSettings.solidFixed;
        {
          this.fixedSolidBuffers ??= Array.from({length:27},()=>this.buffer());
          for(let cell=0;cell<27;cell++)this.upload(this.fixedSolidBuffers[cell],joinMeshes(this.explorationGeometry.filter(m=>m.identityCell===cell)));
        }
        const turningGeometry=this.explorationGeometry.filter(m=>m.identityCell===undefined);
        const fragments=retained?.fragments||mergeFragments(turningGeometry);
        this.explorationLayers ??= Array.from({length:45},()=>this.buffer());
        // Defer cutting/uploading motion layers until that turn is actually used.
        this.motionFragments=fragments;
        if(this.explode?.enabled)this.explode.upload(fragments.map((mesh,i)=>exposedFragment(mesh,i,()=>true)));
        if(outer)withViewAppearance('familyOuter',this,()=>{
          this.prepareOuter??=createGeometryPreparation(this.meshGenerator);
          const result=this.prepareOuter({...outer,key:signature,cells,initial:this.initial,isolated:true,
            fixedColors:this.fixedPieceColors,individual:false,filters:this.detectionFilters||{}});
          this.explode.uploadOuter(result.isolated,result.fixed);
        });
        this.motionRetained=retained;
        this.motionPartitions=new Set();
        this.upload(this.solid,joinMeshes(turningGeometry));
      }
      if(animation?.kind==='turn')this.prepareMotion(animation.move);
      this.invalidate();this.onFrame?.(cells,animation,signature);return;
    }
    if (this.connected && this.meshGenerator && !animation) {
      const parts=compositeParts(cells.map(c=>c?.color || 0), cells.map((c,i)=>c?.piece>=0 ? c.piece+1 : i+100), PALETTE, this.meshGenerator, this.modelShape,false,cells.reduce((mask,c,i)=>c && c.piece<0?mask|(1<<i):mask,0));
      const mesh=joinMeshes(parts);
      this.upload(this.solid,mesh); this.invalidate(); this.onFrame?.(cells,animation); return;
    }
    cells.forEach((cell, i) => {
      if (!cell) return;
      const start = out.length;
      const color=rgb(cell.piece<0?extraCubieColor(i):PALETTE[cell.color] || PALETTE.d);
      if(['jelly','angular'].includes(this.modelShape) && this.meshGenerator)jellyCell(out,i,color,this.meshGenerator,.465,this.modelShape);
      else (this.modelShape==='text'?bracketCell:this.modelShape==='gameboy'?gameboyCell:scaledBalloon)(out, xyz(i), 0.465, color,cell.piece<0?'bomb':'loose');
      if (animation?.kind === "turn") rotateCell(out, start, i, animation.move, animation.t);
    });
    this.upload(this.solid, new Float32Array(out));
    this.invalidate();
    this.onFrame?.(cells, animation);
  }
  prepareMotion(move) {
    if(this.geometry)return this.geometry.prepare(move);
    const [,axis,layer,side]=CubeStack.moves[move%15];
    const mode=layer==='wide'?(side===0?3:4):layer,key=axis*5+mode;
    if(this.motionPartitions.has(key))return;
    const moving=i=>mode<3?i===mode:i!==(mode===3?2:0);
    const visible=this.motionFragments.map((mesh,cell)=>exposedFragment(mesh,cell,(a,sign)=>{
      const neighbor=neighborCell(cell,a,sign);
      return neighbor<0 || (this.motionRetained&&!this.motionRetained.joined(cell,a,sign)) || moving(CubeStack.xyz(cell)[axis])!==moving(CubeStack.xyz(neighbor)[axis]);
    }));
    for(let slice=0;slice<3;slice++)this.upload(this.explorationLayers[key*3+slice],joinMeshes(visible.filter((_,i)=>CubeStack.xyz(i)[axis]===slice)));
    this.motionPartitions.add(key);
  }
  // A generated destination is the undo/reset floor, without recutting retained shapes.
  get cells(){return this.session?.cells;}
  get history(){return this.session.history;}
  get initial(){return this.session.initial;}
  get checkpointCells(){return this.session.checkpointCells;}
  get turnCache(){return this.session.turnCache;}
  checkpoint(){this.session.checkpoint();this.changed();}
  rebaseInitial(){this.session.rebaseInitial();}
  mapCells(transform){this.session.mapCells(transform);}
  changed(save=true) {
    if (this.undoButton) this.undoButton.disabled = !this.history.length;
    this.status.textContent = `${this.session.turnCount} turns`;
    this.explode?.refresh();
    this.onChange(this);
    if(save)this.onCommit?.();
    this.geometry?.refreshStatus();
  }
  async animate(ms, fn) {
    const generation = this.generation;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fn(1);
      return;
    }
    const start = performance.now();
    await new Promise((resolve) => {
      const frame = (now) => {
        if (generation !== this.generation) {
          resolve();
          return;
        }
        const t = this.isVisible() ? Math.min(1, (now - start) / ms) : 1;
        fn(t);
        this.invalidate();
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  play(move, start = 0) {
    if (this.orbitOnly) return;
    return this.explode?.enabled ? this.explode.turn(move,start) : this.performTurn(move, start);
  }
  async performTurn(move, start = 0, duration = this.playbackMs || 180) {
    if (this.busy || !this.cells.length) return;
    this.busy = true;
    this.onAvailabilityChange(this);
    const generation = this.generation, from = this.cells;
    try {
      if(this.geometry){
        if(!await this.geometry.ready()||generation!==this.generation)return;
        if(!await this.prepareMotion(move)||generation!==this.generation)return;
      }
      await this.animate(duration*(1-start),t=>this.setState(from,{kind:'turn',move,t:start+(1-start)*t}));
      if(generation!==this.generation)return;
      // Keep displaying the completed turn until the worker uploads its destination.
      this.session.commit(move);
      this.onCommit?.();
      if(this.geometry)this.completedTurn={key:this.geometry.readyKey,cells:from,destination:this.cells,frame:{kind:'turn',move,t:1}};
      this.setState(this.cells);
      if(this.geometry && await this.geometry.ready() && generation===this.generation)this.completedTurn=null;
      if(generation!==this.generation)return;
      this.busy=false;
      this.changed(false);
      return true;
    } finally {if(generation===this.generation){this.busy=false;this.onAvailabilityChange(this);}}
  }
  undo() {
    if (this.orbitOnly || this.busy || this.geometry?.pending) return;
    if(this.explode?.undo())return;
    if(!this.history.length)return;
    this.session.undo();
    this.setState(this.cells);
    this.changed();
  }
  reset() {
    if (!this.orbitOnly && !this.busy && !this.geometry?.pending && this.checkpointCells) {
      this.explode?.loaded();this.session.reset();this.setState(this.cells);this.changed();
    }
  }
  isVisible() {
    return !this.paused && !this.destroyed && !document.hidden && !document.getElementById("explorerPage")?.hidden;
  }
  setPaused(value) {
    if(this.paused===value)return;
    this.paused=value;
    if(value){
      this.cancelDrag?.();
      this.explode?.closeMenu();
      if(this.pendingFrame)globalThis.cancelAnimationFrame?.(this.pendingFrame);
      if(this.shaderFrame)globalThis.cancelAnimationFrame?.(this.shaderFrame);
      this.pendingFrame=this.shaderFrame=0;
      this.geometry?.suspend();
    }else{
      this.geometry?.resume();
      this.invalidate();
    }
  }
  invalidate() {
    if (!this.isVisible()) return;
    if (this.pendingFrame) return;
    this.pendingFrame = requestAnimationFrame(() => {
      this.pendingFrame = 0;
      this.draw();
    });
  }
  draw() {
    const viewId=appearanceViewFor(this.displayId);
    if(viewId&&!this._appearanceScope&&hasViewAppearance(viewId))return withViewAppearance(viewId,this,config=>{this._appearanceScope=true;try{this.applyAppearance(config);return this.draw();}finally{this._appearanceScope=false;}});
    if (this.contextLost || this.gl.isContextLost?.()) return;
    if (!this.isVisible()) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const gl = this.gl,
      dpr = quality.pixelRatio,
      w = Math.round(rect.width * dpr),
      h = Math.round(rect.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    // A separate control row already accounts for the HUD in the canvas height.
    const reserved = this.separateControls ? 16 : 120;
    this.unit = (this.zoomScale||1)*Math.max(8, Math.min(rect.width - 32, rect.height - reserved) / (this.fitScale || 6.0));
    if(this.explode?.enabled)this.unit=this.explode.unit(rect);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.selectMaterials();
    gl.useProgram(this.program);
    gl.uniform1f(this.uniforms.cameraDistance,this.perspective ? CAMERA_DISTANCE : 0);
    gl.uniformMatrix3fv(this.uniforms.orientation, false, this.orientation);
    gl.uniform2f(
      this.uniforms.scale,
      (2 * this.unit) / rect.width,
      (2 * this.unit) / rect.height,
    );
    gl.disable(gl.CULL_FACE);
    let packets=[{id:'packing',target:this.solid,type:gl.TRIANGLES,opacity:this.opacity,unlit:false,breathe:1}];
    const geometry=this.geometry;
    const ready=!geometry || (!geometry.error && geometry.readyKey===geometry.base.key);
    const completed=this.completedTurn;
    const held=!ready && completed && completed.destination===this.cells && completed.key===geometry.readyKey ? completed : null;
    if(ready)this.completedTurn=null;
    const frame=held?.frame || (ready?this.currentAnimation:null);
    if((this.familyExploration||this.connected) && frame?.kind==='turn' && frame.t>0 && (!geometry || this.motionPartitions?.has(partitionKey(frame.move)))) {
      const {move,t}=frame,[,axis,layer,side]=CubeStack.moves[move%15];
      const rotation=turnTransform(move,t);
      packets=[0,1,2].map(i=>({id:'packing',target:this.explorationLayers[(axis*5+(layer==='wide'?(side===0?3:4):layer))*3+i],type:gl.TRIANGLES,
        opacity:this.opacity,unlit:false,breathe:1,rotation:(layer==='wide'?i!==2-side:i===layer)?rotation:undefined}));
    }
    if(this.familyExploration||this.connected)for(let cell=0;cell<27;cell++) {
      const target=this.fixedSolidBuffers?.[cell];if(!target?.count)continue;
      const animation=frame;
      packets.push({id:'packing',wireCell:cell,target,type:gl.TRIANGLES,opacity:this.opacity,unlit:false,breathe:1,lightingClass:'Solids',fixedShape:!!visualSettings.solidFixed,
        rotation:animation?.kind==='turn' && movedCell(cell,animation.move)?turnTransform(animation.move,animation.t):undefined});
    }
    if(this.explode?.enabled){
      this.explode.draw(packets,rect,held?.cells||this.cells,frame);
      renderPackets.call(this,packets,{customLayers:false,layerOrder:[]});
      return;
    }
    if(controlSettings.showArrows && !this.orbitOnly)this.layoutArrows?.(rect.width,rect.height,this.unit,p=>this.project(p));
    const feedback=new Uint32Array(300);
    for(let i=0;i<27;i++)if(this.cells[i])feedback[S.ACTIVE]|=1<<i;
    if(!this.busy && !this.geometry?.pending && !this.geometry?.error && !this.orbitOnly && !this.currentAnimation && !this.orbitDragging && (this.hover || controlSettings.showArrows))sceneDecorations.call(this,(id,target,type,opacity,unlit)=>packets.push({id,target,type,opacity,unlit,breathe:1}),this.unit,{
      moveLabels:NOTATION,hideLabels:true,state:feedback,busy:this.busy || this.orbitOnly,attachedNodes:this.orbitOnly?[]:this.attachedNodes,
      getControl:id=>({checked:id==='placementGlow'?false:!!controlSettings[id]}),
    });
    renderPackets.call(
      this,
      packets, /* retained cell fragments, moved entirely by GPU uniforms */
      { customLayers: false, layerOrder: [] },
    );
  }
  destroy() {
    this.destroyed=true;
    this.cancelDrag?.();
    this.explode?.destroy?.();
    if(this.shaderFrame)cancelAnimationFrame(this.shaderFrame);
    this.geometry?.dispose();
    this.orbitController?.dispose();
    this.stopOrbitToggle?.();
    this.stopControls?.();
    this.stopViewAppearance?.();
    unregisterRenderer(this);
    this.generation++;
    this.observer.disconnect();
    if (this.pendingFrame) cancelAnimationFrame(this.pendingFrame);
    for (const value of this.buffers) {
      this.gl.deleteBuffer(value.buffer);this.gl.deleteBuffer(value.coverageBuffer);
      this.gl.deleteVertexArray(value.vao);
    }
    this.buffers.clear();
    this.outlineMask?.destroy();
    this.asciiPass?.destroy();
    this.ditherPass?.destroy();
    this.viewEffectsPass?.destroy();
    this.disposePrograms();
    this.host.replaceChildren();
  }
}

function scaledBalloon(out,p,h,color){balloon(out,p,h*cubieScale(),color);}
