// Move from the title bar so sliders, search and ordinary scrolling stay native.
export function bindSettingsDrag(panel,handle){
  const spacious=globalThis.matchMedia?.('(min-width: 900px)');
  if(!spacious || !handle)return;
  let drag;
  function place(x,y){
    const rect=panel.getBoundingClientRect();
    panel.style.setProperty('--settings-left',Math.max(0,Math.min(x,innerWidth-rect.width))+'px');
    panel.style.setProperty('--settings-top',Math.max(0,Math.min(y,innerHeight-rect.height))+'px');
    panel.dataset.positioned='';
  }
  handle.addEventListener('pointerdown',event=>{
    if(!spacious.matches || !event.isPrimary || event.button!==0 || event.target.closest('button,input,select,a'))return;
    const rect=panel.getBoundingClientRect();
    drag={id:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
    handle.setPointerCapture(event.pointerId);
    window.addEventListener('pointermove',move);
    window.addEventListener('pointerup',finish);
    window.addEventListener('pointercancel',finish);
    window.addEventListener('blur',stop);
    event.preventDefault();
  });
  function move(event){
    if(drag?.id===event.pointerId)place(event.clientX-drag.x,event.clientY-drag.y);
  }
  function finish(event){if(drag?.id===event.pointerId)stop();}
  function stop(){
    if(drag && handle.hasPointerCapture(drag.id))handle.releasePointerCapture(drag.id);
    drag=null;
    window.removeEventListener('pointermove',move);
    window.removeEventListener('pointerup',finish);
    window.removeEventListener('pointercancel',finish);
    window.removeEventListener('blur',stop);
  }
  function resize(){
    if(!spacious.matches || !panel.getClientRects().length){
      stop();delete panel.dataset.positioned;
    }else if(panel.hasAttribute('data-positioned')){
      const rect=panel.getBoundingClientRect();
      place(rect.left,rect.top);
    }
  }
  window.addEventListener('resize',resize);
}
