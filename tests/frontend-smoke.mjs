import {S} from '../web/engine/snapshot.js';
import {configureBuiltDefaults} from './fixtures/behavior-defaults.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createBrowserFixture} from './fixtures/browser.mjs';
const html=fs.readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const browser=createBrowserFixture(html);
const {$,elements,element,gl,frames,flush}=browser;
browser.install();

$('explorer').explorerReady=Promise.resolve();
await configureBuiltDefaults(new URL('../dist/',import.meta.url));
const {context}=await import('../dist/app.js');
for(let i=0;i<100&&$('engineStatus').textContent!=='Ready';i++) {
  flush({time:performance.now()+1000});
  await new Promise(resolve=>setTimeout(resolve,10));
}
assert.equal($('engineStatus').textContent,'Ready');
assert.equal(context.renderers.length,0,'Explorer startup should not allocate the two game WebGL views');
flush();
assert($('gamePage').hidden);assert(!$('explorerPage').hidden);assert(!$('setupDialog').open);
$('gameTab').onclick();
assert.equal(context.renderers.length,2,'first game activation creates both views');
assert($('setupDialog').open);
const awaiting=Array.from(context.engine.exportState());await context.play(0);assert.deepEqual(context.engine.exportState(),awaiting);
await $('setupStart').onclick();flush();assert(!$('setupDialog').open);
assert.equal(context.engine.snapshot().length,226);assert(!$('ringLabels').checked);assert($('rearGridOnly').checked);
const beforeHelp=context.engine.exportState();
await $('openHowToPlay').onclick();
assert($('settingsDialog').open);assert($('howToPlay').open);
$('settingsClose').onclick();assert.deepEqual(context.engine.exportState(),beforeHelp);
const before=context.state[55];await $('holdPiece').onclick();flush();assert.equal(context.state[164],before);assert.equal(context.state[165],1);
assert.equal(context.renderers[0].activeSpheres,false);
$('hoverOutline').checked=true;$('hoverOutline').listeners.change();const canvas=$('control');canvas.listeners.pointermove({pointerId:1,pointerType:'mouse',clientX:600,clientY:400});flush();assert(context.renderers[0].hover);
const previous=context.state[54];await context.play(6);flush();assert(context.engine.snapshot()[68]>0);$('stageUndo').onclick();flush();assert.equal(context.state[54],previous);
$('customLayers').checked=true;$('customLayers').listeners.change();flush();assert($('renderLayers').children.length>=17);$('resetLayers').onclick();flush();assert(!$('customLayers').checked);
assert.equal($('stageNet').children.length,9);
assert.deepEqual($('stageNet').children.slice(6).map(n=>n.children[0].textContent),['M','E','S']);
const {faceMapCell}=await import('../dist/ui/sticker-grid.js');
for(let map=6;map<9;map++){
 const cells=Array.from({length:9},(_,c)=>faceMapCell(context.state,map,c));
 assert.equal(new Set(cells).size,9);assert.equal(cells[4],13);
 for(const i of cells)assert.equal([Math.floor(i/9),Math.floor(i/3)%3,i%3][map-6],1);
}
assert($('groupRequirements').textContent.includes('Current piece:'));
console.log('PASS: actual ES modules + real Wasm startup, hold, undo, sphere/hover rendering, custom layers and defaults (mock WebGL).');

const savedState=Array.from(context.state);
$('explorer').explorerReady=Promise.resolve();$('explorerTab').onclick();assert($('gamePage').hidden);assert(!$('explorerPage').hidden);assert(!html.includes('<iframe'));assert($('explorer').explorerReady);
$('gameTab').onclick();assert(!$('gamePage').hidden);assert($('explorerPage').hidden);assert.deepEqual(Array.from(context.state),savedState);
console.log('PASS: packing tab lazy load and game state preservation.');
// New defaults are active on startup. The following legacy-state checks remain useful for old shared puzzles.
assert.notEqual(context.engine.game_rules(),0xffffffff);assert($('scienceMode').checked);assert($('freedomEnabled').checked);assert(!context.engine.game_early_lock());
context.engine.game_init(123);context.engine.game_set_fragments(false);context.engine.game_set_modes(true,false,2);context.engine.game_set_gravity_rules(false,true);context.update();
assert(!$('queueForecast').checked);assert(!$('sliceGravity').checked);assert.equal(context.engine.game_gravity_rules(),2);
assert(context.engine.game_early_lock());assert.equal(context.renderers[0].perspective,$('perspectiveCamera').checked);
context.engine.game_set_fragments(true);context.engine.game_set_modes(true,true,2);context.update();flush();
assert.deepEqual(Array.from(context.state.slice(166,169)),[1,1,2]);
const visual=context.state.slice();visual[159]=3|(1<<8);visual[169]=1<<8;visual[180]=1;visual[199]=visual[200]=1;
context.renderers[0].setState(visual);context.renderers[0].draw();
assert(context.renderers[0].solid.data.every(Number.isFinite));assert.equal(context.renderers[0].bandMesh.count,0);assert(context.renderers[0].floatingMesh.count+context.renderers[0].identityMesh.count>0);
context.renderers[0].setState(context.state);flush();
console.log('PASS: independent reward settings reach real Wasm; band and reconstruction geometry remains finite.');

