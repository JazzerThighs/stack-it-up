import {cancelBoardPointer,checkBoardPointer} from '../input/board-pointer.js';

// Use the visible height for the keyboard. Pinch zoom must keep the original
// document geometry so it can still pan over the entire board.
export function visibleFrame(win) {
  const view=win.visualViewport;
  if(!view || view.scale>1.01 || !view.height)return {top:0,height:win.innerHeight};
  return {top:Math.max(0,Math.round(view.offsetTop||0)),height:Math.min(win.innerHeight,Math.round(view.height))};
}

export function stageLayout(width,height) {
  const docked=(width>=540 && height<=490) || (width>=1000 && width>=1.5*height);
  const tools=docked?Math.min(342,Math.max(284,width*0.4)):0;
  return {docked,vertical:height>width-tools};
}

export function bindLayout({root=document,win=globalThis,invalidate}) {
  const main=root.documentElement||root.querySelector('main'),bar=root.querySelector('.topbar');
  const stages=[...root.querySelectorAll('.views')];
  const explorer=root.getElementById('explorer');
  let last='';
  function measureWindow(){
    const {top,height}=visibleFrame(win);
    if(!height)return;
    const key=[top,height,win.innerWidth].join('/');
    if(last===key)return;
    if(last)cancelBoardPointer();
    last=key;
    main.style.setProperty('--shell-height',height+'px');
    main.style.setProperty('--shell-top',top+'px');
    invalidate();
  }
  function layout(){
    if(bar.offsetHeight)main.style.setProperty('--bar-height',bar.offsetHeight+'px');
    for(const stage of stages){
      const {width,height}=stage.getBoundingClientRect();
      if(!width||!height)continue;
      const {docked,vertical}=stageLayout(width,height);
      stage.classList.toggle('docked',docked);
      stage.classList.toggle('vertical',vertical);
      stage.classList.toggle('narrow-hud',docked || width<=480);
    }
    checkBoardPointer();
    invalidate();
  }
  const observer=new ResizeObserver(layout);
  for(const node of [bar,explorer,...stages,...root.querySelectorAll('.viewport > canvas:not(.labels)')])
    observer.observe(node);
  win.addEventListener?.('resize',measureWindow);
  win.visualViewport?.addEventListener('resize',measureWindow);
  win.visualViewport?.addEventListener('scroll',measureWindow);
  measureWindow();
  layout();
  return ()=>{
    observer.disconnect();
    win.removeEventListener?.('resize',measureWindow);
    win.visualViewport?.removeEventListener('resize',measureWindow);
    win.visualViewport?.removeEventListener('scroll',measureWindow);
  };
}
