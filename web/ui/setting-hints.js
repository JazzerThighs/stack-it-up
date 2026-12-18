import {settingIds} from './setting-ids.generated.js';
import {authoredSetting} from './setting-default.js';
import {appearanceViews} from './view-appearance.js';

// The profile SID locates the override object. A second SID, when present,
// locates the shared value that seeds an uncustomized field.
function sharedKey(view,field){
  const entry=appearanceViews.find(([id])=>id===view);
  if(!entry)return;
  if(['whole','fragments','extras'].includes(field))return 'display.'+entry[2];
  if(field==='size')return 'display.'+entry[3];
  if(field.startsWith('palette['))return 'palette.'+'OTLJSZBDF'[Number(field.slice(8,-1))-1];
  const game=['active','reconstructed','stack'].includes(view);
  if(field==='modelShape'||field==='effect')return (game?'game.':'explorer.')+(field==='effect'?'pieceAppearance':field);
  if(/^opacity(Whole|Fragments|Extras)$/.test(field))
    return game?(view==='stack'?'game.stackTransparency':'game.activeTransparency'):'explorer.targetTransparency';
  return 'appearance.'+field;
}

export function settingReference(input,scope){
  const {id='',dataset={}}=input;
  const match=/^viewAppearance([A-Za-z]+)-(.+)$/.exec(id);
  let key,field,shared;
  if(match){
    key='viewAppearance.'+match[1];
    field=dataset.profileField||match[2];
    if(field==='palettePreset')field='palette';
    if(field==='galleryCategory')field=input.value||'effect';
    shared=sharedKey(match[1],field);
  }else{
    key=authoredSetting(id,scope)?.path;
    if(id==='canonicalColors')shared='explorer.positionalColors';
  }
  const sid=settingIds[key];
  if(!sid)return;
  return {sid,path:field?key+'.'+field:key,shared:settingIds[shared]?shared:undefined};
}

function describe(marker,{sid,path,shared}){
  const base=shared?'Shared SID '+settingIds[shared]+' · '+shared:'';
  marker.dataset.sid=String(sid);
  marker.dataset.settingPath=path;
  marker.dataset.sharedDefault=base;
  marker.dataset.searchTerms='SID '+sid+' '+path+' '+base;
  marker.setAttribute('aria-label','Setting ID '+sid+', '+path);
}

function makeMarker(ref){
  // These live inside several kinds of label, including wrapping checkboxes.
  // Keep a second labelable form control out of the label.
  const marker=document.createElement('span');
  marker.className='setting-hint';
  marker.setAttribute('role','button');
  marker.setAttribute('tabindex','0');
  marker.setAttribute('aria-expanded','false');
  describe(marker,ref);
  return marker;
}

export function addLayerHint(caption){
  caption.append(makeMarker({sid:settingIds.layerOrder,path:'layerOrder'}));
}

let active;
export function dismissSettingHint(){
  if(!active)return false;
  const {marker,tip,events}=active;
  active=null;
  events.abort();
  marker.setAttribute('aria-expanded','false');
  marker.removeAttribute('aria-describedby');
  tip.remove();
  return true;
}