$("turnWidth").onclick();flush();assert(context.renderers[0].wideTurns);$("turnWidth").onclick();flush();assert(!context.renderers[0].wideTurns);

assert($('lockBands').hidden);$('lockBands').onclick();assert(!context.lockMode);
const saved=context.engine.exportState(), header=saved.slice(0,22);header[4]=2;header[12]=1;header[13]=1;header[19]=0;
const bandState=[...header,...Array(54).fill(0),2,1,2,2,0,1,1,1,1,1,0,1,3,0,1,0];
assert(context.engine.importState(bandState));context.update();assert(!$('lockBands').hidden);
$('lockBands').onclick();assert(context.lockMode);assert.equal($('lockBands').textContent,'Resume turns');
context.engine.game_set_early_lock(false);context.update();assert(!context.lockMode);assert($('lockBands').disabled);
context.engine.game_set_early_lock(true);context.update();assert(!$('lockBands').disabled);
context.engine.game_set_slice_clears(2);assert.equal(context.engine.game_slice_clear_mode(),2);
context.engine.game_set_slice_clears(1);
// Session controls use the real Wasm transport and queue mutation.
$('chooseNext').checked=true;$('chooseNext').onchange();assert(!$('nextPieceControls').hidden);
$('nextPiece').value='6';$('setNextPiece').onclick();assert.equal(context.engine.snapshot()[56],6);
$('shareState').onclick();assert($('stateDialog').open);const shared=$('stateText').value;
const exported=context.engine.exportState();$('stateText').value='{"bad":true}';$('loadState').onclick();assert.deepEqual(context.engine.exportState(),exported);assert($('stateDialog').open);
$('stateText').value=shared;$('loadState').onclick();assert(!$('stateDialog').open);assert.deepEqual(context.engine.exportState(),exported);
$('new').onclick();assert($('setupDialog').open);const beforeSetup=context.engine.exportState();
$('setup-gravityEnabled').checked=false;$('setupRules').onchange({target:{id:'setup-gravityEnabled'}});assert.deepEqual(context.engine.exportState(),beforeSetup);
await $('setupStart').onclick();flush();assert.equal(context.engine.snapshot()[158],1);
// Lightweight feedback uses 144 vertices per marker, not three sphere meshes.
const renderer=context.renderers[0], previews=context.engine.placement_previews;
context.engine.placement_previews=()=>[{sourceMask:1,mask:1,piece:1}];renderer.arrowHover=0;renderer.hintKey=null;renderer.draw();
assert.equal(renderer.decorBuffers['hints:0'].count,144);context.engine.placement_previews=previews;
const ended=context.engine.exportState();ended[18]=1;assert(context.engine.importState(ended));context.update();assert(!$('gameOver').hidden);assert(renderer.orbitOnly);
console.log('PASS: setup confirmation, conditional band locking, state sharing/load validation, next-piece selection, top-out inspection, and lightweight markers.');

// Display controls may change rendering, never the exported puzzle state.
const visualState=Array.from(context.engine.exportState());
const {setDisplaySetting}=await import('../dist/ui/display-settings.js');
const palette=await import('../dist/render/palette.js');
const visualPrefs=await import('../dist/render/visual-settings.js');
palette.setPieceColor(2,'#123456');flush();
assert.equal(palette.colors[2],'#123456');assert.equal(palette.packingPalette.m,'#123456');
assert.deepEqual(Array.from(context.engine.exportState()),visualState);
// A white current piece remains in the active buffer, not the fragment buffer.
const colorState=context.state.slice();colorState[54]=1;colorState[55]=2;
colorState[159]=0;colorState[169]=0;colorState.fill(0,172,226);
palette.setPieceColor(2,'#ffffff');
context.renderers[0].setState(colorState);
assert(context.renderers[0].activeOnly.count>0);assert.equal(context.renderers[0].floatingMesh.count,0);
palette.resetPalette();flush();
assert.deepEqual(palette.colors,palette.defaultColors);
console.log('PASS: explorer-first startup, shared palettes, white-piece identity and unchanged puzzle state.');

