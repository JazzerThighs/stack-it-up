import {bindPackingReference} from '../platform/documents.js';
import {bindPrintKit} from '../explorer/print-kit/menu.js';
import {openSettingsPage,reopenSettingsPage} from './settings-pages.js';
import {bindExplorerPreferences} from './explorer-preferences.js';

let menu;
export function initializeSharedSettings({loadExplorer,captureGame}) {
  const dialog=document.getElementById('settingsDialog');
  bindExplorerPreferences(document);
  bindPrintKit(document,async()=>{
    if(!document.getElementById('gamePage').hidden)return captureGame(false);
    if(!document.getElementById('freePage').hidden)return captureGame(true);
    const explorer=await loadExplorer();
    return explorer.views.capturePrintKit();
  });
  for(const id of ['showSolved','showScrambled']){
    const input=document.getElementById(id);
    input.disabled=true;input.title='Available in standalone Explorer when browsing target and scrambled cubes.';
  }
  bindPackingReference(document,async()=>(await loadExplorer()).views.packingSource);
  const button=document.getElementById('familyExportModel');
  button.onclick=async()=>{
    button.disabled=true;
    const status=document.getElementById('familyExportStatus');
    try{
      status.textContent='Preparing model…';
      const explorer=await loadExplorer();
      await explorer.views.exportModel(document);
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  };
  menu={open(page){
    if(!dialog.open)dialog.showModal();
    if(page)openSettingsPage(page);else reopenSettingsPage();
  }};
  return menu;
}
export function openSharedSettings(page){return menu?.open(page);}
