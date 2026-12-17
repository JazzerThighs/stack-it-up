import {viewport,bindViewportControls} from './ui/viewport-preferences.js';
import {initializeTopbar} from './ui/topbar.js';
import {gamePrintSnapshot} from './explorer/print-kit/snapshot.js';
import {initializeSharedSettings,openSharedSettings} from './ui/shared-settings.js';
import {bindBluetoothControls} from './ui/bluetooth-controls.js';
import {catchUpRate} from './input/animation-timing.js';
import {stopOrbitMotion} from './input/settling-orbit.js';
import {applyStartupDefaults,startupDefaults} from './ui/startup-defaults.js';
import {bindGameHud} from './ui/game-hud.js';
import {bindFreeGame} from './free-placement/controller.js';
import {bindGameViewSwitching} from './ui/view-switching.js';
import {bindNavigation} from './shell/navigation.js';
import {createScreenHost} from './shell/screens.js';
import {bindLifecycle} from './platform/lifecycle.js';
import {profile} from './platform/profile.js';
import {bindBackup} from './ui/backup.js';
import {quality} from './platform/quality.js';
import {runtime} from './performance/runtime.js';
import {bindPerformance} from './ui/performance.js';
import {handleBack} from './shell/back.js';
import {createGameSession} from './game/session.js';
import {readGameSetup} from './ui/game-setup.js';
import {createGameController} from './game/controller.js';
import {createGameEffects} from './ui/game-effects.js';
import {orbitSettings,bindOrbitToggle} from './input/orbit-settings.js';
import {bindControlSettings,controlSettings,setControlSetting} from './input/control-settings.js';
import {createGameFacemaps} from './ui/face-map.js';
import {groupRequirementsText} from './ui/group-requirements.js';
import {openSettingsPage} from './ui/settings-pages.js';
import {startupCheck,startupError,packingProgress} from './ui/startup.js';
import {IDENTITY} from './render/transforms.js';
import {installRecovery} from './render/recovery.js';
import {createLocalGame} from './ui/local-game.js';
import {pieces} from './engine/queue-pieces.js';
import {spatialPreview} from './ui/spatial-preview.js';
import {initializeGameplay,writeGameplay,refreshGameplay} from './ui/gameplay-settings.js';
import { createReplay } from './ui/forecast-replay.js';
import { createForecast } from './ui/forecast.js';
import { initializeSession } from "./ui/session.js";
import { mountExplorer } from "./explorer/mount.js";
import { S } from "./engine/snapshot.js";
import { createAnimations,copyState } from "./ui/animations.js";
import { createMoveButtons } from "./ui/move-buttons.js";
import {
  Renderer,
  colors,
  faceLabels,
  configureRenderer,
} from "./render/renderer.js";
import { createEngine } from "./engine/wasm.js";
import { moveLabels, notationMove, formatMove, flipCameraFrame } from "./engine/coordinates.js";
import {
  initializeSettings,
  refreshSettings,
  syncDisplaySettings,
  getLayerOrder,
} from "./ui/settings.js";
applyStartupDefaults(document, 'game');
const $ = (id) => document.getElementById(id);
bindViewportControls($);
const names = ["", ...pieces.map(p=>p.letter)];

let engine,
  state,
  renderers = [],
  meshRevision = -1,
  busy = false;
const freeRenderers=[];
let lockMode = false;
let session;
let commands;
let bluetoothCube;
const gameSession=createGameSession({engine:()=>engine,isBusy:()=>busy||!!commands?.running,initialChooseNext:startupDefaults.game.chooseNext});
const localGame = createLocalGame({engine:()=>engine, started:()=>session?.started,
  chooseNext:()=>gameSession.chooseNext});
function saveLocalGame() {
  if (session?.started && !localGame.save())
    $('graphicsStatus').textContent = 'Local saving is unavailable. Use Copy state in settings to keep your game.';
}
const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
const animations={get checked(){return !screens.paused && viewport.values.animations && !reducedMotion.matches;}};
const hud = bindGameHud({$, play, holdPiece, names, getState: () => state});
const forecastReplay = createReplay({engine:()=>engine, refresh:()=>update(), isBusy:()=>busy || session?.starting,
  closeSettings:()=>$("settingsDialog").close(),
  act:step=>commands.replay(step)});
