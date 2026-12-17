import {bindHostLinks,bindPackingReference} from '../platform/documents.js';
import {bindPrintKit} from './print-kit/menu.js';
import {captureExplorerPrint} from './print-kit/snapshot.js';
import {startupDefaults} from '../ui/startup-defaults.js';
import {controlSettings} from '../input/control-settings.js';
import {createViewController} from './view-controller.js';
import {setSolverTurnTarget} from '../ui/solver-turn-target.js';
import {captureCube,reference} from './checkpoint.js';
import {createPlaybackController} from './playback-controller.js';
import {createWorkerTask} from '../workers/task.js';
import {createLatestRequest} from '../workers/latest-request.js';
import {assemblyUsesSolids} from '../render/assembly.js';
import {displaySettings,initializeDisplayControls,viewPreferences} from '../ui/display-settings.js';
import {jellyStyleKey} from '../render/visual-settings.js';
import {bindControlSettings} from '../input/control-settings.js';
import {solidStyleKey} from '../render/identity-solids.js';
import {visualSettings} from '../render/visual-settings.js';
import {createFamilyExplorer} from "./family-controller.js";

import {subscribePalette} from '../render/palette.js';
import {subscribeVisualSettings} from "../render/visual-settings.js";
import { PackingCube } from "./cube-view.js";
import {
  packingCells,
  parseMoves,
  turn,
  practicePair,
  matchesTarget,
} from "./model.js";


import {createFamilyFacemaps} from './family-facemaps.js';

