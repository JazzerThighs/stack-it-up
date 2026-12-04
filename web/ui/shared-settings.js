import {openSettingsPage,reopenSettingsPage,refreshSettingsPages} from './settings-pages.js';
import {explorerSettingsRoutes} from './explorer-settings-routes.js';

let menu;
export function initializeSharedSettings({loadExplorer}) {
  const dialog=document.getElementById('settingsDialog');
  let loading;
  dialog.addEventListener('loadexplorersettings',async ()=>{
    if(loading)return;
    dialog.setAttribute('aria-busy','true');
    try {loading=Promise.resolve().then(loadExplorer);await loading;}
    catch(error){
      const status=dialog.querySelector('.explorer-load-status') || document.createElement('p');
      status.className='explorer-load-status';status.setAttribute('role','alert');
      status.textContent='Explorer settings could not load. Select the setting to retry. '+error.message;
      dialog.append(status);
    } finally {loading=null;dialog.removeAttribute('aria-busy');}
  });
  menu={dialog,open(page){
    if(!dialog.open)dialog.showModal();
    if(page)openSettingsPage(page);else reopenSettingsPage();
  }};
  return menu;
}

// Keep controller lookups restricted to Explorer-owned controls after relocation.
export function settingsScope(root) {
  let slots=[];
  return {
    host:root.host,
    getElementById:id=>root.getElementById(id)||slots.map(slot=>slot.querySelector('#'+id)).find(Boolean),
    querySelector:selector=>root.querySelector(selector)||slots.map(slot=>slot.querySelector(selector)).find(Boolean),
    querySelectorAll:selector=>[...root.querySelectorAll(selector),...slots.flatMap(slot=>[...slot.querySelectorAll(selector)])],
    attachSettings(targets){slots=targets;},
  };
}

export function attachExplorerSettings(root,scope) {
  if(!menu)return;
  const slots=[];
  for(const route of explorerSettingsRoutes){
    const field=root.querySelector(route.source);
    const slot=document.getElementById(route.id+'Controls');
    slot.replaceChildren(...[...field.children].filter(child=>!child.matches('legend,summary')));
    slots.push(slot);
  }
  scope.attachSettings(slots);
  const panel=root.getElementById('settingsPanel');
  panel.open=false;panel.hidden=true;
  const updateViews=()=>{
    const fixed=scope.getElementById('familyExploreMode').checked || scope.getElementById('practiceMode').checked;
    for(const id of ['showSolved','showScrambled'])scope.getElementById(id).disabled=fixed;
  };
  updateViews();
  menu.dialog.addEventListener('toggle',updateViews);
  menu.dialog.querySelector('.explorer-load-status')?.remove();
  refreshSettingsPages();
}
export function openSharedSettings(page){return menu?.open(page);}
