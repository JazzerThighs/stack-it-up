import {addLayerHint} from './setting-hints.js';
import {startupDefaults} from './startup-defaults.js';
import {assemblyUsesSolids} from '../render/assembly.js';
import {displaySettings,initializeDisplayControls} from './display-settings.js';
import {jellyStyleKey} from '../render/visual-settings.js';
import {initializeSettingsPages,openSettingsPage,refreshSettingsPages} from './settings-pages.js';
import {refreshGameplay} from './gameplay-settings.js';
import {S} from '../engine/snapshot.js';
import {refreshSettingsAvailability} from './settings-availability.js';
import {solidStyleKey} from '../render/identity-solids.js';
import {visualSettings} from '../render/visual-settings.js';
import {controlSettings} from '../input/control-settings.js';
import {viewport} from './viewport-preferences.js';
import {subscribePalette} from '../render/palette.js';
import {subscribeVisualSettings} from "../render/visual-settings.js";
const $ = (id) => document.getElementById(id);
let context;
export function refreshSettings() {
  refreshSettingsAvailability(document);
  refreshGameplay(document,{starting:!!context?.settingUp,busy:!!context?.busy,state:context?.state});
  const status = $('rulesEditStatus');
  const pending = !context?.settingUp && context?.state?.[S.PENDING_FACES];
  const busy = !context?.settingUp && context?.busy;
  status.hidden = !pending && !busy;
  status.textContent = pending ? 'Choose a placement to edit rules.' : busy ? 'Finish the move to edit rules.' : '';
  refreshSettingsPages();
}
const defaultLayers = [
  ["arrows", "Arrow buttons"],
  ["arrowGuides", "Arrow guide lines"],
  ["labels", "Face letters"],
  ["dragArrows", "Ring move letters & direction marks"],
  ["hoverOutline", "Affected cubie silhouettes"],
  ["slices", "Hovered slice rings"],
  ["hints", "Placement markers"],
  ["choice", "Placement choice outline"],
  ["recent", "Last placed piece ghost"],
  ["overlaps", "Overlap marks"],
  ["outlines", "Active cubie outlines"],
  ["grid", "Cube grids"],
  ["centers", "Active centers"],
  ["floating", "White floating fragments"],
  ["active", "Active cubies"],
  ["stack", "Placed stack"],
  ["empty", "Empty cells"],
];
const initialLayers=startupDefaults.layerOrder;
if(new Set(initialLayers).size!==defaultLayers.length||defaultLayers.some(([id])=>!initialLayers.includes(id)))throw Error('Startup layerOrder must contain every rendering layer exactly once.');
export const getLayerOrder = () => viewport.values.layerOrder;
export function renderLayerSettings(focusId = null) {
  const {customLayers:custom,layerOrder}=viewport.values;
  const list = $("renderLayers");
  list.setAttribute("aria-disabled", String(!custom));
  const rows = layerOrder.map((id, index) => {
    const row = document.createElement("li"),
      name = document.createElement("span");
    name.textContent = defaultLayers.find((p) => p[0] === id)[1];
    addLayerHint(name);
    row.append(name);
    for (const [delta, label] of [
      [-1, "Up"],
      [1, "Down"],
    ]) {
      const b = document.createElement("button");
      b.textContent = label === "Up" ? "↑" : "↓";
      b.setAttribute(
        "aria-label",
        `Move ${name.textContent} ${label.toLowerCase()}`,
      );
      b.disabled =
        !custom || index + delta < 0 || index + delta >= layerOrder.length;
      b.onclick = () => {
        const next = index + delta;
        const reordered=layerOrder.slice();
        [reordered[index], reordered[next]] = [
          layerOrder[next],
          layerOrder[index],
        ];
        viewport.set('layerOrder',reordered);
        renderLayerSettings(id);
        $("layerOrderStatus").textContent =
          `${name.textContent}: position ${next + 1}`;
        refreshSettings();
        context.invalidate();
      };
      row.append(b);
      if (focusId === id && !b.disabled) requestAnimationFrame(() => b.focus());
    }
    return row;
  });
  list.replaceChildren(...rows);
}
export function initializeSettings(value) {
  context = value;
  $('settingsDialog').addEventListener('change',refreshSettings);
  for (const id of ['gameRules','controlSettings','viewportSettings','infoSettings']) {
    $('nav' + id).onclick = () => {
      openSettingsPage(id);
    };
  }
  initializeDisplayControls(document,key=>{if(key==='activePieces')for(const r of context.renderers)r.rebuildSolidIdentities=assemblyUsesSolids(displaySettings.activePieces);if(key==='overlapThickness')for(const r of context.renderers)r.updateOverlapMarks();if(key==='activePieces'||key==='stackPieces')for(const r of context.renderers){if(r.sourceMesh)r.setMesh(r.sourceMesh);if(r.state)r.setState(r.state,r.animation);}refreshSettings();context.invalidate();});

  let cornerO=jellyStyleKey();
  subscribeVisualSettings(()=>{
    if(cornerO!==jellyStyleKey()){cornerO=jellyStyleKey();for(const r of context.renderers){if(r.sourceMesh)r.setMesh(r.sourceMesh);if(r.state)r.setState(r.state,r.animation);}}
    for(const r of context.renderers) {
      if(r.solidStyle!==solidStyleKey()){if(r.sourceMesh&&assemblyUsesSolids(displaySettings.stackPieces))r.setMesh(r.sourceMesh);r.solidStyle=solidStyleKey();r.solidGray=!!visualSettings.solidGray;if(r.state)r.setState(r.state,r.animation);}
    }
    refreshSettings();
    context.invalidate();
  });
  subscribePalette(() => {
    for (const r of context.renderers) r.stackEvent = null;
    context.invalidateMesh();
    if (context.state) context.update();
  });
  $('resetLayers').onclick = () => {
    viewport.patch({layerOrder:startupDefaults.layerOrder,customLayers:startupDefaults.game.customLayers});
  };
  viewport.subscribe(key=>{
    if(!key || key==='customLayers'){
      renderLayerSettings();
      refreshSettings();
      context.invalidate();
    }
  });
  renderLayerSettings();
  initializeSettingsPages();
  viewport.subscribe(key=>{if(!key || ['animations','controlGrid','stackGrid','combinedGrid','rearGridOnly','activeOutlines','xray'].includes(key))syncDisplaySettings();});
}
export function syncDisplaySettings() {
  for (const r of context.renderers) {
    const appearance = startupDefaults.game.pieceAppearance || "jelly";
    r.canvas.dataset.appearance = appearance;
    const modelShape = startupDefaults.game.modelShape || "angular";
    if (r.appearance !== appearance || r.modelShape !== modelShape) {
      r.appearance = appearance;
      r.modelShape = modelShape;
      r.stackEvent = null;
      if (r.sourceMesh) r.setMesh(r.sourceMesh);
      if (r.state) r.setState(r.state,r.animation);
    }
    r.xray=viewport.values.xray;
    r.perspective = controlSettings.perspectiveCamera;
    const shapeChanged = r.activeSpheres !== startupDefaults.game.activeSpheres || r.rebuildSolidIdentities!==assemblyUsesSolids(displaySettings.activePieces);
    r.rebuildSolidIdentities=assemblyUsesSolids(displaySettings.activePieces);
    r.activeSpheres = startupDefaults.game.activeSpheres;
    if (shapeChanged && r.state) r.setState(r.state, r.animation);
    r.rearGridOnly = viewport.values.rearGridOnly;
    r.gridKey = null;
    r.activeOutlines = viewport.values.activeOutlines;
    r.breathing = context.animations.checked;
    r.controlGrid = viewport.values.controlGrid;
    r.stackGrid = viewport.values.stackGrid;
    r.combinedGrid = viewport.values.combinedGrid;
    r.activeOpacity = 1 - Number(startupDefaults.game.activeTransparency) / 100;
    r.centerOpacity = 1 - Number(startupDefaults.game.centerTransparency) / 100;
    r.stackOpacity = 1 - Number(startupDefaults.game.stackTransparency) / 100;
  }
  refreshSettings();
  context.invalidate();
}