export function createExplorerViews({
  root = document,
  meshGenerator,
  mapCoordinates,
  data,sharedSettings=false,
}) {
  const $ = id => root.getElementById(id);
  const cubes = new Map();
  const {sessions}=data;
  const destination=sessions?document.getElementById('solverTurnTarget'):null;
  const modeFilters=new Map();
  let changing=false,loadingPair=false,scrambled=false,revision=0,disposed=false,cameraTimer;
  let resume;
  function save(fresh=false){
    if(!sessions||disposed||changing||loadingPair)return;
    const mode=viewController.mode;
    if(mode==='catalog')return;
    clearTimeout(cameraTimer);
    const filters=data.filterSnapshot();
    if(mode==='family'&&familyExplorer.pinned)filters.family=familyExplorer.pinned;
    if(data.checkFilters(filters))modeFilters.set(mode,filters);
    sessions.save(mode,()=>{
      const state=mode==='family'?familyExplorer.capture():captureSolver();
      if(state&&modeFilters.has(mode))return {...state,filters:modeFilters.get(mode)};
    },fresh);
  }
  function saveDestination(){if(viewController.mode==='practice')save();}
  destination?.addEventListener('click',saveDestination);
  let active = !sharedSettings;
  let visibleMode='catalog';
  const visible=id=>active && (id==='familyExploreCube' ? visibleMode==='family' :
    id==='practiceLeft'||id==='practiceRight' ? visibleMode==='practice' : visibleMode==='catalog');
  const familyMaps = createFamilyFacemaps($, mapCoordinates, () => cubes.get('familyExploreCube'));
  function display(view,id){const [pieces,size]=viewPreferences[id]||['practiceTargetPieces','practiceTargetSize'];view.displayId=id;view.assembly=view.lockedAssembly||displaySettings[pieces];view.individualPieces=view.assembly==='cubies';view.explorationSolids=assemblyUsesSolids(view.assembly);view.connected=true;view.detectionFilters=data.filters?.()||{};view.zoomScale=displaySettings[size]/100;}
  initializeDisplayControls(root,key=>{for(const [id,cube]of cubes){display(cube,id);if(key.endsWith('Pieces'))cube.setState(cube.cells,cube.currentAnimation);cube.invalidate();}});
  data.refreshDetection=()=>{for(const cube of cubes.values()){
    if(sessions&&cube.sessionMode&&cube.sessionMode!==viewController.mode)continue;
    cube.detectionFilters=data.filters?.()||{};cube.setState(cube.cells,cube.currentAnimation);cube.onChange?.(cube);
  }};
  let cornerO=jellyStyleKey();
  subscribeVisualSettings(()=>{
    if(cornerO!==jellyStyleKey()){cornerO=jellyStyleKey();for(const cube of cubes.values())cube.setState(cube.cells,cube.currentAnimation);}
    for(const cube of cubes.values()) {
      if(cube.solidStyle!==solidStyleKey()){cube.solidStyle=solidStyleKey();cube.explorationGray=!!visualSettings.solidGray;cube.setState(cube.cells,cube.currentAnimation);}
      cube.invalidate();
    }
  });

  subscribePalette(() => {
    for (const cube of cubes.values()) cube.setState(cube.cells, cube.currentAnimation);
  });
  let selected,
    targetCells,
    playback = 0,
    sourcePacking,
    targetPacking;
  let pairCompatible=false;
  const pairRequests=createLatestRequest();
  const practicePath=createWorkerTask({
    createWorker:()=>typeof Worker==='undefined'?null:new Worker(new URL('./practice-worker.js',import.meta.url),{type:'module'}),
    runFallback:({source,target})=>import('./practice-path.js').then(m=>m.planPracticePath(source,target)),
    errorMessage:'Could not construct the practice path',
  });
  const practicePlayback=createPlaybackController({cancelSearch:()=>practicePath.cancel()});
  function cancelPractice(){
    practicePlayback.cancel();
    const cube=cubes.get('practiceLeft');if(cube){cube.generation++;cube.busy=false;cube.orbitOnly=false;cube.playbackMs=null;cube.setState(cube.cells);}
    $('practiceDemonstrate').textContent='Demonstrate path';
  }
  const get = (id, options = {}) => {
    if (!cubes.has(id)) {
      const view = new PackingCube($(id), options);
      if(sessions&&['familyExploreCube','practiceLeft','practiceRight'].includes(id)){
        view.sessionMode=id==='familyExploreCube'?'family':'practice';
        view.onCommit=()=>{if(view.sessionMode===viewController.mode)save();};
        view.onCamera=()=>{
          clearTimeout(cameraTimer);
          if(!changing&&!loadingPair)cameraTimer=setTimeout(view.onCommit,180);
        };
      }
      view.paused = !visible(id);
      view.fitScale = id==='practiceLeft'||id==='practiceRight'?5.2:6.0;
      view.appearance = startupDefaults.explorer.pieceAppearance;
      view.modelShape = startupDefaults.explorer.modelShape;
      view.perspective = controlSettings.perspectiveCamera;
      view.meshGenerator = meshGenerator;
      view.explorationGray=!!visualSettings.solidGray;
      view.solidStyle=solidStyleKey();
      view.opacity=1-Number(startupDefaults.explorer.targetTransparency)/100;
      display(view,id);
      if (id === 'familyExploreCube') view.onFrame = (...frame) => familyMaps(view, ...frame);
      cubes.set(id, view);
    }
    return cubes.get(id);
  };
  function showCube(id, packing, colors, moves = []) {
    if (id === "scrambledCube") {
      playback++;
      $("playSolution").disabled = false;
    }
    const cube = get(id, { readOnly: id === "solvedCube" });
    cube.opacity=1-Number(startupDefaults.explorer.targetTransparency)/100;
    const cells = packingCells(packing, colors);
    cube.setCells(
      parseMoves(moves).reduce((state, move) => turn(state, move), cells),
    );
  }
  function showPieces(packing, colors) {
    selected = packing;
    if (!$("practiceA").value) $("practiceA").value = packing.lineNumber;
  }
  function hide(id) {
    const cube = cubes.get(id);
    if (cube) {
      cube.destroy();
      cubes.delete(id);
    }
    if (id === "scrambledCube") playback++;

  }
  if(!sharedSettings)bindControlSettings(root,()=>{},{explorer:true});
  $("playSolution").onclick = async () => {
    const cube = cubes.get("scrambledCube");
    if (!cube || cube.busy) return;
    const token = ++playback,
      generation = cube.generation;
    $("playSolution").disabled = true;
    // Reverse the actual current history, then the initial scramble. A reset
    // restores the original scrambled state, so its solution remains valid.
    const undoMoves = cube.history
      .map((h) => h.move)
      .reverse()
      .map((m) => (m + 15) % 30);
    const initialMoves = parseMoves(
      $("scrambleText").textContent.split(/\s+/).filter(Boolean),
    );
    const solution = [
      ...undoMoves,
      ...initialMoves.reverse().map((m) => (m + 15) % 30),
    ];
    cube.orbitOnly = true;
    try {
      for (const move of solution) {
        if (token !== playback || generation !== cube.generation || !cube.isVisible()) break;
        cube.orbitOnly = false;
        const step = cube.play(move);
        cube.orbitOnly = true;
        await step;
      }
    } finally {
      cube.orbitOnly = false;
      if (token === playback) $("playSolution").disabled = false;
    }
  };
  function updatePractice() {
    const cube = cubes.get("practiceLeft");
    if (!cube || !targetCells) return;
    const match = matchesTarget(cube.cells, targetCells);
    $('practiceDemonstrate').disabled=!pairCompatible&&!practicePlayback.busy;
    $('practiceScramble').disabled=practicePlayback.busy||!match;
    $('practiceScramble').title=match?'Scramble the Start cube; keep the Target unchanged.':'Match the target before generating a fresh scramble.';
    $("practiceProgress").textContent = match
      ? "Target matched!"
      : `${cube.session.turnCount} turns · Keep going`;
    $("practiceProgress").classList.toggle("matched", match);
  }
  function captureSolver(){
    const left=cubes.get('practiceLeft'),right=cubes.get('practiceRight');
    if(!sourcePacking||!targetPacking||!left||!right)return;
    return {
      source:reference(sourcePacking),target:reference(targetPacking),
      left:captureCube(left),right:captureCube(right),scrambled,
      tab:$('navigationTarget').value==='target'?'target':'start',
      turnTarget:destination?.getAttribute('aria-pressed')==='true',
    };
  }
  function loadPair(a, b,restored) {
    pairRequests.invalidate();
    if (!a || !b) {
      $("practiceStatus").textContent =
        "Enter two valid source line numbers from the packing database.";
      return;
    }
    cancelPractice();
    sourcePacking = a;
    targetPacking = b;
    const pair = practicePair(data.presentation(a).packing, data.presentation(b).packing);
    pairCompatible=pair.compatible;
    targetCells = pair.right;
    $("practiceA").value = a.lineNumber;
    $("practiceB").value = b.lineNumber;
    const family=a.familyId, same=family!=null&&family===b.familyId;
    $("practiceStatus").textContent = pair.compatible
      ? `Compatible pair${same ? ` · Family ${family}` : ""}. Colors follow physical pieces; their letter shapes may change.`
      : "Comparison only: these packings do not share the same physical piece and center configuration. A turn sequence is not guaranteed.";
    $("practiceLeftTitle").textContent = `Start · line ${a.lineNumber}`;
    $("practiceRightTitle").textContent = `Target · line ${b.lineNumber}`;
    // Publish both endpoints together. A left-only update would pair the new
    // source with the old Target if the app stopped between these calls.
    loadingPair=true;
    try{
      scrambled=!!restored?.scrambled;
      get("practiceLeft", { onChange: updatePractice }).setCells(pair.left,{restored:restored?.left});
      get("practiceRight", { readOnly: true, onChange: cube => { targetCells = cube.cells; updatePractice(); } }).setCells(pair.right,{restored:restored?.right});
      if(restored&&destination)setSolverTurnTarget(destination,restored.turnTarget);
    }finally{loadingPair=false;}
    updatePractice();
    save();
  }
  $("practiceLoad").onsubmit = async e => {
    e.preventDefault();
    const request=pairRequests.begin();
    try {
      const pair=await Promise.all([data.record(+$("practiceA").value),data.record(+$("practiceB").value)]);
      if(!request.isCurrent())return;
      loadPair(...pair);await syncSelection();
    }catch(e){if(request.isCurrent())$('practiceStatus').textContent=e.message;}
  };
  $("practiceRandom").onclick = async () => {
    const request=pairRequests.begin();
    try {
      const pair=await data.randomPair();
      if(!request.isCurrent())return;
      if(pair){loadPair(...pair);await syncSelection();}
      else $('practiceStatus').textContent='No family has two matching packings. Broaden the filters.';
    }catch(e){if(request.isCurrent())$('practiceStatus').textContent=e.message;}
  };
  $("practiceSwap").onclick = async () => {
    if (sourcePacking && targetPacking) {loadPair(targetPacking, sourcePacking);await syncSelection();}
  };
  function finishPractice(cube) {
    cube.orbitOnly=false;cube.playbackMs=null;
    $('practiceDemonstrate').textContent='Demonstrate path';updatePractice();
  }
  function playPracticeMove(cube,move) {
    cube.orbitOnly=false;
    const task=cube.play(move);
    cube.orbitOnly=true;
    return task;
  }
  $('practiceScramble').onclick=async()=>{
    const cube=cubes.get('practiceLeft');if(!cube||cube.busy||cubes.get('practiceRight')?.busy||!matchesTarget(cube.cells,targetCells))return;
    cancelPractice();scrambled=true;cube.setCells(targetCells,{resetView:false});cube.playbackMs=55;
    return practicePlayback.run({
      plan:()=>{let last=-1;return Array.from({length:20},()=>{let move;do{move=Math.floor(Math.random()*30);}while(move%15===last);last=move%15;return move;});},
      play:move=>playPracticeMove(cube,move),
      onError:error=>{$('practiceStatus').textContent=error.message;},
      onFinish:()=>finishPractice(cube),
    });
  };
  $('practiceDemonstrate').onclick=async()=>{
    if(practicePlayback.busy){cancelPractice();updatePractice();return;}
    if(cubes.get('practiceRight')?.busy)return;
    const cube=cubes.get('practiceLeft');if(!cube||cube.busy||!pairCompatible)return;
    return practicePlayback.run({
      prepare:()=>{
        cube.orbitOnly=true;
        $('practiceDemonstrate').textContent='Stop demonstration';$('practiceScramble').disabled=true;
        $('practiceStatus').textContent='Constructing and verifying a legal path...';
        return selectPracticeView('start');
      },
      plan:()=>practicePath.run({source:cube.cells.map(c=>c.piece),target:targetCells.map(c=>c.piece)}),
      onPlan:moves=>{
        $('practiceStatus').textContent=`Verified path: ${moves.length} quarter-turns. Physical piece identities are preserved.`;
        cube.playbackMs=45;
      },
      play:move=>playPracticeMove(cube,move),
      onStep:(step,total)=>{$('practiceProgress').textContent=`Demonstrating ${step} / ${total}`;},
      onError:error=>{$('practiceStatus').textContent=error.message;},
      onFinish:()=>finishPractice(cube),
    });
  };
  const familyExplorer=createFamilyExplorer({$,get,getSelected:()=>selected,data});
  async function syncSelection() {return data.selectionChanged?.($('navigationTarget').value==='target'?targetPacking:sourcePacking);}
  async function selectPracticeView(value,sync=true) {
    $('navigationTarget').value=value;
    $('practicePanel').dataset.active=value;
    $('practiceViewStart').setAttribute('aria-pressed',String(value==='start'));
    $('practiceViewTarget').setAttribute('aria-pressed',String(value==='target'));
    for(const id of ['practiceLeft','practiceRight'])cubes.get(id)?.invalidate();
    save();
    if(sync)await syncSelection();
  }
  $('navigationTarget').onchange=()=>selectPracticeView($('navigationTarget').value);
  $('practiceViewStart').onclick=()=>selectPracticeView('start');
  $('practiceViewTarget').onclick=()=>selectPracticeView('target');
  async function navigate(p) {
    if(viewController.mode==='family')await familyExplorer.load(p);
    else if(viewController.mode==='practice') {
      if($('navigationTarget').value==='target')loadPair(sourcePacking||p,p);
      else loadPair(p,targetPacking||p);
    }
  }
  const viewController=createViewController({
    cancelPractice:()=>{pairRequests.invalidate();if(practicePlayback.busy)cancelPractice();},
    leaveFamily:()=>familyExplorer.leave?.(),
    show:mode=>{
      visibleMode=mode;
      for(const [id,cube] of cubes)cube.setPaused(!visible(id));
      if(!sharedSettings){
        $('familyExploreMode').checked=mode==='family';
        $('practiceMode').checked=mode==='practice';
      }
      const family=mode==='family',practice=mode==='practice';
      $("familyExplorePanel").hidden=!family;
      $("practicePanel").hidden=!practice;
      $("cubeLayout").hidden=family || practice;
      $('packingNavigation').hidden=false;
      $('practiceNavigation').hidden=!practice;
      $('navigationTargetLabel').hidden=!practice;
      $("viewTabs").style.display=family || practice ? "none" : "";
    },
    enterFamily:async()=>{
      const state=resume,p=state?.source||familyExplorer.source;
      if(sessions&&p){
        const filters=state?.filters||modeFilters.get('family');
        await data.restoreSelection(p,filters,state?.locked?p.familyId:familyExplorer.pinned);
        if(viewController.mode!=='family'||disposed)return;
      }
      await familyExplorer.enter(state);
    },
    enterPractice:async()=>{
      const state=resume;
      if(sessions){
        const tab=state?.tab||($('navigationTarget').value==='target'?'target':'start');
        const a=state?.a||sourcePacking||selected,b=state?.b||targetPacking||selected;
        const filters=state?.filters||modeFilters.get('practice')||data.filterSnapshot();
        await data.restoreSelection(tab==='target'?b:a,filters,null);
        if(viewController.mode!=='practice'||disposed)return;
        if(!sourcePacking)loadPair(a,b,state);
        await selectPracticeView(tab,false);
        return;
      }
      if(!sourcePacking){$("practiceA").value=selected?.lineNumber || "";loadPair(selected,selected);}
      await selectPracticeView($('navigationTarget').value==='target'?'target':'start');
    },
    refresh:()=>{for(const cube of cubes.values())cube.invalidate();},
  });
  function capturePrintKit(){
    const mode=viewController.mode;
    let id, title,packing=selected;
    if(mode==='practice'){
      if(practicePlayback.busy)throw Error('Finish Solver playback before exporting.');
      const target=$('navigationTarget').value==='target';
      id=target?'practiceRight':'practiceLeft';
      title=target?'Solver target':'Solver start';
      packing=target?targetPacking:sourcePacking;
    }else if(mode==='family'){
      id='familyExploreCube';title='Family Explorer';
    }else{
      const active=$('cubeLayout').dataset.active;
      id=active==='scrambled'?'scrambledCube':'solvedCube';
      if($('cubeLayout').dataset.views==='0' || !cubes.has(id))throw Error('Show a catalog cube before exporting.');
      title=active==='scrambled'?'Scrambled cube':'Target cube';
    }
    return captureExplorerPrint(cubes.get(id),title+(packing?.lineNumber?' line '+packing.lineNumber:''));
  }
  if(!sharedSettings){
    bindPrintKit(root,capturePrintKit);
    bindHostLinks(root);
    bindPackingReference(root,()=>familyExplorer.source||selected);
    const button=$('familyExportModel');
    button.onclick=async()=>{button.disabled=true;try{await familyExplorer.exportModel(root);}finally{button.disabled=false;}};
  }
  async function selectMode(mode){
    const token=++revision;
    const menu=sharedSettings?document:root;
    for(const id of ['showSolved','showScrambled'])menu.getElementById(id).disabled=mode!=='catalog';
    if(!sessions)return viewController.select(mode);
    if(!changing&&viewController.mode===mode)return;
    save();
    changing=true;
    try{
      const state=await sessions.open(mode);
      if(token!==revision||disposed)return;
      resume=state;
      const selected=await viewController.select(mode);
      if(selected&&token===revision&&!disposed){
        sessions.activate(mode,save);
        changing=false;
        save();
      }
      return selected;
    }finally{if(token===revision){changing=false;resume=null;}}
  }
  if(!sharedSettings){
    $('familyExploreMode').onchange=()=>selectMode($('familyExploreMode').checked?'family':'catalog');
    $('practiceMode').onchange=()=>selectMode($('practiceMode').checked?'practice':'catalog');
  }
  function physicalTurnTarget(screen, useTarget = false) {
    if (!active) return null;
    if ($('packingPicker').open || $('settingsPanel')?.open) return null;
    if (screen === 'explorer' && viewController.mode === 'family') return cubes.get('familyExploreCube');
    if (screen === 'solver' && viewController.mode === 'practice' && !practicePlayback.busy) return cubes.get(useTarget ? 'practiceRight' : 'practiceLeft');
    return null;
  }
  function setActive(value) {
    if (active === value) return;
    active = value;
    for(const [id,cube] of cubes)cube.setPaused(!visible(id));
    if (!active) {
      pairRequests.invalidate();
      data.cancelQuery?.();
      if(sessions)familyExplorer.pause();
      else familyExplorer.stopDemo();
      if (practicePlayback.busy) {
        cancelPractice();
        updatePractice();
        $('practiceStatus').textContent = 'Playback stopped. The last completed turn is shown.';
      }
      for(const id of ['practiceLeft','practiceRight']){
        const cube=cubes.get(id);
        if(cube?.busy||cube?.completedTurn)cube.interruptTurn();
      }
      save();
    }
  }
  function dispose() {
    setActive(false);
    disposed=true;
    pairRequests.invalidate();
    data.cancelQuery?.();
    revision++;
    clearTimeout(cameraTimer);
    destination?.removeEventListener('click',saveDestination);
    practicePath.cancel();
    for (const id of [...cubes.keys()]) hide(id);
  }
  return { setActive, dispose,save,
    cancelGesture:()=>[...cubes.values()].some(cube=>cube.cancelDrag?.()),
    get mode(){return viewController.mode;},selectMode(mode){if(changing||mode!==viewController.mode)return selectMode(mode);},capturePrintKit,exportModel:familyExplorer.exportModel,get packingSource(){return familyExplorer.source||selected;},physicalTurnTarget, showCube, showPieces, hide, navigate, refreshColors(){
    familyExplorer.refreshColors();
    if(sourcePacking&&targetPacking) {
      const pair=practicePair(data.presentation(sourcePacking).packing,data.presentation(targetPacking).packing);
      const recolor=(cells,reference)=>{
        const ids=new Map(reference.filter(c=>c.piece>=0).map(c=>[c.piece,c.color]));
        return cells.map(c=>c.piece<0?c:Object.defineProperties({}, {...Object.getOwnPropertyDescriptors(c),color:{value:ids.get(c.piece),writable:true,enumerable:true,configurable:true}}));
      };
      for(const [id,reference]of [['practiceLeft',pair.left],['practiceRight',pair.right]]) {
        const cube=cubes.get(id);if(!cube)continue;
        cube.mapCells(cells=>recolor(cells,reference));
        cube.setState(cube.cells,cube.currentAnimation);
      }
      targetCells=cubes.get('practiceRight').cells;updatePractice();
    }
    save();
  }, startMode:()=>selectMode(startupDefaults.explorer.familyExploreMode?'family':startupDefaults.explorer.practiceMode?'practice':'catalog') };
}