const queueForecast = createForecast({enabled:{get checked(){return viewport.values.queueForecast;}}, status:$("forecastStatus"),
  onWitness:forecastReplay.setWitness, targets:[$("target"), ...hud.queueShapes.map(q=>q.item)]});
const updateFaceMaps=createGameFacemaps([$('net'),$('stageNet')]);
function refreshForecast() {
  if (engine && state && screens.isActive('game') && !forecastReplay.suppress()) queueForecast.update(engine);
}
const packings = {
  open: () => $('explorer').views?.setActive(true),
  pause: () => $('explorer').views?.setActive(false),
  cancelGesture: () => $('explorer').views?.cancelGesture?.(),
  dispose: () => $('explorer').disposeExplorer?.(),
};
const screens = createScreenHost({
  game: {
    open: refreshForecast,
    cancelGesture() {
      if (renderers.some(view => view.cancelDrag?.())) { invalidate(); return true; }
      if (!renderers[0]?.preview) return false;
      renderers[0].preview = 0;
      renderers[0].setState(state);
      invalidate();
      return true;
    },
    pause() {
      queueForecast.stop();
      renderers.forEach(view => view.cancelDrag?.());
      animationController.finish();
    },
    draw() {
      renderers.forEach(view => view.draw());
      return quality.motion && !busy && animations.checked && state?.[S.ACTIVE] && !state[S.OVER];
    },
  },
  free: {
    open: () => freeGame.show(),
    cancelGesture: () => freeGame.cancelGesture(),
    pause: () => freeGame.pause(),
    draw() {
      freeGame.draw();
      return quality.motion && animations.checked && freeGame.animating();
    },
  },
  explorer: packings,
  solver: packings,
});
const invalidate = screens.invalidate;
function snapshot() {
  return engine.snapshot();
}
function update(message) {
  saveLocalGame();
  state = snapshot();
  writeGameplay(engine.game_rules());
  $("sliceGravity").checked=!!(engine.game_gravity_rules() & 1);
  refreshSettings();
  hud.render(state, busy, message);
  refreshForecast();
  $("groupRequirements").textContent=groupRequirementsText(state,renderers[0]);
  updateFaceMaps(state);
  syncOverlayControls();
  syncChoices();
  renderers.forEach((r) => r.setState(state));
  if (renderers.length && meshRevision !== state[S.REVISION]) {
    const mesh = engine.mesh();
    renderers.forEach((r) => r.setMesh(mesh));
    meshRevision = state[S.REVISION];
  }
  invalidate();
}
function coreOptions(){return commands.coreOptions();}
function syncCoreChoices(){
  const masks=coreOptions(),index=masks.indexOf(state[S.ACTIVE]);
  $('coreChoices').hidden=!masks.length;
  $('coreChoiceStatus').textContent=index<0?`${masks.length} core orientations — choose one`:`Core orientation ${index+1} / ${masks.length}`;
  $('corePrevious').disabled=$('coreNext').disabled=busy;
  $('corePlace').disabled=busy||index<0||!!(state[S.FLOATING]&state[S.ACTIVE])||!!state[S.FLOATING_OVERLAPS];
}
function selectCore(direction,place=false){return commands.selectCore(direction,place);}
$('corePrevious').onclick=()=>selectCore(-1);
$('coreNext').onclick=()=>selectCore(1);
$('corePlace').onclick=()=>selectCore(0,true);
function syncChoices() {
  syncCoreChoices();
  $("choice").hidden = !state[S.PENDING_FACES];
  $("moves").hidden = !!state[S.PENDING_FACES];
  faceButtons.forEach((button, face) => {
    button.hidden = !(state[S.PENDING_FACES] & (1 << face));
    button.disabled = busy || button.hidden;
    if (!button.hidden) {
      const piece = names[engine.game_choice_piece(face)];
      button.textContent = `${faceLabels[face]} · ${piece}`;
      button.setAttribute('aria-label', `Place ${piece} on ${faceLabels[face]}`);
    }
  });
  let count = 0;
  if (state[S.PENDING_FACES]) {
    for (let id = 6, mask; (mask = engine.game_choice_mask(id)); id++) {
      const button = spatialButtons[count] ?? createPlacementButton(count);
      const piece = engine.game_choice_piece(id);
      const cells = Array.from({length:27}, (_,i)=>i).filter(i=>mask&(1<<i))
        .map(i=>[Math.floor(i/9), Math.floor(i/3)%3, i%3]);
      button.hidden = false;
      button.disabled = busy;
      button.style.backgroundImage = spatialPreview(cells, colors[piece]);
      button.textContent = `${names[piece]} ${count+1}`;
      button.title = `Place ${names[piece]} in position ${count+1}`;
      button.setAttribute('aria-label', button.title);
      count++;
    }
  }
  for (const button of spatialButtons.slice(count)) button.hidden = button.disabled = true;
  if (state[S.PENDING_FACES]) hud.selectMode("face");
}
const faceButtons = faceLabels.map((label, f) => {
  const b = document.createElement("button");
  b.textContent = label;
  b.setAttribute("aria-label", `Place on ${label}`);
  b.onclick = () => choose(f);
  const preview = () => {
    renderers[0].preview = state[S.PENDING_MASKS + f];
    renderers[0].setState(state);
    invalidate();
  };
  const clear = () => {
    renderers[0].preview = 0;
    renderers[0].setState(state);
    invalidate();
  };
  b.onpointerenter = preview;
  b.onfocus = preview;
  b.onpointerleave = clear;
  b.onblur = clear;
  $("faceChoices").append(b);
  return b;
});
const spatialButtons=[];
function createPlacementButton(i) {
  const b=document.createElement('button');b.textContent=`${i+1}`;b.className='spatial-choice';b.hidden=true;
  b.onclick=()=>choose(i+6);
  const preview=()=>{renderers[0].preview=engine.game_choice_mask(i+6);renderers[0].setState(state);invalidate();};
  const clear=()=>{renderers[0].preview=0;renderers[0].setState(state);invalidate();};
  b.onpointerenter=preview;b.onfocus=preview;b.onpointerleave=clear;b.onblur=clear;
  $('faceChoices').append(b);spatialButtons.push(b);return b;
}