const settingsState=Array.from(context.engine.exportState());
const retainedMesh=context.renderers[0].stackMesh.data;
visualPrefs.setVisualSetting('lightAzimuth',0);
visualPrefs.setVisualSetting('lightElevation',0);
visualPrefs.setVisualSetting('ditherLevels',3);flush();
assert.equal(visualPrefs.visualSettings.ditherLevels,3);assert.deepEqual(visualPrefs.lightDirection(),[0,0,1]);
assert.equal(context.renderers[0].stackMesh.data,retainedMesh);
assert.deepEqual(Array.from(context.engine.exportState()),settingsState);
visualPrefs.resetVisualSettings('dither');visualPrefs.resetVisualSettings('light');
console.log('PASS: game lighting/filter sliders update live without rebuilding meshes or altering puzzle state.');

// Clear animation uses closed cell fragments and GPU scales, with no per-frame mesh uploads.
const clearFrom=context.state.slice(),clearTo=clearFrom.slice();
clearFrom.fill(0,0,54);clearTo.fill(0,0,54);
for(const i of [0,1,3,4]){clearFrom[i]=1;clearFrom[27+i]=1;}
const clearEvent={kind:2,mask:(1<<0)|(1<<1),origins:Array.from({length:27},(_,i)=>i)};
renderer.prepareStackEvent(clearFrom,clearTo,clearEvent);
const fragmentData=renderer.stackCellBuffers.map(b=>b.data);
let clearUploads=0;const oldUpload=renderer.upload;
renderer.upload=function(...args){clearUploads++;return oldUpload.apply(this,args);};
for(const t of [0,.2,.5,.9,1])renderer.stackFrame(clearFrom,clearTo,clearEvent,t);
renderer.upload=oldUpload;
assert.equal(clearUploads,0);
assert.equal(renderer.stackPackets.length,2,'only uncleared cells remain at the final frame');
renderer.stackCellBuffers.forEach((b,i)=>assert.equal(b.data,fragmentData[i]));
visualPrefs.setVisualSetting('ditherTransparency',0);
assert.equal(visualPrefs.visualSettings.ditherTransparency,0);
visualPrefs.setVisualSetting('ditherTransparency',1);
assert.equal(visualPrefs.visualSettings.ditherTransparency,1);
console.log('PASS: cached clear fragments, zero animation uploads and dither transparency control.');

assert($('topOutNewGame').checked);
$('topOutNewGame').checked=false;$('topOutNewGame').listeners.change();assert($('overNew').hidden);
$('setupDialog').open=false;$('overNew').onclick();assert(!$('setupDialog').open);
$('topOutNewGame').checked=true;$('topOutNewGame').listeners.change();assert(!$('overNew').hidden);
renderer.ghost={mask:15,piece:1};renderer.setState(context.state);
assert.equal(renderer.ghostSolid.count,0);assert(renderer.ghostLines.count>0);
renderer.ghost=null;renderer.setState(context.state);
console.log('PASS: optional top-out restart is guarded and placement ghosts contain lines only.');

context.engine.game_init(19);context.update();
assert.equal(context.engine.game_release_rules(),4,'legacy random release remains compatible');
context.engine.game_set_release_rules(1,true,true,3);assert.equal(context.engine.game_release_rules(),61);
assert.equal(context.engine.exportState()[1],3);
context.update();
$('new').onclick();$('setup-freedomEvent0').checked=false;$('setup-freedomEvent1').checked=true;
$('setup-debugCurrent').value='2';$('setup-debugHeld').value='6';
await $('setupStart').onclick();flush();
assert.equal((context.engine.game_rules()>>16)&3,1);assert.equal(context.state[55],2);assert.equal(context.state[164],6);assert.equal(context.engine.exportState()[1],7);
$('debugHeld').value='0';await $('applyHeld').onclick();assert.equal(context.state[164],0);
$('scienceMode').checked=false;$('scienceMode').onchange();assert(!$('stageUndo').disabled);assert(!context.engine.game_debug_piece(1,3));
$('scienceMode').checked=true;$('scienceMode').onchange();assert(!$('stageUndo').disabled);
console.log('PASS: new gameplay defaults, setup choices, current/empty hold editing, and debug Undo policy reach real Wasm.');

$('navcontrolSettings').onclick();assert($('controlSettings').open);
$('new').onclick();assert($('setupDialog').open);
const liveRules=context.engine.exportState(),livePool=$('poolPiece1').checked;
$('setup-poolPiece1').checked=!livePool;
$('setup-gravityEnabled').checked=false;$('setupRules').onchange({target:{id:'setup-gravityEnabled'}});
assert($('setup-gravityDirectionOptions').disabled);
$('setupCancel').onclick();assert(!$('setupDialog').open);
assert.deepEqual(context.engine.exportState(),liveRules);assert.equal($('poolPiece1').checked,livePool);
$('showArrows').checked=false;$('settingsDialog').listeners.change();assert($('arrowOptions').disabled);
$('showArrows').checked=true;$('settingsDialog').listeners.change();assert(!$('arrowOptions').disabled);
console.log('PASS: settings navigation and dependency refresh in both setup and live settings dialogs.');

