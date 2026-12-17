import {explorerPreferences} from '../ui/explorer-preferences.js';
import {axisAngle,matrix,multiply,quaternion} from '../input/orbit-math.js';
import {demoNeighbor,routeTo} from './explode/constraints.js';
import {pieceMasks,shape} from './explode/model.js';
import {installExplode} from './explode/controller.js';
import {captureFamilyModel,downloadModel} from './model-export.js';
import {createFamilySession} from './family-session.js';
import {createWorkerTask} from '../workers/task.js';
import {detectPieces} from './family-exploration.js';
import {detectedColor} from './family-colors.js';
import {displayIndex,practicePair} from './model.js';
import {assemblyUsesSolids} from '../render/assembly.js';
import {displaySettings} from '../ui/display-settings.js';
import {captureCube,encodeCells,reference} from './checkpoint.js';
const inverse=Array.from({length:27},(_,i)=>Array.from({length:27},(_,j)=>j).find(j=>displayIndex(j)===i));
const recolor=(cells,reference)=>{
  const byId=new Map(reference.filter(c=>c?.piece>=0).map(c=>[c.piece,c.color]));
  return cells.map(c=>!c||c.piece<0?c:Object.defineProperties({}, {...Object.getOwnPropertyDescriptors(c),color:{value:byId.get(c.piece)||c.color,writable:true,enumerable:true,configurable:true}}));
};
// Capture the visible orientation and physical IDs, rather than the catalogue's orientation.
export function packingFromCells(cells){
  const masks=Array(6).fill(0),cellColors=Array(27);let extras=0;
  cells.forEach((c,i)=>{const j=inverse[i];cellColors[j]=c.color;if(c.piece>=0)masks[c.piece]|=1<<j;else extras|=1<<j;});
  return {masks,extras,cellColors};
}
export function createSpatialFamilyExplorer({$,get,getSelected,data}) {
  let view,source,family,lookupGeneration=0,matched=null,locked=null,run=0,busy=false;
  const pathJob=createWorkerTask({
    createWorker:()=>typeof Worker==='undefined'?null:new Worker(new URL('./practice-worker.js',import.meta.url),{type:'module'}),
    runFallback:({source,target})=>import('./practice-path.js').then(m=>m.planPracticePath(source,target)),
    errorMessage:'Could not construct the family path',
  });
  const session=createFamilySession({
    lookup:(family,masks)=>data.lookup(family,masks),filters:()=>data.filters?.(),
    constructPath:(source,target)=>pathJob.run({source,target}),
  });
  function remember(records) {
    if(!session.remember(records))return;
    const {count,recent}=session.ledger;
    $('familyLedgerStatus').textContent=`${count} distinct packings encountered — showing the latest ${recent.length}`;
    $('familyPackingLedger').replaceChildren(...recent.reverse().map(p=>{
      const row=document.createElement('li');row.textContent=`${p.dataset} · Line ${p.lineNumber} · Family ${p.familyId} · ${p.identities.join('')}`;return row;
    }));
  }
  const lookup=masks=>session.lookup(family,masks);
  const path=(source,target)=>session.path(source,target);
  const button=$('familyLockShapes'),colorButton=$('familyLockColors');
  const demo=$('familyDemo');
  function spinCamera(token){
    let last=performance.now();
    function frame(now){
      if(token!==run || !view.demoPlaying || !view.isVisible())return;
      const angle=explorerPreferences.values.familyDemoSpin*Math.min(100,Math.max(0,now-last))*Math.PI/180000;
      last=now;
      if(angle && !view.orbitDragging){
        view.orientation=matrix(multiply(axisAngle([0,1,0],angle),quaternion(view.orientation)));
        view.invalidate();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function syncButton(){
    demo.textContent=view?.demoPlaying?'Stop demo':'Demo';
    demo.setAttribute('aria-pressed',String(!!view?.demoPlaying));
    demo.disabled=!view?.demoPlaying && (!view || busy || view.busy || view.explode?.working || !!view.geometry?.error);
    for(const [control,mode,label] of [[button,'shapes','Shapes'],[colorButton,'colors','Colors']]){
      const active=!!locked?.[mode];
      control.disabled=!active&&(busy||!!view?.busy||!!view?.geometry?.pending||!!view?.geometry?.error||(!matched&&(!locked||mode==='shapes')));
      control.textContent=active?`Unlock ${label}`:`Lock ${label}`;
      control.setAttribute('aria-pressed',String(active));
      control.title=active?`Starter line ${locked.record.lineNumber}; navigation stays in family ${family}.`:mode==='colors'?'Keep current piece colors. Can be combined with Lock shapes.':'Keep current cut shapes. Can be combined with Lock colors.';
    }
  }
  function cancel(){run++;pathJob.cancel();busy=false;if(view){const demoWasPlaying=view.demoPlaying;view.demoPlaying=false;view.generation++;view.busy=false;view.orbitOnly=false;view.playbackMs=null;if(demoWasPlaying){view.setState(view.cells);view.explode.refresh();}}syncButton();}
  let resetRecord;
  function renderTitle(pending='None'){
    const label=p=>`Family ${p.familyId} · Line ${p.lineNumber}`;
    $('familyExploreTitle').textContent=`Reset: ${resetRecord?label(resetRecord):'Unlisted packing'}   |   Detected: ${matched?label(matched):pending}`;
  }
  async function changed(cube) {
    const token=++lookupGeneration,group=detectPieces(cube.cells,cube.detectionFilters),count=group.filter(p=>p.letter).length;
    matched=null;
    renderTitle(count===6?'Checking…':'None');
    syncButton();
    const host=$('familyExploreMatches');
    if(!busy){
      $('familyExploreProgress').textContent=`${count}/6 tetracubes${count===6?' - Checking packing.':''}`;
      $('familyExploreLetters').textContent=group.map(p=>`Piece ${p.id+1}: ${p.letter||'separated'}`).join(' · ');
      host.replaceChildren();
    }
    if(count!==6)return;
    const masks=group.map(p=>inverse.reduce((m,j,i)=>m|((p.mask&(1<<i))?1<<j:0),0));
    try {
      const matches=await lookup(masks);remember(matches);if(token!==lookupGeneration)return;
      matched=matches.find(p=>p.lineNumber===resetRecord?.lineNumber && p.dataset===resetRecord?.dataset)||matches[0]||null;
      renderTitle();syncButton();
      if(busy)return;
      $('familyExploreProgress').textContent=matches.length?'6/6 tetracubes - Packing found':'6/6 tetracubes - Not listed in this family';
      for(const p of matches) {
        const row=document.createElement('p'),code=document.createElement('code');
        row.textContent=`${p.dataset} · Line ${p.lineNumber} · Family ${p.familyId} · ${p.identities.join('')} · Score ${p.score}`;
        code.textContent=p.code;host.append(row,code);
      }
    }catch(e){if(token===lookupGeneration){renderTitle('Lookup unavailable');if(!busy)$('familyExploreProgress').textContent=e.message;}}
  }
  function capture(){
    if(!source||!view?.cells.length||view.explode.working)return;
    const explode=view.explode.snapshot();
    return {
      source:reference(source),reset:reference(resetRecord),cube:captureCube(view,explode),explode,
      locked:locked&&{shapes:locked.shapes,colors:locked.colors,record:reference(locked.record),cells:encodeCells(locked.cells)},
    };
  }
  async function load(p,restored) {
    if(!p)return;
    if(locked&&p.familyId!==family)throw Error(`Unlock ${[locked.shapes?'shapes':null,locked.colors?'colors':null].filter(Boolean).join(' and ')} to leave family ${family}.`);
    cancel();++lookupGeneration;source=p;family=p.familyId;remember([p]);
    view=get('familyExploreCube',{onChange:changed,onAvailabilityChange:syncButton,leadingControls:[button,colorButton,$('familyFacemaps'),$('familyExplode'),demo]});view.familyExploration=true;
    view.explode ??= installExplode(view,$('familyExplode'));
    const shown=data.presentation(p);
    if(restored){
      resetRecord=restored.reset;
      locked=restored.locked;
      if(locked){
        locked.packing=packingFromCells(locked.cells);
        applyLockAssembly();
      }else view.fixedPieceColors=shown.fixed;
      view.setCells(null,{restored:restored.cube,explode:restored.explode});
      return;
    }
    if(!locked){resetRecord=p;view.fixedPieceColors=shown.fixed;view.setCells(shown.cells);return;}
    const token=run;
    busy=true;view.orbitOnly=true;syncButton();
    try{
      const pair=practicePair(locked.packing,shown.packing,{targetColors:!locked.colors});
      if(!pair.compatible)throw Error('No compatible physical-piece mapping for this packing.');
      view.fixedPieceColors=true;
      // Always replay from the captured starter; preserve the enabled shape and color locks.
      resetRecord=locked.record;
      view.setCells(recolor(locked.cells,pair.right));
      $('familyExploreProgress').textContent='Finding and verifying a family path…';
      const moves=await path(pair.left.map(c=>c.piece),pair.right.map(c=>c.piece));
      if(token!==run)return;
      view.playbackMs=45;
      for(let i=0;i<moves.length;i++){
        if(token!==run)return;
        $('familyExploreProgress').textContent=`Family path: ${i+1} / ${moves.length} turns`;
        view.orbitOnly=false;const step=view.performTurn(moves[i]);view.orbitOnly=true;await step;
      }
    }catch(e){if(token===run)$('familyExploreProgress').textContent=e.message;throw e;}
    finally{if(token===run){busy=false;view.orbitOnly=false;view.playbackMs=null;syncButton();}}
    if(token===run){resetRecord=p;view.checkpoint();await changed(view);}
  }
  function refreshColors() {
    if(!view||!source)return;
    if(locked?.colors){view.fixedPieceColors=true;view.setState(view.cells,view.currentAnimation);return;}
    const shown=data.presentation(source),reference=locked?practicePair(locked.packing,shown.packing,{targetColors:true}).right:shown.cells;
    view.fixedPieceColors=locked?true:shown.fixed;
    view.mapCells(cells=>recolor(cells,reference));
    view.setState(view.cells,view.currentAnimation);
  }
  function unlock(){cancel();locked=null;if(view){view.lockedAssembly=null;view.assembly=displaySettings.familyPieces;view.individualPieces=view.assembly==='cubies';view.explorationSolids=assemblyUsesSolids(view.assembly);view.setState(view.cells);}data.lockFamily?.(null);refreshColors();if(view){changed(view);view.onCommit?.();}}
  function stopDemo() {
    if (view?.demoPlaying) { cancel(); view.changed(); }
  }
  async function playDemo(){
    if(view.demoPlaying) return stopDemo();
    if(busy||view.busy||view.explode.working)return;
    if(locked)unlock();
    view.explode.loaded();
    view.onCommit?.();
    const token=++run;
    ++lookupGeneration;
    busy=true;view.demoPlaying=true;view.orbitOnly=true;
    spinCamera(token);syncButton();view.explode.refresh();
    let message;
    try{
      while(token===run && view.isVisible()){
        const {target,order}=demoNeighbor(pieceMasks(view.cells));
        if(!target){message='Demo finished: no neighboring packing shares a piece.';break;}
        const built=Array(6).fill(0);
        for(const [step,i] of order.entries()){
          built[i]=target[i];
          const moves=routeTo(pieceMasks(view.cells),built);
          $('familyExploreProgress').textContent='Demo · Set '+(i+1)+' · '+shape(target[i])+' · '+(step+1)+'/6';
          for(const move of moves){
            if(token!==run || !view.isVisible())return;
            if(!await view.performTurn(move,0,explorerPreferences.values.familyDemoSpeed))return;
          }
          if(token!==run)return;
          if(step===5)$('familyExploreProgress').textContent='Demo · Complete packing · 6/6';
          await new Promise(resolve=>setTimeout(resolve,step===5?1000:180));
          if(token!==run || !view.isVisible())return;
        }
        // Bound the undo history of a continuously running tour at packing boundaries.
        const records=await lookup(packingFromCells(view.cells).masks);
        if(token!==run)return;
        resetRecord=records[0]||null;
        view.checkpoint();
      }
    }catch(error){message='Demo stopped: '+error.message;}
    finally{
      if(token===run){
        cancel();await changed(view);
        if(message && run===token+1)$('familyExploreProgress').textContent=message;
      }
    }
  }
  demo.onclick=playDemo;
  function applyLockAssembly(){
    view.lockedAssembly=locked.shapes?'retained':'whole';view.assembly=view.lockedAssembly;
    view.individualPieces=false;view.explorationSolids=false;view.fixedPieceColors=true;
  }
  async function lock(mode){
    if(view?.explode.working)return;
    if(locked?.[mode]){
      if(!locked[mode==='shapes'?'colors':'shapes']){unlock();return;}
      cancel();locked[mode]=false;applyLockAssembly();refreshColors();syncButton();view.onCommit?.();return;
    }
    if(busy||view?.busy||view?.geometry?.pending||view?.geometry?.error)return;
    if(locked&&mode==='colors'){
      // Preserve shape provenance and history when adding the color lock.
      locked.colors=true;locked.cells=recolor(locked.cells,view.cells);
      locked.packing=packingFromCells(locked.cells);syncButton();view.onCommit?.();return;
    }
    if(!matched||!view||view.busy)return;
    // Capture what is actually visible, including canonical recoloring after manual turns.
    const detected=new Map(detectPieces(view.cells,view.detectionFilters).map(p=>[p.id,p.letter]));
    const cells=recolor(view.cells,view.cells.map(c=>c.piece<0||view.fixedPieceColors?c:{...c,color:detectedColor(detected.get(c.piece),c.color)}));
    // Rebase retained fragments at the captured pose, including the existing undo floor.
    const origins=new Map(cells.map((c,i)=>[c.assemblyOrigin,i]));
    const rebase=state=>state.map(c=>Object.defineProperties({}, {...Object.getOwnPropertyDescriptors(c),assemblyOrigin:{value:origins.get(c.assemblyOrigin),enumerable:false,writable:true,configurable:true}}));
    view.mapCells(state=>rebase(recolor(state,cells)));
    locked={shapes:mode==='shapes',colors:mode==='colors'||!!locked?.colors,record:matched,cells:view.cells,packing:packingFromCells(view.cells)};
    source=matched;
    applyLockAssembly();view.rebaseInitial();view.retainedSource=null;view.setState(view.cells);
    view.onCommit?.();
    const token=run;
    await data.selectionChanged?.(source);
    if(!locked||token!==run)return;
    await data.lockFamily?.(family);syncButton();
  };
  async function exportModel(root){
    const input=id=>root.getElementById(id);
    const status=input('familyExportStatus');
    try{
      if(busy||!source)throw Error('Wait for a family cube to finish loading or playing.');
      const layout=input('familyExportLayout').value;
      const filename='family-'+family+'-line-'+source.lineNumber+(layout==='print'?'-print-layout':'')+'.glb';
      const bytes=await captureFamilyModel(view,{sizeMm:Number(input('familyExportSize').value),layout,gapMm:Number(input('familyExportGap').value),familyId:family,lineNumber:source.lineNumber});
      downloadModel(bytes,filename);status.textContent='Downloaded '+filename;
    }catch(error){status.textContent=error.message;}
  };
  button.onclick=()=>lock('shapes');
  colorButton.onclick=()=>lock('colors');
  function enter(restored){
    if(restored)return load(restored.source,restored);
    if(!source||source.lineNumber!==getSelected()?.lineNumber)return load(getSelected());
  }
  function pause(){
    if(!view)return;
    const interrupted=busy||view.busy||view.explode.working||view.demoPlaying;
    cancel();
    if(interrupted)view.interruptTurn();
  }
  syncButton();
  return {exportModel,enter,load,refreshColors,stopDemo,pause,capture,
    get source(){return source;},get pinned(){return locked?family:null;},
    leave(){if(data.sessions)pause();else if(locked)unlock();else cancel();}};
}