function setBusy(value) {
  busy = value;
  if(engine&&state)syncCoreChoices();
  spatialButtons.forEach(b=>b.disabled=value||b.hidden);
  refreshSettings();
  syncOverlayControls();
  hud.setBusy(state, value);
  faceButtons.forEach(
    (b, f) => (b.disabled = value || !(state[S.PENDING_FACES] & (1 << f))),
  );
  $("undo").disabled = value || !state[S.UNDO_COUNT] || !state.canUndo;
  $("new").disabled = value;

}
function play(move,fromT=0){return commands.play(move,fromT);}
function lockBand(cell){return commands.lockBand(cell,engine.game_early_lock());}
function holdPiece(){return commands.hold();}
function choose(face){return commands.choose(face);}
function undo(){return commands.undo();}
async function newGame(readControl=$) {
  if (busy || session?.starting) return;
  bluetoothCube.suspend();
  clearGamePreview();
  const config=readGameSetup(readControl,crypto.getRandomValues(new Uint32Array(1))[0]);
  if(!gameSession.start(config))return;
  if(readControl!==$)localGame.save(true);
  for (const renderer of renderers) renderer.resetView();
  setLockMode(false);
  update();
  if (!renderers.length || $("gamePage").hidden) return;
  setBusy(true);
  try {
    await animate(280, (t) =>
      renderers[0].setState(state, { kind: "spawn", t }),
    );
  } finally {
    renderers.forEach((r) => r.setState(state));
    setBusy(false);
    invalidate();
  }
}
$("undo").onclick = undo;
function setLockMode(enabled) {
  lockMode = enabled && !$("lockBands").hidden && engine.game_early_lock();
  $("lockBands").textContent = lockMode ? "Resume turns" : "Lock white pieces";
  $("lockBands").setAttribute("aria-pressed", String(lockMode));
  renderers.forEach(r => { r.hover = null; r.arrowHover = null; r.canvas.style.cursor = lockMode ? "pointer" : ""; });
  invalidate();
}
$("lockBands").onclick = () => {
  if (busy || session?.starting) return;
  setLockMode(!lockMode);
  $("message").textContent = lockMode ? "Click a white bandaged group to lock it. Right-drag to rotate the view." : "Drag a sticker to turn.";
};
$("turnWidth").onclick = () => {
  const wide = !renderers[0]?.wideTurns;
  setControlSetting("wideTurns",wide);
  $("turnWidth").textContent = wide ? "Wide turns" : "Regular turns";
  $("turnWidth").setAttribute("aria-pressed", String(wide));
  renderers.forEach(r => { r.wideTurns = wide; r.refreshTurnHover?.(); });
  invalidate();
};
bindOrbitToggle($("orbitDragToggle"));
$("resetView").onclick = () => {
  for (const renderer of renderers) renderer.resetView();
  invalidate();
};
document.addEventListener("keydown", (e) => {
  if (
    !engine || screens.paused ||
    busy || session?.starting || $("stateDialog").open ||
    $("gamePage").hidden ||
    $("settingsDialog").open || $("qrDialog").open ||
    e.target.matches("input,textarea,select,[contenteditable]")
  )
    return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.repeat) return;
  if (e.key.toLowerCase() === "c") {
    e.preventDefault();
    holdPiece();
    return;
  }
  if (state[S.PENDING_FACES]) {
    const f = faceLabels.indexOf(e.key.toUpperCase());
    if (f >= 0) {
      e.preventDefault();
      choose(f);
    }
    return;
  }
  if(e.altKey)return;
  const label = e.key.toUpperCase();
  let m = moveLabels.indexOf(label);
  if (m >= 0) {
    e.preventDefault();
    play(notationMove(m + (e.shiftKey ? 15 : 0)));
  }
});
bindGameViewSwitching({$,getRenderers:()=>renderers,animations,refreshSettings,syncFaceMapLayout});
const context = {
  get visible() { return screens.isActive('game'); },
  get freeVisible() { return screens.isActive('free'); },
  get lockMode() { return lockMode && engine.game_early_lock(); },
  lockBand,
  debugPiece:(held,piece)=>commands.debugPiece(held,piece),
  get state() {
    return state;
  },
  get settingUp() { return !!session?.starting; },
  get busy() {
    return busy || !!session?.starting;
  },
  get engine() {
    return engine;
  },
  get renderers() {
    return renderers;
  },
  get animations() {
    return animations;
  },
  get layerOrder() {
    return getLayerOrder();
  },
  get attachedNodes() {
    return attachedNodes;
  },
  setBusy,
  play,
  animate,
  update,
  invalidateMesh() {
    meshRevision = -1;
  },
  invalidate,
};
const animationController = createAnimations(context);
context.animationRate = duration => catchUpRate(duration, bluetoothCube?.animationBacklog);
commands=createGameController({
  engine:()=>engine,state:()=>state,isBusy:()=>busy||!!bluetoothCube?.calibrating,isStarting:()=>!!session?.starting,
  isLockMode:()=>context.lockMode,isTurnLocked:()=>lockMode,setBusy,copyState,onCommit:saveLocalGame,
  effects:createGameEffects({
    $,state:()=>state,renderers:()=>renderers,names,animate,resolveAnimations,update,invalidate,syncChoices,
    clearGhost:()=>animationController.clearGhost(),
    focusChoice:()=>[...faceButtons,...spatialButtons].find(b=>!b.disabled&&!b.hidden)?.focus(),
  }),
});
function animate(...args) {
  return animationController.animate(...args);
}
function resolveAnimations(...args) {
  return animationController.resolveAnimations(...args);
}
const { overlayButtons, attachedNodes, layoutCubeControls } =
  createMoveButtons(context);