// Spatial queue integration: setup, previews, colors, transport and choices.
const {pieces:catalog}=await import('../web/engine/pieces.js');
$('new').onclick();
for(let id=1;id<=9;id++)$('setup-poolPiece'+id).checked=false;
await $('setupStart').onclick();assert($('setupDialog').open,'empty pool must not start');
for(let id=7;id<=9;id++)$('setup-poolPiece'+id).checked=true;
$('setup-debugCurrent').value='7';$('setup-debugHeld').value='9';
await $('setupStart').onclick();flush();
assert.equal(context.engine.game_piece_pool(),448);
assert(context.engine.exportState().slice(77,77+context.engine.exportState()[76]).every(id=>id>=7));
assert.equal(context.state[55],7);assert.equal(context.state[164],9);
assert($('target').style.backgroundImage.includes('data:image/svg+xml'));
assert($('heldShape').style.backgroundImage.includes('data:image/svg+xml'));
for(const [id,letter]of [[7,'B'],[8,'D'],[9,'F']]) {
 $('debugCurrent').value=String(id);await $('applyCurrent').onclick();flush();
 assert.equal(context.state[55],id);
 assert.equal(context.state[54]&(1<<13),0);
 palette.setPieceColor(id,'#abcdef');flush();
}
palette.resetPalette();flush();
// Reach a pending pair in an otherwise empty puzzle, without a face index.
context.engine.game_init(55);assert(context.engine.game_configure_rules(3));assert(context.engine.game_debug_piece(0,7));
const branch=catalog[6];let pair;
for(const a of branch.surfacePlacements)for(const b of branch.surfacePlacements) {
 if(a===b)continue;
 const counts=[0,0,0];for(let i=0;i<27;i++)if((a|b)&(1<<i))counts[[Math.floor(i/9),Math.floor(i/3)%3,i%3].filter(v=>v!==1).length-1]++;
 if(counts.every((n,i)=>n<=branch.surfaceInventory[i]))pair=[a,b];
}
assert(pair);
const pendingWords=context.engine.exportState();pendingWords[3]=pair[0]|pair[1];pendingWords[19]=1;
assert(context.engine.importState(pendingWords));context.update();flush();
const choices=$('faceChoices').children.filter(b=>b.className==='spatial-choice'&&!b.hidden);
assert(choices.length>=2);assert(choices[0].style.backgroundImage.includes('data:image/svg+xml'));
choices[0].onfocus();flush();assert(context.renderers[0].preview);
await choices[1].onclick();flush();assert.equal(context.state[62],1);
assert(context.engine.mesh().every(Number.isFinite));
console.log('PASS: spatial pool setup, multi-center spawn, hold preview, nine-color controls, v5 state and spatial placement choices.');

// A single face can offer multiple exact builds, including both letters of a free pair.
for (const [piece, indices, letters] of [[2,[0,1,2,3,4,5],[2]], [10,[0,1,2,4,7],[3,4]]]) {
  context.engine.game_init(55);
  assert(context.engine.game_configure_rules(3));
  assert(context.engine.game_debug_piece(0,piece));
  const words = context.engine.exportState(), snapshot = context.engine.snapshot();
  const face = snapshot.slice(S.FACE_CELLS, S.FACE_CELLS+9);
  words[3] = indices.reduce((mask,i)=>mask | (1<<face[i]),0);
  words[19] = 1;
  assert(context.engine.importState(words));
  context.update();flush();
  const buttons = $('faceChoices').children.filter(b=>b.className==='spatial-choice'&&!b.hidden);
  assert(buttons.length >= 2);
  assert.deepEqual([...new Set(buttons.map((_,i)=>context.engine.game_choice_piece(6+i)))].sort(),letters);
  assert.equal(context.engine.game_choice_mask(0),0);
  const mask = context.engine.game_choice_mask(7), letter = context.engine.game_choice_piece(7);
  buttons[1].onfocus();flush();assert.equal(context.renderers[0].preview,mask);
  await buttons[1].onclick();flush();
  for(let i=0;i<27;i++) if(mask&(1<<i)) assert.equal(context.state[i],letter);
}
console.log('PASS: same-face T and free J/L placements preview and lock the selected build.');

