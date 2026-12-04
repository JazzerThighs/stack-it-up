// Controls are bound by Explorer before they move into the integrated navigator.
export const explorerSettingsRoutes = [
  {id:'familyDemoSettings', title:'Family Explorer demo', source:'#familyDemoSettings', terms:'Turn duration, demo speed and camera rotation'},
  {id:'packingColors', title:'Packing color assignment', source:'.color-controls', terms:'Canonical colors and multicolor'},
  {id:'explorerWindows', title:'Visible cubes', source:'.window-controls', terms:'Target cube and scrambled cube'},
  {id:'familyModelExport', title:'Export 3D model', source:'.family-model-export', terms:'GLB download, cube width, layout and piece spacing'},
];

export function createExplorerSettingsSection(dialog, nav) {
  const section=document.createElement('fieldset');
  section.id='explorerSettings';section.className='settings-section';
  const heading=document.createElement('legend');
  heading.textContent='Family Explorer & Solver';section.append(heading);
  for(const route of explorerSettingsRoutes){
    const field=document.createElement('fieldset'),legend=document.createElement('legend');
    field.id=route.id;legend.textContent=route.title;
    const slot=document.createElement('div');slot.className='setting-row';slot.id=route.id+'Controls';
    const load=document.createElement('button');load.type='button';load.className='explorer-load';load.textContent='Load '+route.title;
    load.title=route.terms;slot.dataset.searchTerms=route.terms;
    load.addEventListener('click',()=>dialog.dispatchEvent(new Event('loadexplorersettings')));
    slot.append(load);field.append(legend,slot);section.append(field);
  }
  const button=document.createElement('button');button.type='button';
  button.id='nav'+section.id;button.textContent=heading.textContent;
  nav.append(button);dialog.append(section);
}