function syncOverlayControls() {
  if (!state) return;
  const hasBands = state.slice(S.BAND_IDS, S.BAND_IDS + 27).some(Boolean);
  $("lockBands").hidden = !hasBands || !engine.game_early_lock();
  if ($("lockBands").hidden && lockMode) setLockMode(false);
  $("shareState").disabled = busy;
  $("setNextPiece").disabled = busy || !!state[S.OVER] || !!state[S.PENDING_FACES];
  $("lockBands").disabled = $("lockBands").hidden || busy || !!state[S.OVER] || !!state[S.PENDING_FACES] || !engine.game_early_lock();
  if (!hasBands && lockMode) setLockMode(false);
  $("holdPiece").disabled =
    busy || !!state[S.OVER] || !!state[S.PENDING_FACES] || !!state[S.HOLD_USED];
  for (const b of overlayButtons) {
    const m = +b.dataset.move,
      win = !!(state[S.WINNING_MOVES] & (1 << m));
    b.disabled = busy || !!state[S.OVER] || !!state[S.PENDING_FACES];
    b.classList.toggle("winning", false);
    b.setAttribute(
      "aria-label",
      `${formatMove(m, " prime")}${win ? " — places the current piece" : ""}`,
    );
  }
  const canUndo = !busy && !!state[S.UNDO_COUNT] && state.canUndo;
  $("undo").disabled=!canUndo;
  $("stageUndo").disabled = !canUndo;
  $("overUndo").disabled = !canUndo;
  $("gameOver").hidden = busy || !state[S.OVER];
  $("overNew").hidden = !viewport.values.topOutNewGame;
  if (renderers[0]) renderers[0].orbitOnly = !!state[S.OVER];
  $("controlViewport").classList.toggle("topped-out", !!state[S.OVER]);
  $("finalScore").textContent =
    `${state[S.SCORE].toLocaleString()} points · ${state[S.PIECES]} pieces`;
  $("cubeMoves").hidden = !controlSettings.showArrows;
  $("sliceMoves").hidden = !controlSettings.showArrows;
}
$("sliceGravity").onchange = () => {
  if (!engine || busy || session?.starting || state[S.PENDING_FACES]) return;
  engine.game_set_gravity_rules($("sliceGravity").checked, !!(engine.game_gravity_rules() & 2));
  update();
};
$("openHowToPlay").onclick = () => openSharedSettings("howToPlay");
$("settingsOpen").onclick = () => openSharedSettings();
$("settingsClose").onclick = () => $("settingsDialog").close();
$("stageUndo").onclick = undo;
$("overUndo").onclick = undo;
viewport.subscribe(key=>{
  if(key==='topOutNewGame')syncOverlayControls();
  if(key==='queueForecast')refreshForecast();
  if(key==='placementGlow')invalidate();
});
// Wrap complete revolutions without changing the visible orientation.

function wrapOrbitAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
function orbitCamera(dx, dy, orientation, targets=renderers) {
  const free = controlSettings.freeOrbit;
  for (const r of targets) {
    if (orientation) { r.orientation=orientation.slice(); continue; }
    if (free) {
      r.orbit(dx, dy);
      continue;
    }
    r.yaw = wrapOrbitAngle(r.yaw + dx);
    const pitch = r.pitch + dy;
    r.pitch = Math.max(-1.4, Math.min(1.4, pitch));
    r.resetOrientation();
  }
  invalidate();
}
function packingBluetoothTarget(useTarget) {
    if (screens.paused || document.hidden || $('explorerPage').hidden || !$('startupScreen').hidden ||
        $('settingsDialog').open || $('qrDialog').open) return null;
    const screen = $('solverTab').getAttribute('aria-current') === 'page' ? 'solver' : 'explorer';
    return $('explorer').physicalTurnTarget?.(screen, useTarget);
}
const selectedPackingCube = () => packingBluetoothTarget($('solverTurnTarget').getAttribute('aria-pressed') === 'true');
bluetoothCube = bindBluetoothControls({
  play: move => commands.play(move),
  explorerTurnTarget: selectedPackingCube,
  active: () => !!engine && !!state && !!renderers.length && screens.isActive('game') && !document.hidden &&
    !$('gamePage').hidden && !$('qrDialog').open && !$('settingsDialog').open &&
    !session?.starting,
  orientation: () => {
    const cube = selectedPackingCube();
    return cube ? flipCameraFrame(cube.orientation) : renderers[0]?.orientation ?? IDENTITY;
  },
  rotate: orientation => {
    stopOrbitMotion();
    if ($('explorerPage').hidden) {
      orbitCamera(0, 0, orientation);
      return;
    }
    const start = packingBluetoothTarget(false);
    const target = packingBluetoothTarget(true);
    const packingPose = flipCameraFrame(orientation);
    if (start) { start.orientation = packingPose; start.invalidate(); start.onCamera?.(); }
    if (target && target !== start) { target.orientation = packingPose.slice(); target.invalidate(); }
  },
});
configureRenderer(context);
initializeSettings(Object.create(context,{renderers:{get:()=>[...renderers,...freeRenderers]}}));
initializeSharedSettings({loadExplorer:()=>mountExplorer($('explorer'),packingProgress),
  captureGame(free){
    if(!free && (busy || !state))throw Error('Finish the current game move before exporting.');
    return gamePrintSnapshot(free?freeGame.printState():state,free?'Free Placement':'Stack It Up',
      (free?freeRenderers:renderers)[0]);
  },
});
initializeTopbar();
bindBackup($,()=>{saveLocalGame();$('explorer').views?.save();});
bindPerformance($,async()=>{
  if(busy||commands?.running||session?.starting)throw Error('Finish the current move first.');
  saveLocalGame();
  $('explorer').views?.save();
  if(profile && (profile.protected||!await profile.flush()))throw Error('Resolve the save warning before restarting.');
});
$('bluetoothOpen').onclick = () => {
  const source = $('gameInputSource');
  if (source.value !== 'bluetooth') {
    source.value = 'bluetooth';
    source.dispatchEvent(new Event('change', {bubbles:true}));
  }
  openSharedSettings('cubeInputSettings');
};
initializeGameplay(context);
function clearGamePreview() {
  animationController.clearGhost();
  if (renderers.length) {
    renderers[0].ghost = null;
    renderers[0].preview = 0;
  }
}

