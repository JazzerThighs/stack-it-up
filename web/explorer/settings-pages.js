import {bindSettingsDrag} from '../ui/settings-drag.js';
import {installSettingHints} from '../ui/setting-hints.js';
import {installDefaultInspector} from '../ui/setting-default.js';
import {explorerSettingsRoutes} from '../ui/explorer-settings-routes.js';
import {createSettingsBrowser,matchesSettings} from '../ui/settings-browser.js';
import {appearanceViews,createViewAppearancePage} from '../ui/view-appearance.js';
// Explorer settings keep their original controls/listeners; only their layout moves.
export function initializeExplorerSettings(root) {
  const content=root.querySelector?.('.settings-content');
  if(!content || content.dataset.paged)return;
  content.dataset.paged='true';
  const $=id=>root.getElementById(id),find=s=>content.querySelector(s);
  const heading=find('.settings-heading');
  bindSettingsDrag(content,heading);
  heading.querySelector('p')?.remove();
  const title=heading.querySelector('strong');title.tabIndex=-1;
  const pages=[],buttons=[];
  const body=document.createElement('div');body.className='explorer-page-body';
  const back=document.createElement('button');back.type='button';back.textContent='Back';back.className='explorer-page-back';
  const page=(name,parent=null)=>{
    const element=document.createElement('section');element.className='explorer-settings-page';
    element.setAttribute('aria-label',name);const node={name,parent,element};pages.push(node);
    if(parent){const button=document.createElement('button');button.type='button';button.className='explorer-page-link';button.textContent=name+' ›';button.onclick=()=>show(node);parent.element.append(button);buttons.push({node,button});}
    body.append(element);return node;
  };
  const add=(page,...nodes)=>nodes.filter(Boolean).forEach(n=>page.element.append(n));
  const unpack=(page,node)=>{if(!node)return;for(const child of [...node.children])if(!child.matches('legend,summary'))add(page,child);};
  const help=(page,text)=>{const p=document.createElement('p');p.className='settings-help';p.textContent=text;add(page,p);};
  const home=page('Settings');
  const choose=document.createElement('button');choose.type='button';choose.textContent='Choose packing';
  choose.onclick=()=>{$('settingsPanel').open=false;$('packingPicker').open=true;$('packingPicker').querySelector('summary').focus();};
  home.element.append(choose);
  const explorerPages=new Map();
  for(const route of explorerSettingsRoutes){
    const node=page(route.title,home);
    explorerPages.set(route.id,node);unpack(node,find(route.source));
  }
  const appearances=page('Cube Appearances',home);appearances.collapsedChildren=true;
  for(const [id,title]of appearanceViews){
    const viewPage=page(title,appearances),transparency=page('Transparency',viewPage);
    const form=createViewAppearancePage(id,()=>show(transparency));
    for(const field of [...form.children].filter(node=>node.matches('fieldset'))){
      const name=field.querySelector('legend').textContent;
      if(!['Transparency','Wireframes','Outlines','Shader gallery','Shader combinations'].includes(name))continue;
      unpack(name==='Transparency'?transparency:page(name,viewPage),field);field.remove();
    }
    unpack(viewPage,form);
  }
  const mode=page('Explorer mode',home);unpack(mode,find('.explorer-modes'));help(mode,'Turn both modes off to browse target and scrambled cubes.');
  const controls=page('Controls',home);
  help(controls,'Shared with the game. Changes apply to both apps.');
  unpack(page('Input',controls),$('explorerInputSettings'));
  const hover=page('Hover feedback',controls);unpack(hover,$('explorerHoverSettings'));
  const camera=page('Camera',controls);add(camera,$('explorerCamera').closest('label'),$('freeOrbit').closest('label'));
  const settling=page('Orbit controls',camera);
  for(const [id,name]of [['orbitMouseSettings','Mouse buttons'],['orbitGestureSettings','Drag response'],['orbitAxesSettings','Axis zones'],['orbitAlignmentSettings','Release alignment'],['orbitDebugSettings','Diagnostics']]){const field=$(id);unpack(page(name,settling),field);field.remove();}
  unpack(settling,$('settlingOrbitSettings'));
  const views=explorerPages.get('explorerWindows');
  help(views,'Visible-cube switches apply to standard browsing. Family and practice modes use their own views.');
  unpack(page('Interface theme',home),$('interfaceSettings'));
  const colors=explorerPages.get('packingColors');
  help(colors,"Canonical Colors follows detected shapes. Multicolor distinguishes physical pieces. Lock colors preserves starting assignments. Set each view's palette under Cube Appearances.");
  let current=home,query='';
  const browser=createSettingsBrowser({nodes:pages.filter(p=>p!==home),label:n=>n.name,parent:n=>n.parent===home?null:n.parent,
    select:show,search:value=>{query=value;render();},scope:'explorer'});
  function refresh() {
    const family=$('familyExploreMode').checked,practice=$('practiceMode').checked;
    for(const id of ['showSolved','showScrambled'])$(id).disabled=family||practice;

  }
  function show(node) {
    current=node;query='';browser.input.value='';render();body.scrollTop=0;title.focus({preventScroll:true});
  }
  function render() {
    refresh();let count=0;
    for(const p of pages) {
      let matches=0;
      for(const child of [...p.element.children]) {
        if(child.classList.contains('settings-result-link')){child.remove();continue;}
        child.classList.remove('settings-search-hidden','settings-search-result');
        if(!query||child.hidden)continue;
        if(child.classList.contains('explorer-page-link')||!matchesSettings(child,browser.path(p),query))child.classList.add('settings-search-hidden');
        else {
          matches++;child.classList.add('settings-search-result');
          const link=document.createElement('button');
          link.type='button';link.className='settings-result-link';link.textContent=browser.path(p);
          link.onclick=()=>{show(p);(child.matches('button,input,select')?child:child.querySelector('input,select,button'))?.focus();};
          p.element.insertBefore(link,child);
        }
      }
      p.element.hidden=query?!matches:p!==current;count+=matches;
    }
    title.textContent=query?'Search results':browser.path(current);back.hidden=!!query||!current.parent;
    browser.update(query?null:current,query?count:null);
  }
  back.onclick=()=>show(current.parent||home);
  const layout=document.createElement('div');layout.className='settings-workbench';layout.append(browser.nav,body);
  content.replaceChildren(heading,browser.toolbar,back,layout);
  installSettingHints(content,'explorer');
  installDefaultInspector(content,'explorer');
  content.addEventListener('change',()=>queueMicrotask(render));
  $('settingsPanel').addEventListener('toggle',()=>{if($('settingsPanel').open)show(current);});
  show(home);
}
