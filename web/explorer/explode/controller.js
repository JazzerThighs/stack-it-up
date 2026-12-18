import {createSetPicker} from './set-picker.js';
import {sliceCandidates} from '../../input/drag.js';
import {pointerRay} from '../../render/camera.js';
import {controlSettings} from '../../input/control-settings.js';
import {visualSettings} from '../../render/visual-settings.js';
import {surfaceGrid} from '../../render/geometry.js';
import {movedCell, turnTransform} from '../../render/transforms.js';
import {detectedColor} from '../family-colors.js';
import {PALETTE, turn} from '../model.js';
import {centerRotation, completions, faceCenter, outerOwners, repack, restoreShapes, routeTo, setFaces} from './constraints.js';
import {inventory, notation, pieceMasks, shape, slots} from './model.js';
import {atCube, sceneCenters, menuAnchor, pickScene, sceneOrientation, sceneScale} from './scene.js';

import {getViewAppearance,hasViewAppearance} from '../../ui/view-appearance.js';

export function installExplode(view, toggle) {
  let enabled=false, active=null, owners=[], analysis, masks=[], savedPose;
  const locks=Array(6).fill(false), actions=[], menus=[], meshes=[], outerMeshes=[], outerFixed=[];
  let layer, notice, hiddenAt, picker, compact=false;

  let centers,spacing,corners,outerScale=1;
  function fitScene(rect) {
    const family=getViewAppearance('family');
    const value=family.explodeSpacing;
    const scale=hasViewAppearance('familyOuter')?getViewAppearance('familyOuter').size/family.size:1;
    if(value!==spacing || scale!==outerScale){
      outerScale=scale;
      spacing=value;
      centers=sceneCenters(spacing);
      corners=[];
      for(const center of centers)for(const x of [-1.5,1.5])for(const y of [-1.5,1.5])for(const z of [-1.5,1.5])
        corners.push(atCube(center,[x,y,z],center===centers[0]?1:scale));
    }
    let width=0,height=0;
    for(const corner of corners){
      const [x,y]=view.project(corner);
      width=Math.max(width,Math.abs(x));
      height=Math.max(height,Math.abs(y));
    }
    return (view.zoomScale||1)*Math.max(1,Math.min((rect.width-16)/(2*width),(rect.height-16)/(2*height)));
  }
  function loaded(state) {
    picker?.close();
    active=null;
    hiddenAt=null;
    locks.fill(false);
    actions.length=0;
    owners=outerOwners(pieceMasks(view.initial));
    if(!state)return;
    owners=state.owners.slice();
    locks.splice(0,6,...state.locks);
    actions.push(...state.actions);
    hiddenAt=view.cells;
    if(state.enabled||state.folded.length){
      if(!layer)mount();
      state.folded.forEach((value,i)=>{menus[i].folded=value;});
      setEnabled(state.enabled,state);
    }
  }
  function snapshot(){
    const keep=enabled||hiddenAt===view.cells;
    return {enabled,owners:owners.slice(),folded:menus.map(m=>m.folded),savedPose:enabled?savedPose:null,
      locks:keep?locks.slice():Array(6).fill(false),actions:keep?actions.slice():[]};
  }
  function mount() {
    layer=document.createElement('div');
    layer.className='explode-layer';
    notice=document.createElement('output');
    notice.className='explode-notice';
    layer.append(notice);
    for(const [slot,face] of slots.entries()){
      const panel=document.createElement('div'), tab=document.createElement('button');
      const commands=document.createElement('select');
      panel.className='explode-menu';
      panel.append(tab,commands);
      layer.append(panel);
      const menu={panel,tab,commands,folded:matchMedia('(max-width:760px)').matches};
      menus.push(menu);
      tab.onclick=()=>{
        if(compact){picker.show(owners[slot]);return;}
        menu.folded=!menu.folded;
        refreshMenus();view.invalidate();view.onCommit?.();
      };
      commands.onchange=()=>{
        const value=commands.value;
        commands.selectedIndex=0;
        execute(owners[slot],value);
      };
      commands.setAttribute('aria-label',face+' outer cube actions');
    }
    view.host.append(layer);
    picker=createSetPicker(view.host,toggle,i=>({
      mask:masks[i],lock:locks[i],commands:menus[owners.indexOf(i)].commands,
      completion:notice.textContent,
    }),execute);
    const grid=[];surfaceGrid(grid);view.upload(view.grid,new Float32Array(grid));
  }
  function labelMenu(slot) {
    const {tab,commands,folded}=menus[slot];
    const i=owners[slot], letter=shape(masks[i]);
    tab.textContent=compact?String(i+1):(folded?'+ ':'− ')+'Set '+(i+1)+(folded?'':' · '+(locks[i]?'Locked '+locks[i]:letter||'Split'));
    tab.title=(compact?'Open':folded?'Expand':'Minimize')+' '+slots[slot]+' menu · '+inventory(masks[i]);
    tab.setAttribute('aria-label',compact?'Set '+(i+1)+' actions':tab.textContent);
    tab.setAttribute('aria-haspopup',compact?'dialog':'false');
    if(compact)tab.removeAttribute('aria-expanded');
    else tab.setAttribute('aria-expanded',String(!folded));
    commands.hidden=compact||folded;
  }
  function refreshMenus() {
    for(const [slot,{panel,commands}] of menus.entries()){
      const i=owners[slot], letter=shape(masks[i]);
      labelMenu(slot);
      commands.disabled=!!active||view.orbitOnly||view.demoPlaying;
      commands.replaceChildren(new Option('Piece actions',''));
      if(view.demoPlaying)continue;
      const add=(label,value,disabled=false)=>{const option=new Option(label,value);option.disabled=disabled;commands.add(option);};
      add(locks[i]?'Unlock shape':'Lock current shape','lock',!locks[i]&&!letter);
      add('Next placement','next',!letter);
      if(!locks[i])for(const letter of analysis.options[i].keys()){
        add('Place '+letter+(analysis.fits[i].has(letter)?' · fits':' · semi-packing'),'shape:'+letter);
      }
      for(const face of setFaces(masks[i]))add('Pivot '+notation(face),'pivot:'+face);
      add('Play complete packing','finish',!analysis.witness);
      add('Undo packer action','undo',!actions.length);
      panel.title='Fits in a complete packing: '+([...analysis.fits[i]].join(', ')||'none');
    }
  }
  function refresh() {
    if(!enabled||active)return;
    masks=pieceMasks(view.cells);
    if(view.demoPlaying){refreshMenus();notice.textContent='';picker.update(false);return;}
    analysis=completions(masks,locks);
    refreshMenus();
    notice.textContent=analysis.footprints?'Complete packing fits these placements.':analysis.witness?'Complete packing fits if locked shapes move.':'Semi-packing only.';
    picker.update(true);
  }
  function undo() {
    if(!enabled||active||!actions.length)return false;
    const action=actions.at(-1);
    if(view.session.turnCount!==action.end)return false;
    actions.pop();
    while(view.session.turnCount>action.start)view.session.undo();
    locks.splice(0,6,...action.locks);
    view.setState(view.cells);view.changed();
    return true;
  }
  function cancel(){
    if(!active)return;
    while(view.session.turnCount>active.start)view.session.undo();
    active=null;
  }
  async function sequence(moves,start=0,pin) {
    const token={start:view.session.turnCount,locks:[...locks]}, generation=view.generation;
    active=token;
    let complete=false;
    refreshMenus();
    try {
      for(const move of moves){
        const duration=(moves.length>8?65:180)/controlSettings.turnAnimationSpeed;
        if(!await view.performTurn(move,start,duration)||generation!==view.generation||active!==token)return false;
        start=0;
      }
      if(pin)locks[pin.i]=pin.letter;
      actions.push({...token,end:view.session.turnCount});
      complete=true;
      return true;
    } finally {
      if(active===token){
        if(complete){active=null;view.onCommit?.();}
        else {cancel();view.setState(view.cells);view.changed();}
        view.onAvailabilityChange(view);
        refresh();
        view.invalidate();
      }
    }
  }
  function turnPiece(move,start=0) {
    if(active||view.busy||view.orbitOnly)return;
    try {
      const i=move%15<6?view.cells[faceCenter(move%15)]?.piece:-1;
      if(move%15<6&&i>=0&&shape(masks[i])){
        const plan=centerRotation(masks,locks,move);
        if(plan)return sequence(plan.route,plan.route[0]===move?start:0);
        notice.textContent='No rotation fits the other locked shapes.';
      }else{
        const after=pieceMasks(turn(view.cells,move));
        const target=restoreShapes(after,locks);
        if(target)return sequence([move,...routeTo(after,target)],start);
        notice.textContent='This turn cannot restore the locked shapes.';
      }
    }catch(error){notice.textContent=error.message;}
    view.setState(view.cells);
  }
  function execute(i,value) {
    if(active||view.busy||view.orbitOnly)return;
    try {
      if(value==='undo')return undo();
      if(value==='lock')return sequence([],0,{i,letter:locks[i]?false:shape(masks[i])});
      if(value.startsWith('pivot:'))return turnPiece(Number(value.slice(6)));
      const letter=value.startsWith('shape:')?value.slice(6):null;
      const target=letter?analysis.options[i].get(letter):value==='finish'?analysis.witness:repack(masks,locks,i);
      if(target)return sequence(routeTo(masks,target),0,letter?{i,letter}:null);
      notice.textContent='No other placement fits the locked shapes.';
    }catch(error){notice.textContent=error.message;}
  }

  function setEnabled(value,restored){
    enabled=value;
    toggle.setAttribute('aria-pressed',String(enabled));
    if(!layer)mount();
    layer.hidden=!enabled;
    if(!enabled)picker.update(false);
    view.host.classList.toggle('exploded',enabled);
    if(enabled){
      savedPose=restored?restored.savedPose:view.orientation.slice();
      if(!restored)view.orientation=sceneOrientation.slice();
      view.dragScale=sceneScale;
      view.pickHit=e=>pickScene(pointerRay(view,e),centers,outerScale);
      view.sliceCandidates=(hit,wide)=>sliceCandidates({project:p=>view.project(atCube(hit.center,p,hit.scale))},hit,wide);
      if(hiddenAt!==view.cells)loaded();
    }else{
      hiddenAt=view.cells;
      if(!restored)view.orientation=savedPose;
      view.dragScale=1;
      view.pickHit=null;view.sliceCandidates=null;
    }
  }
  toggle.onclick=()=>{
    if(active||((view.busy||view.orbitOnly)&&!view.demoPlaying))return;
    setEnabled(!enabled);
    refresh();
    view.setState(view.cells);
    view.invalidate();
    view.onCommit?.();
  };
  function draw(packets,rect,cells=view.cells,frame=view.currentAnimation) {
    for(const packet of packets)packet.modelScale=sceneScale;
    const rotation=frame&&turnTransform(frame.move,frame.t);
    view.host.style.setProperty('--explode-tools-height',toggle.parentElement.offsetHeight+'px');
    const small=rect.width<=500 || rect.height<=300;
    if(compact!==small){
      compact=small;
      layer.classList.toggle('numbered',small);
      for(let slot=0;slot<menus.length;slot++)labelMenu(slot);
    }
    layer.style.left=view.canvas.offsetLeft+'px';
    layer.style.top=view.canvas.offsetTop+'px';
    layer.style.width=rect.width+'px';layer.style.height=rect.height+'px';
    const {explodeOuterGrids,explodeMenus,outlineWhole,outlineFragments,outlineExtras}=getViewAppearance('family');
    if((outlineWhole || outlineFragments || outlineExtras) && meshes.length){
      // Broad faces can span cubies. Use the same closed, cell-clipped geometry
      // as the satellites for center outlines, including during layer turns.
      for(const packet of packets)if(packet.id==='packing' && !packet.fixedShape && packet.lightingClass!=='Solids')packet.replaceOutline=true;
      meshes.forEach((target,cell)=>{
        if(target.count)packets.push({id:'packing',type:view.gl.TRIANGLES,target,wireCell:cell,outlineOnly:true,
          opacity:view.opacity,breathe:1,modelScale:sceneScale,rotation:rotation&&movedCell(cell,frame.move)?rotation:undefined});
      });
    }
    const outer=outerMeshes.length && hasViewAppearance('familyOuter')?getViewAppearance('familyOuter'):null;
    const surfaces=outer?outerMeshes:meshes;
    const solids=outer?outerFixed:view.fixedSolidBuffers;
    const positions=pieceMasks(cells);
    for(const [slot,i] of owners.entries()){
      const center=centers[slot+1],{panel,folded}=menus[slot];
      const cell=cells.find(c=>c?.piece===i);
      const key=view.fixedPieceColors?cell.color:detectedColor(shape(positions[i]),cell.color);
      const color=PALETTE[key]||PALETTE.d;
      cells.forEach((c,index)=>{
        if(c?.piece!==i)return;
        const fixed=solids?.[index];
        const packet={id:'packing',appearanceId:outer?'familyOuter':undefined,outlineLayer:'outer:'+slot,wireCell:index,type:view.gl.TRIANGLES,opacity:outer?outer.opacity/100:view.opacity,breathe:1,
          modelScale:sceneScale*outerScale,rotation:rotation&&movedCell(index,frame.move)?rotation:undefined,offset:atCube(center,[0,0,0])};
        if(surfaces[index]?.count)packets.push({...packet,target:surfaces[index]});
        if(fixed?.count)packets.push({...packet,target:fixed,lightingClass:'Solids',fixedShape:!!(outer||visualSettings).solidFixed});
      });
      if(explodeOuterGrids)packets.push({id:'grid',target:view.grid,type:view.gl.LINES,opacity:.35,breathe:1,unlit:true,modelScale:sceneScale*outerScale,offset:atCube(center,[0,0,0])});
      panel.hidden=!explodeMenus || view.demoPlaying;
      if(panel.hidden)continue;
      const [x,y]=view.project(menuAnchor(slot,compact||folded,centers,outerScale));
      const clamp=(n,max)=>Math.max(0,Math.min(n,max));
      panel.style.left=clamp(rect.width/2+x*view.unit-panel.offsetWidth/2,rect.width-panel.offsetWidth)+'px';
      panel.style.top=clamp(rect.height/2-y*view.unit-panel.offsetHeight/2,rect.height-panel.offsetHeight)+'px';
      panel.style.borderColor=color;
    }
  }
  return {get enabled(){return enabled;}, get working(){return !!active;}, loaded,snapshot,cancel,refresh,undo,turn:turnPiece,draw,
    closeMenu:()=>picker?.close(),
    destroy(){picker?.destroy();toggle.onclick=null;},
    resetCamera(){view.orientation=sceneOrientation.slice();},
    uploadOuter(fragments,fixed){
      fragments.forEach((mesh,i)=>view.upload(outerMeshes[i]??=view.buffer(),mesh));
      fixed.forEach((mesh,i)=>view.upload(outerFixed[i]??=view.buffer(),mesh));
    },
    upload(fragments){fragments.forEach((mesh,i)=>view.upload(meshes[i]??=view.buffer(),mesh));},
    unit:fitScene};
}

