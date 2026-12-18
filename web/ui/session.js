import {addShareAction} from '../platform/documents.js';
import {startupDefaults} from './startup-defaults.js';
import {viewport} from './viewport-preferences.js';
import {openSettingsPage} from './settings-pages.js';
import {gameplayIds,refreshGameplay,validateGameplay} from './gameplay-settings.js';
import {nextGamePool,poolIds} from './queue-preferences.js';
export function initializeSession({model, update, newGame, clearAnimations, isBusy, save}) {
  const $ = id => document.getElementById(id);
  const draft=id=>$('setup-'+id);
  const draftRoot={getElementById:draft};
  const switches=[...gameplayIds,'sliceGravity'];
  function showPool(){
    for(const id of poolIds)$(id).checked=nextGamePool.values[id];
  }
  for(const id of poolIds)$(id).onchange=()=>nextGamePool.set(id,$(id).checked);
  nextGamePool.subscribe(showPool);
  showPool();
  function setup() {
    if (!model.beginSetup()) return;
    $("setupCancel").hidden=!model.started;
    for(const id of switches)draft(id).checked=$(id).checked;
    for(const id of poolIds)draft(id).checked=nextGamePool.values[id];
    draft('chooseNext').checked=model.chooseNext;
    for(const id of ['debugCurrent','debugHeld'])draft(id).value=startupDefaults.game[id];
    draft('piecePoolNote').textContent=$('piecePoolNote').textContent;
    draft('gameplayValidation').textContent='';
    refreshGameplay(draftRoot,{starting:true});
    $("setupDialog").showModal();
    openSettingsPage("gameplaySettings",true);
  }
  $("setupDialog").addEventListener("cancel", e => { e.preventDefault(); if(model.started) $("setupCancel").onclick(); });
  $('setupRules').onchange=event=>{
    validateGameplay(draftRoot,event.target.id.slice(6));
    refreshGameplay(draftRoot,{starting:true});
  };
  $('setupDialog').addEventListener('close',()=>{if(!$('setupDialog').open)model.leaveSetup();});
  $("setupCancel").onclick = () => {model.leaveSetup();$("setupDialog").close();};
  $("setupStart").onclick = async () => {
    if(!model.starting)return;
    if(!poolIds.some(id=>draft(id).checked)){
      draft('piecePoolNote').textContent="Select at least one queue piece.";openSettingsPage("piecePoolOptions",true);return;
    }
    validateGameplay(draftRoot);
    const edited=poolIds.filter(id=>nextGamePool.values[id]!==draft(id).checked);
    if(edited.length)nextGamePool.patch(Object.fromEntries(edited.map(id=>[id,draft(id).checked])));
    model.setChooseNext(draft('chooseNext').checked);
    syncTheory();
    model.leaveSetup();model.resume();$("setupDialog").close();
    await newGame(draft);
  };
  $("new").onclick = () => { $("settingsDialog").close(); setup(); };
  $("overNew").onclick = () => {if(viewport.values.topOutNewGame)setup();};
  function syncTheory(){
    $('chooseNext').checked=model.chooseNext;
    $('nextPieceControls').hidden=!model.chooseNext || !model.canChooseNext;
  }
  $('chooseNext').onchange=()=>{model.setChooseNext($('chooseNext').checked);syncTheory();save();};
  $("setNextPiece").onclick = () => {
    if (model.setNext(Number($("nextPiece").value))) update("Next queued piece changed. Undo restores it.");
  };
  $("shareState").onclick = () => {
    if (isBusy()) return;
    const text=model.share();if(text===null)return;
    $("stateText").value=text;
    $("stateStatus").textContent = "Copy this complete state, or paste a shared state to load. Loading can be undone.";
    $("stateDialog").showModal();
  };
  $("stateClose").onclick = () => $("stateDialog").close();
  addShareAction($("copyState"),()=>$("stateText").value,$("stateStatus"));
  $("copyState").onclick = async () => {
    try { await navigator.clipboard.writeText($("stateText").value); $("stateStatus").textContent = "State copied."; }
    catch { $("stateText").focus(); $("stateText").select(); $("stateStatus").textContent = "Clipboard unavailable. The state is selected; copy it manually."; }
  };
  $("loadState").onclick = () => {
    if (isBusy()) return;
    try {
      const data=model.load($("stateText").value);if(!data)return;
      clearAnimations(); model.resume();
      syncTheory();
      update("Shared state loaded. Undo returns to your previous puzzle.");
      $("stateDialog").close();
    } catch (e) { $("stateStatus").textContent = e.message; }
  };
  return {setup, resume(chooseNext=false) { model.resume(); model.setChooseNext(chooseNext); syncTheory(); }, get starting() {return model.starting;}, get started() {return model.started;}, syncTheory};
}