// Context recovery must replace GPU handles without resetting live gameplay,
// buffer references held by cached animation packets, or the player's camera.
const recoveryState=context.engine.exportState();
const recovering=context.renderers[0], retained=recovering.stackMesh;
const priorProgram=recovering.program, priorBuffer=retained.buffer;
const geometry=retained.data, orientation=JSON.stringify(recovering.orientation);
const bufferCount=recovering.buffers.size;
recovering.asciiPass={destroy(){this.destroyed=true;}};
const oldPass=recovering.asciiPass;
let prevented=false;
$('control').listeners.webglcontextlost({preventDefault(){prevented=true;}});
assert(prevented);assert(recovering.contextLost);
$('control').listeners.webglcontextrestored();flush();
assert(!recovering.contextLost);assert.notEqual(recovering.program,priorProgram);
assert.equal(recovering.stackMesh,retained);assert.notEqual(retained.buffer,priorBuffer);
assert.equal(retained.data,geometry);assert.equal(retained.count,geometry.length/9);
assert(oldPass.destroyed);assert.equal(JSON.stringify(recovering.orientation),orientation);
assert.deepEqual(context.engine.exportState(),recoveryState);
$('resetGraphics').onclick();flush();
assert.equal(recovering.buffers.size,bufferCount);
assert.deepEqual(context.engine.exportState(),recoveryState);
console.log('PASS: lost/restored GPU resources and manual graphics reset preserve game, camera, cached buffer references and allocation count.');

$('new').onclick();
for(let id=1;id<=11;id++)$('setup-poolPiece'+id).checked=id>=10;
$('setup-debugCurrent').value='10';$('setup-debugHeld').value='11';$('setup-planeGravity').checked=true;
await $('setupStart').onclick();flush();
assert.equal(context.engine.game_piece_pool(),1536);
assert.equal(context.state[55],10);assert.equal(context.state[164],11);
assert(context.engine.game_rules()&(1<<24));assert.equal(context.engine.exportState()[1],7);
const {colors:freeColors,rgb:freeRgb}=await import('../dist/render/geometry.js');
for(const [id,options] of [[10,[4,3]],[11,[5,6]]]) {
 $('debugCurrent').value=String(id);await $('applyCurrent').onclick();flush();
 assert.equal(context.state[55],id);
 const artwork=decodeURIComponent($('target').style.backgroundImage);
 for(const option of options)assert(artwork.includes(freeColors[option]));
 assert.equal((artwork.match(/<rect /g)||[]).length,8);assert(artwork.includes('<path '));
 for(const [,x,y] of artwork.matchAll(/<rect x="([0-9.]+)" y="([0-9.]+)"/g))assert(+x+9<=72&&+y+9<=64,'both previews fit inside the icon');
 const meshes=[context.renderers[0].activeOnly.data,context.renderers[0].centers.data];
 for(const option of options)assert(meshes.some(data=>{
   const color=freeRgb(freeColors[option]);
   for(let i=6;i<data.length;i+=9)if(color.every((n,j)=>Math.abs(n-data[i+j])<1e-6))return true;
   return false;
 }),'both free-choice colors must appear on active spheres');
}
$('planeGravity').checked=false;$('planeGravity').onchange();assert(!(context.engine.game_rules()&(1<<24)));
$('planeGravity').checked=true;$('planeGravity').onchange();assert(context.engine.game_rules()&(1<<24));
console.log('PASS: free J/L and S/Z setup/hold/current pieces, dual previews, mixed sphere colors and plane-gravity toggle.');

$('stageFaceMap').checked=false;
$('toggleFacemaps').onclick();flush();
assert($('stageFaceMap').checked);
assert(context.renderers[0].combined,'face-map layout keeps active field and stack together');
assert.equal($('viewMode').textContent,'Hide face map');
const mapBefore=context.state;
context.renderers[0].setState(mapBefore,{kind:'turn',move:4,t:.5});
assert.equal($('stageNet').style['--map-boundary'],'50%','map shows live turn progress');
context.renderers[0].setState(mapBefore);
$('viewMode').onclick();flush();assert(!$('stageFaceMap').checked);
assert.equal(context.renderers[0].combined,$('combined').checked);
console.log('PASS: combined cube plus face maps, live turn updates, and return to previous cube layout.');

const cornerVisual=await import('../dist/render/visual-settings.js');
const cornerMesh=await import('../dist/render/piece-mesh.js');
assert.equal(cornerVisual.visualSettings.jellyCornerO,0);
const oBoard=Array(27).fill(0),oIds=Array(27).fill(1);for(const i of [0,1,3,4])oBoard[i]=1;
const oGenerate=(mask,style)=>context.engine.bandMesh(mask,style);
const plainO=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
const unchangedGame=context.engine.exportState();
cornerVisual.setVisualSetting('jellyCornerO',1);
const cornerO=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
assert.notDeepEqual(cornerO,plainO);assert.deepEqual(context.engine.exportState(),unchangedGame);
cornerVisual.setVisualSetting('jellyCornerO',0);
assert.equal(cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0],plainO);
console.log('PASS: optional native corner O surface, separate mesh cache and unchanged gameplay.');