// A game can be restored, exported and kept in memory without its WebGL contexts.
function ensureGameViews() {
  if (renderers.length) return;
  const onOrbit = orbitCamera;
  renderers = [
    new Renderer($("control"), $("controlLabels"), {
      onOrbit,
      onLayout: layoutCubeControls,
    }),
    new Renderer($("stack"), $("stackLabels"), { stack: true, onOrbit }),
  ];
  syncDisplaySettings();
  for(const r of renderers)r.wideTurns=controlSettings.wideTurns;
  renderers[0].onState=updateFaceMaps;
  syncFaceMapLayout();
  refreshSettings();
  const stage = document.querySelector(".views");
  const resizeStage = () => {
    const rect = stage.getBoundingClientRect();
    stage.classList.toggle("vertical", rect.height > rect.width);
    invalidate();
  };
  const stageObserver = new ResizeObserver(resizeStage);
  stageObserver.observe(stage);
  resizeStage();
  const observer = new ResizeObserver(invalidate);
  renderers.forEach((r) => observer.observe(r.canvas));
  if (state) update($('message').textContent);
}

async function start() {
  try {
    startupCheck('engine','Loading and validating the Rust/Wasm engine');
    engine = await createEngine();
    runtime.stamp('engine');
    freeGame.prepare();
    startupCheck('engine','Rust/Wasm engine ready',true);
    startupCheck('graphics','Preparing the active screen');
    if (!$('gamePage').hidden) ensureGameViews();
    $("new").disabled = false;
    const saved = localGame.restore();
    if (saved.restored) {
      session.resume(saved.chooseNext);
      update('Saved game restored. Undo history begins with this session.');
      startupCheck('saved','Saved game restored',true);
    } else {
      await newGame();
      startupCheck('saved',saved.error ? 'Saved game could not be restored; ready for a new game' : 'No saved game; ready for a new game',true);
      if (!$("gamePage").hidden) session.setup();
    }
    if (!$('freePage').hidden) freeGame.show();
    startupCheck('graphics',renderers.length || freeRenderers.length
      ? 'Game views and shaders ready' : 'Game views load when opened',true);
    installRecovery();
    // Publish readiness only after the initial animation and setup navigation
    // settle; consumers must not race the setup dialog opening afterward.
    $("engineStatus").textContent = "Ready";
    navigation.ready();
    runtime.stamp('ready');
  } catch (error) {
    startupError(error);
    $("message").textContent = error.message;
    $("engineStatus").textContent = "Unable to start";
    console.error(error);
  }
}
session = initializeSession({model:gameSession, update, newGame, save:saveLocalGame,
  clearAnimations:()=>{ clearGamePreview(); setLockMode(false); meshRevision=-1; },
  isBusy:()=>busy});