function show(container,marker,pin=false){
  if(active?.marker===marker){
    if(pin)active.pinned=true;
    return;
  }
  dismissSettingHint();
  const tip=document.createElement('div');
  tip.className='setting-tooltip';
  tip.id='setting-id-tooltip';
  tip.setAttribute('role','tooltip');
  tip.setAttribute('popover','manual');
  const title=document.createElement('strong'),path=document.createElement('span');
  title.textContent='SID '+marker.dataset.sid;
  path.textContent=marker.dataset.settingPath;
  tip.append(title,path);
  if(marker.dataset.sharedDefault){
    const base=document.createElement('small');
    base.textContent=marker.dataset.sharedDefault;tip.append(base);
  }
  container.append(tip);
  tip.showPopover?.();
  marker.setAttribute('aria-expanded','true');
  marker.setAttribute('aria-describedby',tip.id);
  const anchor=marker.getBoundingClientRect(),box=tip.getBoundingClientRect();
  const v=window.visualViewport,left=v?.offsetLeft||0,top=v?.offsetTop||0;
  const right=left+(v?.width||innerWidth),bottom=top+(v?.height||innerHeight);
  const x=Math.max(left+6,Math.min(anchor.left+anchor.width/2-box.width/2,right-box.width-6));
  const y=anchor.bottom+box.height+12<=bottom?anchor.bottom+5:anchor.top-box.height-5;
  // Also account for a transformed settings panel on WebViews without popovers.
  tip.style.left=(x-box.left)+'px';
  tip.style.top=(Math.max(top+6,y)-box.top)+'px';
  const events=new AbortController(),options={signal:events.signal,capture:true};
  active={marker,tip,events,pinned:pin};
  document.addEventListener('pointerdown',event=>{
    const path=event.composedPath();
    if(!path.includes(marker)&&!path.includes(tip))dismissSettingHint();
  },options);
  for(const type of ['resize','scroll','blur'])window.addEventListener(type,event=>{
    if(type!=='blur'||event.target===window)dismissSettingHint();
  },options);
  container.addEventListener('scroll',dismissSettingHint,options);
  container.addEventListener('close',dismissSettingHint,options);
  container.addEventListener('toggle',event=>{
    if(event.target===container && !container.open)dismissSettingHint();
  },options);
}

export function installSettingHints(container,scope){
  if(!container || container.dataset.sidHints)return;
  container.dataset.sidHints='true';
  for(const input of container.querySelectorAll('input,select')){
    const ref=settingReference(input,scope);
    if(!ref || input.type==='hidden')continue;
    const marker=makeMarker(ref);
    const label=input.labels?.[0]||input.closest?.('label')||
      (input.id&&container.querySelector('label[for="'+input.id+'"]'));
    const caption=label?.querySelector('.count-label')||
      (label?.classList.contains('camera-range')&&label.querySelector('span'));
    const output=label?.querySelector('output');
    if(output)output.before(marker);
    else if(caption)caption.append(marker);
    else if(label && (label!==input.parentElement||input.type==='checkbox'||input.type==='radio'))label.append(marker);
    else if(label && label.firstChild?.nodeType===3 && label.firstChild.textContent.trim()){
      // Column labels (e.g. Choose packing) need the icon on the text line.
      const text=label.firstChild,heading=document.createElement('span');
      label.insertBefore(heading,text);
      heading.append(text,marker);
    }else input.before(marker);
    if(input.id.endsWith('-galleryCategory'))input.addEventListener('change',()=>{
      describe(marker,settingReference(input,scope));
    });
  }
  const target=event=>event.target.closest?.('.setting-hint');
  container.addEventListener('pointerover',event=>{
    const marker=target(event);
    if(marker&&event.pointerType==='mouse'&&!active?.pinned)show(container,marker);
  });
  container.addEventListener('pointerout',event=>{
    if(active && !active.pinned && active.marker===target(event) && event.pointerType==='mouse')dismissSettingHint();
  });
  container.addEventListener('focusin',event=>{
    const marker=target(event);
    if(marker)show(container,marker);
  });
  container.addEventListener('focusout',event=>{
    if(active && active.marker===target(event))dismissSettingHint();
  });
  function toggle(event){
    const marker=target(event);
    if(!marker)return;
    event.preventDefault();
    event.stopPropagation();
    if(active?.marker===marker&&active.pinned)dismissSettingHint();
    else show(container,marker,true);
  }
  container.addEventListener('click',toggle,true);
  container.addEventListener('keydown',event=>{
    if(event.key==='Escape' && dismissSettingHint()){
      event.preventDefault();event.stopPropagation();
    }else if(event.key==='Enter'||event.key===' ')toggle(event);
  },true);
}
