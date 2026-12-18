import {startupDefaults} from './startup-defaults.js';
import {appearanceSchema} from './appearance-schema.js';
import {displaySchema} from './display-schema.js';
import {controlsSchema} from './controls-schema.js';
import {orbitSchema} from './orbit-schema.js';

const schemas={appearance:appearanceSchema,display:displaySchema,controls:controlsSchema,orbit:orbitSchema};
const freeFields={freeRandomizer:'randomizer',freeTiming:'timing',freeGravity:'gravity'};
export function authoredSetting(id,scope='game'){
  id=id.replace(/^setup-/,'');
  if(id==='canonicalColors')return {path:'explorer.canonicalColors',value:!startupDefaults.explorer.positionalColors};
  if(id==='orbitMode')return {path:'orbit.touchCameraMode',value:startupDefaults.orbit.orbitSettling?'confined':'classic'};
  if(id==='explorerCamera')return {path:'controls.perspectiveCamera',value:startupDefaults.controls.perspectiveCamera?'perspective':'orthographic'};
  if(/^freePool\d+$/.test(id))return {path:'freePlacement.pool',value:startupDefaults.freePlacement.pool.includes(Number(id.slice(8)))};
  if(Object.hasOwn(startupDefaults.app,id))return {path:'app.'+id,value:startupDefaults.app[id]};
  const free=freeFields[id]||id;
  if(Object.hasOwn(startupDefaults.freePlacement,free))return {path:'freePlacement.'+free,value:startupDefaults.freePlacement[free]};
  for(const [domain,schema] of Object.entries(schemas)){
    const spec=schema.fields[id];
    if(spec)return {path:domain+'.'+id,value:startupDefaults[domain][id]??spec.value};
  }
  for(const domain of scope==='explorer'?['explorer']:['game','explorer']){
    if(Object.hasOwn(startupDefaults[domain],id))return {path:domain+'.'+id,value:startupDefaults[domain][id]};
  }
}

export function installDefaultInspector(container,scope){
  const info=document.createElement('div'),caption=document.createElement('span');
  const reset=document.createElement('button');
  info.className='setting-default';info.hidden=true;caption.setAttribute('role','status');
  reset.type='button';reset.textContent='Reset this setting';info.append(caption,reset);
  reset.setAttribute('aria-keyshortcuts','Alt+Backspace');
  let selected;
  container.addEventListener('focusin',event=>{
    const focused=event.target;
    if(focused===reset || focused.dataset?.sid)return;
    let input=focused;
    if(input.type==='radio' && input.name){
      const radios=[...container.querySelectorAll('input[type="radio"]')];
      input=radios.find(other=>other.name===focused.name && authoredSetting(other.id,scope)?.value===true)??focused;
    }
    const id=input.id?.replace(/^setup-/,'')||'';
    const value=input.dataset?.defaultValue??authoredSetting(id,scope)?.value;
    info.hidden=value===undefined;
    selected=null;
    if(info.hidden)return;
    const option=input.options && [...input.options].find(o=>o.value===String(value));
    const checked=[true,1,'true','1'].includes(value);
    const radioLabel=input.type==='radio' && input.labels?.[0]?.textContent.trim();
    const label=radioLabel||option?.textContent||(['checkbox','radio'].includes(input.type)?(checked?'On':'Off'):String(value));
    reset.hidden=input.type==='radio' && !checked || input.matches(':disabled');
    caption.textContent='Published default · '+label+(reset.hidden?'':' (Alt+Backspace to reset)');
    const schema=Object.values(schemas).find(s=>s.fields[id]);
    const commit=input.dataset?.commit??schema?.fields[id].commit??(input.type==='range'?'input':'change');
    selected={input,value,checked,commit};
  });
  reset.onclick=()=>{
    if(!selected || reset.hidden)return;
    const {input,value,checked,commit}=selected;
    if(input.matches(':disabled'))return;
    if(['checkbox','radio'].includes(input.type))input.checked=checked;
    else input.value=String(value);
    input.dispatchEvent(new Event(commit,{bubbles:true}));
    input.focus();
  };
  container.addEventListener('keydown',event=>{
    if(event.altKey && event.key==='Backspace' && selected && !reset.hidden){
      event.preventDefault();
      reset.click();
    }
  });
  container.append(info);
}