cornerVisual.setVisualSetting('jellyCornerO',1);
const narrowO=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
cornerVisual.setVisualSetting('jellyOpening',40);
const wideO=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
assert.notDeepEqual(narrowO,wideO);
cornerVisual.setVisualSetting('jellyCornerO',0);
cornerVisual.setVisualSetting('jellyBevel',40);
assert.notDeepEqual(cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0],plainO);
assert.deepEqual(context.engine.exportState(),unchangedGame);
cornerVisual.setVisualSetting('jellyBevel',30);cornerVisual.setVisualSetting('jellyOpening',24);
console.log('PASS: adjustable bevel and ring opening invalidate meshes without changing the puzzle.');

cornerVisual.setVisualSetting('jellyProfile',1.05);
const chamferMesh=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
cornerVisual.setVisualSetting('jellyProfile',6);
const squareMesh=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
assert.notDeepEqual(chamferMesh,squareMesh);
assert.equal(cornerVisual.visualSettings.jellyBevel,30);
assert.deepEqual(context.engine.exportState(),unchangedGame);
cornerVisual.setVisualSetting('jellyProfile',2);
console.log('PASS: independent bevel profile refreshes geometry without changing width or game state.');

// Assembly is cosmetic: all three choices preserve the engine puzzle.
const savedAssemblyState=Array.from(context.state);
for(const key of ['activePieces','stackPieces'])for(const mode of ['cubies','whole','solids','wholeSolids','cubiesSolids']) {
  setDisplaySetting(key,mode);flush();
  assert.deepEqual(Array.from(context.state),savedAssemblyState);
  for(const r of context.renderers)for(const mesh of [r.stackMesh,r.activeOnly,r.floatingMesh,r.identityMesh])assert(mesh.data.every(Number.isFinite));
}
console.log('PASS: active/stack assembly modes render finite geometry without changing game state.');

const {S:assemblySnapshot}=await import('../dist/engine/snapshot.js');
setDisplaySetting('activePieces','whole');
const assemblyFixture=new Uint32Array(226);assemblyFixture[assemblySnapshot.ACTIVE]=27;assemblyFixture[assemblySnapshot.PIECE]=1;
const assemblyRenderer=context.renderers[0];
assemblyRenderer.setState(assemblyFixture,{kind:'turn',move:0,t:.25});
assert(assemblyRenderer.activeOnly.count>0);assert(assemblyRenderer.activeOnly.data.every(Number.isFinite));
const sliced=assemblyRenderer.activeSliceCache.values().next().value;
assemblyRenderer.setState(assemblyFixture,{kind:'turn',move:0,t:.75});
assert.equal(assemblyRenderer.activeSliceCache.values().next().value,sliced);
assemblyRenderer.setState(context.state);
console.log('PASS: whole active tetracubes use retained turn slices during partial drags.');

setDisplaySetting('stackPieces','retained');flush();
const {seedStackShapes,applyStackShapeEvent}=await import('../dist/engine/stack-shapes.js');
clearFrom.stackShapes=seedStackShapes(clearFrom).stack;
const retainedBefore=clearFrom.stackShapes;
clearTo.set(clearFrom);clearTo[0]=clearTo[1]=clearTo[27]=clearTo[28]=0;
clearTo.stackShapes=applyStackShapeEvent({stack:retainedBefore,floating:Array(27).fill(null)},{...clearEvent,board:clearTo.slice(0,27),ids:clearTo.slice(27,54)}).stack;
renderer.setState(clearFrom);renderer.setMesh(new Float32Array());assert(renderer.stackMesh.count>0);
renderer.prepareStackEvent(clearFrom,clearTo,{...clearEvent});renderer.stackFrame(clearFrom,clearTo,renderer.stackEvent,.5);
assert(renderer.stackPackets.length>0);assert(renderer.stackCellBuffers.every(b=>b.data.every(Number.isFinite)));
renderer.setState(clearTo);renderer.setMesh(new Float32Array());assert(renderer.stackMesh.count>0);
assert.equal(clearTo.stackShapes[3].source,retainedBefore[3].source);
renderer.setState(context.state);renderer.setMesh(context.engine.mesh());
console.log('PASS: retained game-stack assembly renders original cut fragments through clear animation and final stack upload.');

const {coreFixture}=await import('./core-fixture.mjs');
const crowdedCore=coreFixture(context.engine);assert(context.engine.importState(crowdedCore));context.update();flush();
assert(!$('coreChoices').hidden);assert($('corePlace').disabled);
const initialCore=context.state[54],beforeCoreCount=context.state[62];
assert(initialCore&(1<<13));assert(context.renderers[0].activeOnly.count>0);
await $('coreNext').onclick();flush();
assert.equal(context.state[62],beforeCoreCount);assert(!$('corePlace').disabled);
const firstCore=context.state[54];assert.notEqual(firstCore,initialCore);
await $('coreNext').onclick();flush();assert.notEqual(context.state[54],firstCore);
await $('corePrevious').onclick();flush();assert.equal(context.state[54],firstCore);
assert(context.engine.importState(context.engine.exportState()));context.update();
await $('corePlace').onclick();flush();assert(context.state[62]>beforeCoreCount);assert($('coreChoices').hidden);
assert(context.engine.game_undo());context.update();flush();assert.equal(context.state[54],firstCore);assert(!$('coreChoices').hidden);
console.log('PASS: core spheres render, orientation preview changes no placements, previous/next and confirm work, and undo restores the choice.');
// Cubie size rebuilds connected native surfaces, while filter tuning stays cheap.
const sizingState=context.engine.exportState();

