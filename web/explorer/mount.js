import {settingsScope,attachExplorerSettings} from '../ui/shared-settings.js';
// A scoped DOM subtree, not an iframe: both apps keep their live state.
export async function mountExplorer(host, onProgress) {
  if (host.explorerReady) return host.explorerReady;
  host.explorerReady = (async () => {
    host.textContent = 'Loading packing explorer…';
    const response = await fetch(new URL('./index.html', import.meta.url));
    if (!response.ok) throw Error('Unable to load packing explorer');
    const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
    const app = parsed.querySelector('.app');
    if (!app) throw Error('Explorer layout is missing');
    const root = host.shadowRoot || host.attachShadow({mode:'open'});
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = new URL('./style.css', import.meta.url).href;
    const layout = document.createElement("link");
    layout.rel = "stylesheet"; layout.href = new URL("./workspace.css", import.meta.url).href;
    const settings = document.createElement('link');
    settings.rel = 'stylesheet'; settings.href = new URL('../ui/settings-components.css', import.meta.url).href;
    const maps = document.createElement('link');
    maps.rel = 'stylesheet'; maps.href = new URL('../ui/sticker-grid.css', import.meta.url).href;
    root.replaceChildren(css, layout, settings, maps, app);
    host.textContent = '';
    const { initializeExplorer } = await import('./script.js');
    const scope=settingsScope(root);
    const explorer = await initializeExplorer(scope,{sharedSettings:true,onProgress,dataset:new URLSearchParams(globalThis.location?.search || "").get("packings")==="classic"?"classic":undefined});
    host.physicalTurnTarget = (screen, useTarget) => explorer.views.physicalTurnTarget(screen, useTarget);
    host.selectScreen=async screen=>{
      const family=scope.getElementById('familyExploreMode'),practice=scope.getElementById('practiceMode');
      const next=screen==='solver';
      if(family.checked===!next&&practice.checked===next)return;
      family.checked=!next;practice.checked=next;
      await (next?practice:family).onchange();
    };
    attachExplorerSettings(root,scope);
  })().catch(error => {
    host.explorerReady = null;
    if (host.shadowRoot) host.shadowRoot.textContent = error.message + ". Switch back to the game and retry.";
    host.textContent = error.message + '. Switch back to the game and retry.';
    throw error;
  });
  return host.explorerReady;
}
