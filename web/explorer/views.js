import {bindPrintKit} from './print-kit/menu.js';
import {explorerPrintSnapshot} from './print-kit/snapshot.js';
import {startupDefaults} from '../ui/startup-defaults.js';
import {controlSettings} from '../input/control-settings.js';
import {createViewController} from './view-controller.js';
import {createPlaybackController} from './playback-controller.js';
import {createWorkerTask} from '../workers/task.js';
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
  const familyMaps = createFamilyFacemaps($, mapCoordinates, () => cubes.get('familyExploreCube'));
  function display(view,id){const [pieces,size]=viewPreferences[id]||['practiceTargetPieces','practiceTargetSize'];view.displayId=id;view.assembly=view.lockedAssembly||displaySettings[pieces];view.individualPieces=view.assembly==='cubies';view.explorationSolids=assemblyUsesSolids(view.assembly);view.connected=true;view.detectionFilters=data.filters?.()||{};view.zoomScale=displaySettings[size]/100;}
  initializeDisplayControls(root,key=>{for(const [id,cube]of cubes){display(cube,id);if(key.endsWith('Pieces'))cube.setState(cube.cells,cube.currentAnimation);cube.invalidate();}});
  data.refreshDetection=()=>{for(const cube of cubes.values()){cube.detectionFilters=data.filters?.()||{};cube.setState(cube.cells,cube.currentAnimation);cube.onChange?.(cube);}};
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
      : `${cube.history.length} turns · Keep going`;
    $("practiceProgress").classList.toggle("matched", match);
  }
  function loadPair(a, b) {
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
    get("practiceLeft", { onChange: updatePractice }).setCells(pair.left);
    get("practiceRight", { readOnly: true, onChange: cube => { targetCells = cube.cells; updatePractice(); } }).setCells(pair.right);
    updatePractice();
  }
  $("practiceLoad").onsubmit = async e => {
    e.preventDefault();
    try {loadPair(await data.record(+$("practiceA").value),await data.record(+$("practiceB").value));await syncSelection();}
    catch(e){$('practiceStatus').textContent=e.message;}
  };
  $("practiceRandom").onclick = async () => {
    try {const pair=await data.randomPair();if(pair){loadPair(...pair);await syncSelection();}else $('practiceStatus').textContent='No family has two matching packings. Broaden the filters.';}
    catch(e){$('practiceStatus').textContent=e.message;}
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
    cancelPractice();cube.setCells(targetCells,{resetView:false});cube.playbackMs=55;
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
  async function selectPracticeView(value) {
    $('navigationTarget').value=value;
    $('practicePanel').dataset.active=value;
    $('practiceViewStart').setAttribute('aria-pressed',String(value==='start'));
    $('practiceViewTarget').setAttribute('aria-pressed',String(value==='target'));
    for(const id of ['practiceLeft','practiceRight'])cubes.get(id)?.invalidate();
    await syncSelection();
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
    cancelPractice:()=>{if(practicePlayback.busy)cancelPractice();},
    leaveFamily:()=>familyExplorer.leave?.(),
    show:mode=>{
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
    enterFamily:()=>familyExplorer.enter(),
    enterPractice:async()=>{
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
    return explorerPrintSnapshot(cubes.get(id),title+(packing?.lineNumber?' line '+packing.lineNumber:''));
  }
  if(!sharedSettings){
    bindPrintKit(root,capturePrintKit);
    const button=$('familyExportModel');
    button.onclick=async()=>{button.disabled=true;try{await familyExplorer.exportModel(root);}finally{button.disabled=false;}};
  }
  function selectMode(mode){
    const menu=sharedSettings?document:root;
    for(const id of ['showSolved','showScrambled'])menu.getElementById(id).disabled=mode!=='catalog';
    return viewController.select(mode);
  }
  if(!sharedSettings){
    $('familyExploreMode').onchange=()=>selectMode($('familyExploreMode').checked?'family':'catalog');
    $('practiceMode').onchange=()=>selectMode($('practiceMode').checked?'practice':'catalog');
  }
  function physicalTurnTarget(screen, useTarget = false) {
    if ($('packingPicker').open || $('settingsPanel')?.open) return null;
    if (screen === 'explorer' && viewController.mode === 'family') return cubes.get('familyExploreCube');
    if (screen === 'solver' && viewController.mode === 'practice' && !practicePlayback.busy) return cubes.get(useTarget ? 'practiceRight' : 'practiceLeft');
    return null;
  }
  return { get mode(){return viewController.mode;},selectMode(mode){if(mode!==viewController.mode)return selectMode(mode);},capturePrintKit,exportModel:familyExplorer.exportModel,physicalTurnTarget, showCube, showPieces, hide, navigate, refreshColors(){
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
  }, startMode:()=>selectMode(startupDefaults.explorer.familyExploreMode?'family':startupDefaults.explorer.practiceMode?'practice':'catalog') };
}
