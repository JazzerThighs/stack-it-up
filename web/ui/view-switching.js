import {viewport} from './viewport-preferences.js';
// DOM adapters for game split animation and application tabs. Session state stays alive.
export function bindGameViewSwitching({$,getRenderers,animations,refreshSettings,syncFaceMapLayout}) {
  // Each page keeps its layout across tab switches. Let the game continue
  // managing conditional controls while the compact toolbar is showing.
  for(const game of ['game','free']){
    const page=$(game+'Page'),toggle=$(game+'HudToggle');
    toggle.onclick=()=>{
      const compact=page.dataset.hud!=='compact';
      page.dataset.hud=compact?'compact':'full';
      toggle.textContent=compact?'Full HUD':'Compact HUD';
      toggle.setAttribute('aria-expanded',String(!compact));
    };
  }
  let transitioning = false;
  viewport.subscribe(key => {
    if (key === 'stageFaceMap' || key === 'combined' && !transitioning) syncFaceMapLayout();
  });
  $('viewMode').onclick = () => {
    if (transitioning) return;
    if (viewport.values.stageFaceMap) {
      viewport.set('stageFaceMap', false);
      return;
    }
    const views = document.querySelector('.views');
    const control = getRenderers()[0];
    const combined = !viewport.values.combined;
    transitioning = true;
    viewport.set('combined', combined);
    refreshSettings();
    // Draw the stack on its own canvas until the layout transition finishes.
    control.combined = false;
    control.setState(control.state, control.animation);
    const reduced = !animations.checked || matchMedia('(prefers-reduced-motion: reduce)').matches;
    views.classList.add(reduced ? 'view-instant' : 'view-moving');
    void views.offsetWidth;
    views.classList.toggle('combined', combined);
    const finish = () => {
      transitioning = false;
      views.classList.remove('view-moving');
      syncFaceMapLayout();
    };
    if (reduced) {
      finish();
      requestAnimationFrame(() => views.classList.remove('view-instant'));
      return;
    }
    const start = performance.now();
    const frame = now => {
      getRenderers().forEach(r => r.draw());
      if (now - start < 420) requestAnimationFrame(frame);
      else finish();
    };
    requestAnimationFrame(frame);
  };
}
export function bindApplicationTabs({$,mountExplorer,packingProgress,startupCheck,startupError,invalidate,setupGame,setupFreeGame,
  selecting,selected,catalogFailed}) {
  let revision=0;
  const screens=[['gameTab','game','Stack It Up Game'],['explorerTab','explorer','Explorer'],['solverTab','solver','Solver'],['freeTab','free','Free Placement Game']];
  async function selectApplication(value) {
    const screen=typeof value==='boolean'?(value?'explorer':'game'):value;
    const token=++revision,explorer=screen==='explorer'||screen==='solver';
    selecting?.(screen);
    document.querySelector('main').classList.toggle('explorer-active',explorer);
    $('freePage').hidden=screen!=='free';$('gamePage').hidden=screen!=='game';$('explorerPage').hidden=!explorer;
    for(const id of ['navinfoSettings','infoSettings']) $(id).hidden=screen==='free';
    $('explorerPage').setAttribute('aria-labelledby',screen==='solver'?'solverTab':'explorerTab');
    for(const [id,name]of screens){const button=$(id);button.setAttribute('aria-current',name===screen?'page':'false');button.setAttribute('aria-selected',String(name===screen));button.tabIndex=0;}
    const title=screens.find(s=>s[1]===screen)[2];
    $('screenSelect').textContent=title+' ▾';
    $('screenSelect').dataset.short={game:'Game',explorer:'Explorer',solver:'Solver',free:'Free'}[screen];
    $('screenSelect').setAttribute('aria-label',title+' ▾');
    $('screenMenu').hidden=true;$('screenSelect').setAttribute('aria-expanded','false');
    if(!explorer){
      try {
        if(screen==='free')setupFreeGame?.();
        else {invalidate();setupGame();}
        selected?.(screen);
      }catch(error){startupError(error);}
      return;
    }
    try {
      await ($('explorer').explorerReady||mountExplorer($('explorer'),packingProgress));
      if(token!==revision)return;
      await $('explorer').selectScreen?.(screen);
      if(token!==revision)return;
      startupCheck('explorer','Packing data, controls and cube views ready',true);
      selected?.(screen);
    }catch(error){
      if(token!==revision)return;
      if(catalogFailed)catalogFailed(screen,error);
      else startupError(error);
    }
  }
  for(const [id,screen]of screens){
    $(id).onclick=()=>selectApplication(screen);
    $(id).addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();$('screenMenu').hidden=true;$('screenSelect').setAttribute('aria-expanded','false');$('screenSelect').focus();return;}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
      event.preventDefault();const i=screens.findIndex(s=>s[0]===id),next=event.key==='Home'?0:event.key==='End'?screens.length-1:(i+screens.length+(event.key==='ArrowDown'?1:-1))%screens.length;
      $(screens[next][0]).focus();
    });
  }
  $('screenSelect').onclick=()=>{const open=$('screenMenu').hidden;$('screenMenu').hidden=!open;$('screenSelect').setAttribute('aria-expanded',String(open));};
  $('screenSelect').addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('screenMenu').hidden){event.preventDefault();$('screenMenu').hidden=true;$('screenSelect').setAttribute('aria-expanded','false');}
    if(event.key==='ArrowDown'){event.preventDefault();$('screenMenu').hidden=false;$('screenSelect').setAttribute('aria-expanded','true');$('gameTab').focus();}});
  document.addEventListener('click',event=>{if(!event.target.closest?.('.screen-picker')){$('screenMenu').hidden=true;$('screenSelect').setAttribute('aria-expanded','false');}});
  return selectApplication;
}