const fullSized=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
visualPrefs.setVisualSetting('cubieScale',40);flush();
const smallSized=cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0];
assert.notEqual(smallSized,fullSized);assert.notDeepEqual(smallSized,fullSized);assert(smallSized.length>0);
for(let i=0;i<smallSized.length;i+=9)assert(Math.abs(Math.hypot(...smallSized.slice(i+3,i+6))-1)<1e-5);
const sizedBuffers=context.renderers[0].stackMesh.data;
visualPrefs.setVisualSetting('transparencyGrain',3);
visualPrefs.setVisualSetting('transparencyResponse',1.5);flush();
assert.equal(cornerVisual.visualSettings.transparencyGrain,3);assert.equal(cornerVisual.visualSettings.transparencyResponse,1.5);
assert.equal(context.renderers[0].stackMesh.data,sizedBuffers);assert.deepEqual(context.engine.exportState(),sizingState);
visualPrefs.setVisualSetting('cubieScale',100);flush();
// Size-specific source meshes may evict the bounded color cache. Restored geometry must still be identical.
assert.deepEqual(cornerMesh.compositeParts(oBoard,oIds,['','#ffff00'],oGenerate,'jelly')[0],fullSized);
console.log('PASS: cubie size rebuilds native Jelly meshes, restores full-size geometry, and transparency tuning preserves geometry and puzzle state.');

// Both populations occupy the active viewport simultaneously, including mid-turn.
const {setViewAppearance,getViewAppearance}=await import('../dist/ui/view-appearance.js');
const rebuildState=assemblyFixture.slice();
rebuildState[assemblySnapshot.FLOATING]=1<<26;
rebuildState[assemblySnapshot.REBUILD_COLORS+26]=1;
rebuildState.rebuildIds=new Uint32Array(27);rebuildState.rebuildIds[26]=9;
const pose={kind:'turn',move:0,t:.5};
assemblyRenderer.setState(rebuildState,pose);
const inheritedRuns=[assemblyRenderer.activeOnly,assemblyRenderer.floatingMesh,assemblyRenderer.identityMesh]
  .flatMap(target=>target.wireGroups||[]);
assert.deepEqual(new Set(inheritedRuns.map(run=>run.outlineLayer)),new Set(['active','reconstructed']),
  'Sharing Active appearance must keep reconstructed outlines in their own view during turns');
const currentPalette=getViewAppearance('active').palette.slice();
setViewAppearance('reconstructed','fragments','cubies');
setViewAppearance('reconstructed','modelShape','angular');
const rebuiltPalette=currentPalette.slice();rebuiltPalette[1]='#ff00ff';
setViewAppearance('reconstructed','palette',rebuiltPalette);
const currentMesh=assemblyRenderer.activeOnly.data.slice();
assert.ok(assemblyRenderer.reconstructedMesh.count);
assert.deepEqual(Array.from(assemblyRenderer.reconstructedMesh.data.slice(6,9)),[1,0,1]);
rebuiltPalette[1]='#00ffff';
setViewAppearance('reconstructed','palette',rebuiltPalette);
assert.deepEqual(Array.from(assemblyRenderer.reconstructedMesh.data.slice(6,9)),[0,1,1]);
assert.deepEqual(assemblyRenderer.activeOnly.data,currentMesh);
assert.deepEqual(getViewAppearance('active').palette,currentPalette);
assemblyRenderer.draw();
assemblyRenderer.setState(assemblyFixture);
assert.equal(assemblyRenderer.reconstructedMesh.count,0);
console.log('PASS: independent reconstructed-piece palette and turn geometry, current-piece isolation and cleanup.');

