import {openSharedSettings} from '../ui/shared-settings.js';
import {refreshStyleTuning} from '../ui/style-tuning.js';
import {assemblyUsesSolids} from '../render/assembly.js';
import {createSettingsBrowser,matchesSettings} from '../ui/settings-browser.js';
import {appearanceViews,createViewAppearancePage} from '../ui/view-appearance.js';
// Explorer settings keep their original controls/listeners; only their layout moves.
export function initializeExplorerSettings(root) {
  const content=root.querySelector?.('.settings-content');
  if(!content || content.dataset.paged)return;
  content.dataset.paged='true';
  const $=id=>root.getElementById(id),find=s=>content.querySelector(s);
  const heading=find('.settings-heading');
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
  unpack(page('Family Explorer demo',home),$('familyDemoSettings'));
  const appearances=page('Cube Appearances',home);appearances.collapsedChildren=true;
  for(const [id,title]of appearanceViews){
    const viewPage=page(title,appearances),form=createViewAppearancePage(id);
    for(const title of ['Wireframes','Outlines']){
      const field=[...form.children].find(node=>node.id===form.id+'-'+title.toLowerCase());
      if(field){unpack(page(title,viewPage),field);field.remove();}
    }
    unpack(viewPage,form);
  }
  unpack(page('Export 3D model',home),find('.family-model-export'));
  if(root.host){const modes=find('.explorer-modes');if(modes){modes.hidden=true;body.append(modes);}}
  else {const mode=page('Explorer mode',home);unpack(mode,find('.explorer-modes'));help(mode,'Turn both modes off to browse target and scrambled cubes.');}
  // Retain old controls for saved integrations, but expose only editable counts.
  const legacy=document.createElement('div');legacy.hidden=true;
  for(const node of [$('datasetSelect').closest('label'),$('familyBag').closest('label'),$('spatialFilters'),find('.filter-flags'),$('puzzleShapeFilters'),find('.extra-filters')])if(node)legacy.append(node);
  $('packingPicker').append(legacy);
  const controls=page('Controls',home);
  help(controls,'Shared with the game. Changes apply to both apps.');
  if(root.host){
    const input=document.createElement('button');
    input.type='button';input.className='explorer-page-link';input.textContent='Input >';
    input.onclick=()=>openSharedSettings('game','cubeInputSettings');
    add(controls,input);
  }else{
    unpack(page('Input',controls),$('explorerInputSettings'));
  }
  const hover=page('Hover feedback',controls);unpack(hover,$('explorerHoverSettings'));
  const camera=page('Camera',controls);add(camera,$('explorerCamera').closest('label'),$('freeOrbit').closest('label'));
  const settling=page('Orbit controls',camera);
  for(const [id,name]of [['orbitMouseSettings','Mouse buttons'],['orbitGestureSettings','Drag response'],['orbitAxesSettings','Axis zones'],['orbitAlignmentSettings','Release alignment'],['orbitDebugSettings','Diagnostics']]){const field=$(id);unpack(page(name,settling),field);field.remove();}
  unpack(settling,$('settlingOrbitSettings'));
  const views=page('Views',home);
  unpack(views,find('.window-controls'));
  $('targetComposite').closest('label').hidden=true;add(views,$('targetComposite').closest('label'));
  help(views,'Visible-cube switches apply to standard browsing. Family and practice modes use their own views.');
  unpack(page('Interface theme',home),$('interfaceSettings'));
  const colors=page('Color assignment',home);unpack(colors,find('.color-controls'));
  help(colors,"Canonical Colors follows detected shapes. Multicolor distinguishes physical pieces. Lock colors preserves starting assignments. Set each view's palette under Cube Appearances.");
  const hiddenAppearance=document.createElement('div');hiddenAppearance.hidden=true;
  for(const node of [$('cubeSizeSettings'),$('modelStyleBox'),$('effectStyleBox'),$('pieceAssemblySettings'),find('.piece-colors'),$('familySolidIdentities').closest('fieldset'),$('ditherTransparency').closest('details'),$('lightAzimuth').closest('details')])if(node)hiddenAppearance.append(node);
  body.append(hiddenAppearance);
  const tuning={};
  let current=home,query='';
  const browser=createSettingsBrowser({nodes:pages.filter(p=>p!==home),label:n=>n.name,parent:n=>n.parent===home?null:n.parent,
    select:show,search:value=>{query=value;render();},scope:'explorer'});
  function refresh() {
    refreshStyleTuning(root);
    const family=$('familyExploreMode').checked,practice=$('practiceMode').checked;
    for(const id of ['showSolved','showScrambled'])$(id).disabled=family||practice;
    $('targetComposite').disabled=family;
    const solidsOn=['familyPieces','practiceStartPieces','practiceTargetPieces','activePieces','stackPieces'].some(id=>assemblyUsesSolids($(id).value));
    $('familySolidIdentities').disabled=!family;
    for(const id of ['solidUniform','solidFixed'])$(id).disabled=!solidsOn;
    $('solidColor').disabled=!solidsOn||!$('solidUniform').checked;
    $('solidGray').disabled=!solidsOn||$('solidUniform').checked;
    const style=$('pieceAppearance').value;
    $('ditherTransparency').disabled=style==='dither';
    for(const {node,button} of buttons) {
      button.disabled=(node===tuning.ditherLevels&&style!=='dither')||(node===tuning.asciiSize&&style!=='ascii');
      button.title=button.disabled?'Select the matching piece style first.':'';
    }
  }
  function show(node) {
    current=node;query='';browser.input.value='';render();body.scrollTop=0;title.focus({preventScroll:true});
  }
  function render() {
    refresh();let count=0;
    for(const p of pages) {
      let matches=0;
      for(const child of p.element.children) {
        child.classList.remove('settings-search-hidden','settings-search-result');
        if(!query||child.hidden)continue;
        if(child.classList.contains('explorer-page-link')||!matchesSettings(child,browser.path(p),query))child.classList.add('settings-search-hidden');
        else {matches++;child.classList.add('settings-search-result');child.dataset.settingsPath=browser.path(p);}
      }
      p.element.hidden=query?!matches:p!==current;count+=matches;
    }
    title.textContent=query?'Search results':browser.path(current);back.hidden=!!query||!current.parent;
    browser.update(query?null:current,query?count:null);
  }
  back.onclick=()=>show(current.parent||home);
  const layout=document.createElement('div');layout.className='settings-workbench';layout.append(browser.nav,body);
  content.replaceChildren(heading,browser.toolbar,back,layout);
  content.addEventListener('change',()=>queueMicrotask(render));
  $('settingsPanel').addEventListener('toggle',()=>{if($('settingsPanel').open)show(home);});
  show(home);
}