export { context };

// Keep game state and explorer settings alive while switching applications.
const freeGame=bindFreeGame($,context,freeRenderers,syncDisplaySettings,(dx,dy,pose)=>orbitCamera(dx,dy,pose,freeRenderers));
function stopInput() {
  stopOrbitMotion();
  bluetoothCube.suspend();
}
bindLifecycle({
  pause() {
    runtime.pause(true);
    saveLocalGame();
    screens.pause();
    void profile?.flush();
    stopOrbitMotion();
    bluetoothCube.setPaused(true);
  },
  resume() {
    runtime.pause(false);
    screens.resume();
    bluetoothCube.setPaused(false);
  },
  blur: stopInput,
  back: () => screens.cancelGesture() || handleBack($),
  dispose() {
    screens.dispose();
    void bluetoothCube.disconnect();
  },
});
const navigation=bindNavigation({$,mountExplorer,packingProgress,startupCheck,startupError,invalidate,
  selecting(screen) {
    if (!screens.isActive(screen)) stopInput();
    screens.selecting(screen);
  },
  selected(screen){runtime.screen(screen);screens.selected(screen);},
  setupGame() {
    if (!engine || !state) return;
    ensureGameViews();
    if (!busy && !session.started && !session.starting) session.setup();
  },
});

$('openPackingPicker').onclick=async()=>{
  $('settingsDialog').close();
  const screen=$('solverTab').getAttribute('aria-current')==='page'?'solver':'explorer';
  await navigation.select(screen);
  const picker=$('explorer').shadowRoot?.getElementById('packingPicker');
  if(picker){picker.open=true;picker.querySelector('summary').focus();}
};

navigation.start();
start();

function syncFaceMapLayout() {
  const enabled=viewport.values.stageFaceMap,combined=viewport.values.combined;
  const views=document.querySelector('.views');
  views.classList.toggle('show-face-map',enabled);
  views.classList.toggle('combined',!enabled && combined);
  const control=renderers[0];
  if(control){control.combined=enabled || combined;if(control.state)control.setState(control.state,control.animation);}
  if (freeRenderers.length) freeGame.layout();
  $("toggleFacemaps").setAttribute('aria-pressed',String(enabled));
  $("viewMode").textContent=enabled?'Hide face map':combined?'Split Stack':'Combine cubes';
  $("viewMode").setAttribute('aria-label',enabled?'Hide face map':combined?'Separate active cube and stack':'Combine active cube and stack');
  $("viewMode").setAttribute('aria-pressed',String(enabled || !combined));
  invalidate();
}
$("toggleFacemaps").onclick = () => viewport.set('stageFaceMap',!viewport.values.stageFaceMap);

// The control pool can occupy several rows when space is tight or debug controls appear.
const hudObserver = new ResizeObserver(entries => {
  for(const {target} of entries){
    if(target.offsetHeight)target.parentElement.style.setProperty('--piece-hud-bottom',
      (target.offsetTop + target.offsetHeight + 4) + 'px');
  }
});
document.querySelectorAll('.views > .piece-hud').forEach(hud=>hudObserver.observe(hud));
const stageTools = document.querySelector('.views > .stage-tools');
new ResizeObserver(() => {
  if (stageTools.offsetHeight) {
    const bottom = parseFloat(getComputedStyle(stageTools).bottom);
    stageTools.parentElement.style.setProperty('--tools-space', (stageTools.offsetHeight + bottom + 4) + 'px');
  }
}).observe(stageTools);

bindControlSettings(document,()=>{
  for(const r of [...renderers,...freeRenderers]){
    r.wideTurns=controlSettings.wideTurns;r.refreshTurnHover?.();
    if(!controlSettings.freeOrbit&&!orbitSettings.orbitSettling){r.pitch=Math.max(-1.4,Math.min(1.4,wrapOrbitAngle(r.pitch)));r.resetOrientation();}
  }
  $("turnWidth").textContent=controlSettings.wideTurns?'Wide turns':'Regular turns';
  $("turnWidth").setAttribute('aria-pressed',String(controlSettings.wideTurns));
  $("legacyControls").hidden=!controlSettings.classicControls;
  syncDisplaySettings();if(state)syncOverlayControls();
});