{
  const {wireframePackets}=await import('../dist/render/wireframes.js');
  const {outlineGroups}=await import('../dist/render/outline-mask.js');
  const S=assemblySnapshot, state=assemblyFixture.slice();
  state[S.PIECE]=5;state[S.ACTIVE]=240; // Z on the left face, S required
  state[S.FLOATING]=106954752; // Z on the opposite face
  state.rebuildIds=new Uint32Array(27);state.groupRequirements=new Uint32Array(27);
  for(let i=0;i<27;i++)if(state[S.FLOATING]&(1<<i)){
    state.rebuildIds[i]=7;state.groupRequirements[i]=1<<5;state[S.REBUILD_COLORS+i]=6;
  }
  for(const id of ['active','reconstructed']){
    for(const [key,value] of Object.entries({whole:'whole',fragments:'cubies',modelShape:'angular',
      opacity:0,outlineWhole:1,outlineFragments:1,wireMergeWhole:1,wireMergeSet:0,showWrongShapes:1}))
      setViewAppearance(id,key,value);
  }
  const {gl,canvas}=assemblyRenderer;
  const getParameter=gl.getParameter;
  gl.getParameter=key=>key===gl.VIEWPORT?[0,0,canvas.width,canvas.height]:getParameter.call(gl,key);
  const groupCount=()=>{
    assemblyRenderer.draw();
    const packets=[assemblyRenderer.activeOnly,assemblyRenderer.centers,assemblyRenderer.reconstructedMesh]
      .filter(t=>t.count).map(target=>({id:'active',target,type:assemblyRenderer.gl.TRIANGLES,
        appearanceId:target===assemblyRenderer.reconstructedMesh?'reconstructed':'active'}));
    const draws=wireframePackets(assemblyRenderer,packets);
    assert(draws.filter(d=>!d.wire).every(d=>d.opacity===0));
    return ['active','reconstructed'].map(id=>outlineGroups(draws.filter(d=>d.wire?.outline && d.appearanceId===id)).length);
  };
  assemblyRenderer.setState(state);
  assert.deepEqual(groupCount(),[1,1]);
  setViewAppearance('active','showWrongShapes',0);
  setViewAppearance('reconstructed','showWrongShapes',0);
  assert.deepEqual(groupCount(),[4,1],'A wrong current piece does not invalidate a correct reconstruction');
  state[S.PIECE]=11;state.groupRequirements.fill(1<<4);
  assemblyRenderer.setState(state,pose);
  assert.deepEqual(groupCount(),[1,4],'Free S/Z accepts Z while the released S rejects it');
  setViewAppearance('reconstructed','showWrongShapes',1);
  assert.deepEqual(groupCount(),[1,1]);
  const {gameCellStickers}=await import('../dist/ui/face-map.js');
  const spatial=assemblyFixture.slice();
  setViewAppearance('active','fragments','solids');
  for(const [piece,inventory,fit] of [[7,1563,523],[8,16915,531],[9,16921,537]]){
    spatial[S.PIECE]=piece;spatial[S.ACTIVE]=inventory;
    assemblyRenderer.setState(spatial);
    assert.deepEqual(groupCount(),[piece===7?3:2,0]);
    assert.equal(assemblyRenderer.activeOnly.wireGroups.find(r=>r.category==='wireWhole').shape,fit);
    const stickers=gameCellStickers(spatial);
    for(let i=0;i<27;i++)if(inventory&(1<<i)){
      assert.equal(stickers[i].kind,fit&(1<<i)?'filled':'ball');
    }
  }
  spatial[S.PIECE]=8;
  assemblyRenderer.setState(spatial);
  assert.deepEqual(groupCount(),[5,0],'A left screw cannot satisfy a right screw request');
  setViewAppearance('active','showWrongShapes',1);
  assert.deepEqual(groupCount(),[2,0]);
  spatial[S.PIECE]=7;spatial[S.ACTIVE]=pair[0]|pair[1];
  for(const mask of pair){
    assemblyRenderer.preview=mask;
    assemblyRenderer.setState(spatial);
    assert.equal(assemblyRenderer.activeOnly.wireGroups.find(r=>r.category==='wireWhole').shape,mask);
  }
  assemblyRenderer.preview=0;
  const {resetViewAppearance}=await import('../dist/ui/view-appearance.js');
  resetViewAppearance('active');resetViewAppearance('reconstructed');
  gl.getParameter=getParameter;
  assemblyRenderer.setState(assemblyFixture);
  console.log('PASS: independent whole and fragment silhouettes for mirrored active and reconstructed pieces.');
}
const stateBeforeStyles=context.engine.exportState();
for(const shape of ['angular','jelly','gameboy','text']){
  setViewAppearance('active','modelShape',shape);
  for(const effect of ['jelly','dither','matte','crystal','hologram','cel','ascii','arcade','film','needlework','ocean','etch','prism','porcelainPrint']){
    setViewAppearance('active','effect',effect);
    assemblyRenderer.draw();
    assert.ok(assemblyRenderer.programs.size<=6);
    assert.equal(getViewAppearance('active').modelShape,shape);
    assert.equal(getViewAppearance('active').effect,effect);
  }
}
assert.deepEqual(context.engine.exportState(),stateBeforeStyles);
console.log('PASS: all profile model shapes and effects render without changing the game.');
