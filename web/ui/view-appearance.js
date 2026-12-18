import {appStorage} from '../platform/storage.js';
import {createShaderGallery} from './shader-gallery.js';
import {shaderDefaults,shaderFields,shaderPresets,shaderOverrides,presetStages,shaderPreset,validShaderField} from '../render/shader-settings.js';
import {startupDefaults} from './startup-defaults.js';
import {visualSettings,visualSpecs} from '../render/visual-settings.js';
import {colors,defaultColors} from '../render/palette.js';
import {displaySettings} from './display-settings.js';
import {palettePresets} from '../render/palette-presets.js';

export const scopedShaders=new WeakMap();
export const appearanceViews=[
  ['active','Active (Game)','activePieces','gameActiveSize'],
  ['reconstructed','Reconstructed pieces (Game)','activePieces','gameActiveSize'],
  ['stack','Stack (Game)','stackPieces','gameStackSize'],
  ['family','Family Explorer','familyPieces','familySize'],
  ['familyOuter','Family Explorer outer cubes','familyPieces','familySize'],
  ['start','Start Cube (2 Packing)','practiceStartPieces','practiceStartSize'],
  ['target','Target Cube (2 Packing)','practiceTargetPieces','practiceTargetSize'],
];
export const appearanceViewFor=id=>({familyExploreCube:'family',scrambledCube:'start',practiceLeft:'start',solvedCube:'target',practiceRight:'target'}[id]);
const key='stack-it-up.view-appearance',listeners=new Set(),profiles={},live={};
let writable=true;
let saved={};try{const data=JSON.parse(appStorage()?.getItem(key)||'null');if(data?.version===1)saved=data.views||{};else if(data?.version)writable=false;}catch{}
// Earlier saves copied the two live Family switches into every outer snapshot.
// The center's copy was authoritative, even if the outer copy was stale.
const outerSwitches=['explodeOuterGrids','explodeMenus'];
if(saved.family && typeof saved.family==='object'){
  for(const name of outerSwitches){
    const value=saved.family[name];
    if(value===0 || value===1)saved.familyOuter={...saved.familyOuter,[name]:value};
    delete saved.family[name];
  }
}
if(saved.familyOuter && typeof saved.familyOuter==='object')delete saved.familyOuter.explodeSpacing;
let inheritActive=saved.reconstructed?.inheritActive===true;
function saveProfile(id){
  if(!writable)return;
  const override=id==='reconstructed' && inheritActive?{inheritActive:true}:profiles[id];
  saved={...saved,[id]:override};
  try{appStorage()?.setItem(key,JSON.stringify({version:1,views:saved}));}catch{}
}
export function useActiveAppearance(){
  inheritActive=true;
  profiles.reconstructed={};
  Object.defineProperty(profiles.reconstructed,'loaded',{value:true});
  saveProfile('reconstructed');
  for(const listener of listeners)listener('reconstructed');
}
export const compositionOptions=[['whole','Whole Tetrominos / Retained Shapes'],['cubies','Individual Cubies'],['solids','Balls & Solids']];
export function splitComposition(mode){
  if(mode&&typeof mode==='object')return mode;
  return {whole:['whole','wholeSolids','retained'].includes(mode)?'whole':mode==='solids'?'solids':'cubies',
    fragments:mode==='retained'?'whole':['solids','wholeSolids','cubiesSolids'].includes(mode)?'solids':'cubies',extras:'cubies'};
}
const wireDefaults={outlineFollowShader:0,wireFollowShader:0,outlineWhole:0,outlineFragments:0,outlineExtras:0,outlineWidth:1,outlineColor:'#171b20',outlineOpacity:85,wireOutline:0,wireMergeWhole:0,wireMergeSet:0,wireMergeAcross:0,wireMergeLayers:0,wireWhole:0,wireFragments:0,wireExtras:0,wireWidth:1,wireColor:'#171b20',wireOpacity:85,wireModelOpacity:100};
function explodeDefaults(id){
  if(id==='family')return {explodeSpacing:4};
  if(id==='familyOuter')return {explodeOuterGrids:1,explodeMenus:1};
}
function ownsField(id,name){
  if(outerSwitches.includes(name))return id==='familyOuter';
  return name!=='explodeSpacing' || id==='family';
}
const opacityCategories=[['Whole','Whole pieces'],['Fragments','Individual / disconnected cubies'],['Extras','Extra cubies']];
const opacityFields=['opacity','wireModelOpacity','wireOpacity','outlineOpacity'];
export function validAppearanceProfile(id,settings){
  if(!appearanceViews.some(([key])=>key===id)||!settings||typeof settings!=='object'||Array.isArray(settings))return false;
  return Object.entries(settings).every(([name,value])=>id==='reconstructed'&&name==='inheritActive'
    ?typeof value==='boolean':valid(name,value));
}
function valid(name,value){
  if(name==='showWrongShapes')return value===0||value===1;
  if(opacityFields.some(field=>opacityCategories.some(([category])=>name===field+category)))return Number.isFinite(value)&&value>=0&&value<=100;
  if(['wireFollowShader','outlineFollowShader','outlineWhole','outlineFragments','outlineExtras','wireOutline','wireMergeWhole','wireMergeSet','wireMergeAcross','wireMergeLayers','wireWhole','wireFragments','wireExtras'].includes(name))return value===0||value===1;
  if(name==='wireWidth'||name==='outlineWidth')return Number.isFinite(value)&&value>=0.25&&value<=5;
  if(name==='wireOpacity'||name==='wireModelOpacity'||name==='outlineOpacity')return Number.isFinite(value)&&value>=0&&value<=100;
  if(name==='wireColor'||name==='outlineColor')return /^#[\da-f]{6}$/i.test(value);
  if(name==='explodeOuterGrids'||name==='explodeMenus')return value===0||value===1;
  if(['whole','fragments','extras'].includes(name))return compositionOptions.some(([v])=>v===value);
  if(name==='modelShape')return ['angular','jelly','gameboy','text'].includes(value);
  if(name==='effect')return shaderPresets.some(([id])=>id===value);
  if(Object.hasOwn(shaderFields,name))return validShaderField(name,value);
  if(name==='explodeSpacing')return Number.isFinite(value)&&value>=3&&value<=8;
  if(name==='size')return Number.isFinite(value)&&value>=50&&value<=160;
  if(name==='opacity')return Number.isFinite(value)&&value>=0&&value<=100;
  if(name==='palette')return Array.isArray(value)&&value.length===10&&value.every(c=>/^#[\da-f]{6}$/i.test(c));
  const spec=visualSpecs[name];
  return !!spec&&(spec.color?/^#[\da-f]{6}$/i.test(value):Number.isFinite(value)&&value>=spec.min&&value<=spec.max);
}
let outerDefaults;
export function getViewAppearance(id,renderer){
  if(renderer&&!renderer._appearanceScope&&!renderer._packetAppearanceScope)live[id]={modelShape:renderer.modelShape,appearance:renderer.appearance,opacity:renderer.opacity,activeOpacity:renderer.activeOpacity,stackOpacity:renderer.stackOpacity};
  renderer=renderer||live[id]||{};
  const entry=appearanceViews.find(v=>v[0]===id);if(!entry)return null;
  const domain=['active','stack','reconstructed'].includes(id)?'game':'explorer';
  // Explode draws inside the center's temporary palette, shader and visual
  // settings scope. Start the outer profile from unscoped published defaults.
  const inherited=id==='familyOuter'?(outerDefaults??=defaultViewAppearance(id)):{...(id==='active'?{showWrongShapes:1}:{}),...shaderDefaults,...presetStages(renderer.appearance||startupDefaults[domain].pieceAppearance),...wireDefaults,...explodeDefaults(id),...visualSettings,...splitComposition(displaySettings[entry[2]]),
    modelShape:renderer.modelShape||startupDefaults[domain].modelShape,effect:renderer.appearance||startupDefaults[domain].pieceAppearance,
    size:displaySettings[entry[3]],opacity:100*(renderer.opacity??(id==='stack'?renderer.stackOpacity:renderer.activeOpacity)??(1-Number(startupDefaults[domain][domain==='game'?(id==='stack'?'stackTransparency':'activeTransparency'):'targetTransparency'])/100)),palette:colors.slice()};
  if(id==='reconstructed' && inheritActive)return getViewAppearance('active');
  const overrides=profiles[id]??={};
  if(!Object.hasOwn(overrides,'loaded')){
    for(const [name,value]of Object.entries(shaderOverrides(startupDefaults.viewAppearance?.[id]||{}))){if(!ownsField(id,name))continue;if(!valid(name,value))throw Error('Invalid startup default: viewAppearance.'+id+'.'+name);overrides[name]=structuredClone(value);}
    for(const [name,value]of Object.entries(shaderOverrides(saved[id]||{})))if(ownsField(id,name)&&valid(name,value))overrides[name]=structuredClone(value);
    // Legacy silhouettes replaced the enabled wire categories and hid their fill.
    if(!Object.hasOwn(overrides,'outlineWhole') && Object.keys(overrides).length){
      for(const [k] of opacityCategories){
        const opacity=overrides['opacity'+k]??overrides.opacity??inherited.opacity;
        if(!overrides['wire'+k])continue;
        const alpha=overrides['wireOpacity'+k]??overrides.wireOpacity??wireDefaults.wireOpacity;
        if(overrides.wireOutline){
          overrides['outline'+k]=1;overrides['wire'+k]=0;
          overrides['outlineOpacity'+k]=alpha*opacity/100;
          overrides.outlineColor=overrides.wireColor??wireDefaults.wireColor;
          overrides.outlineWidth=overrides.wireWidth??wireDefaults.wireWidth;
          overrides['opacity'+k]=0;
        }else{
          overrides['opacity'+k]=opacity*(overrides['wireModelOpacity'+k]??overrides.wireModelOpacity??100)/100;
          overrides['wireOpacity'+k]=alpha*opacity/100;
        }
      }
    }
    Object.defineProperty(overrides,'loaded',{value:true});
  }
  const profile={...(id==='reconstructed'?getViewAppearance('active'):inherited),...overrides};
  profile.effect=shaderPreset(profile);
  if(!profile.wireMergeSet)profile.wireMergeAcross=0;
  for(const field of opacityFields)for(const [category] of opacityCategories)profile[field+category]=overrides[field+category]??overrides[field]??profile[field+category]??profile[field];
  return profile;
}
export function hasViewAppearance(id){
  if(id==='familyOuter')return true;
  getViewAppearance(id);return !(id==='reconstructed' && inheritActive) && Object.keys(profiles[id]||{}).length>0;}
export function setViewAppearance(id,name,value){
  if(!appearanceViews.some(v=>v[0]===id)||!ownsField(id,name)||!valid(name,value))return false;
  if(name==='showWrongShapes' && id!=='active' && id!=='reconstructed')return false;
  const activated=!hasViewAppearance(id);
  // Capture the full profile on first edit: subsequent edits to another view or
  // legacy shared controls cannot alter this view's appearance.
  profiles[id]={...getViewAppearance(id),[name]:structuredClone(value)};
  if(name==='effect')Object.assign(profiles[id],presetStages(value));
  profiles[id].effect=shaderPreset(profiles[id]);
  if(id==='reconstructed')inheritActive=false;
  if(opacityFields.includes(name))for(const [category] of opacityCategories)profiles[id][name+category]=value;
  if(!profiles[id].wireMergeSet)profiles[id].wireMergeAcross=0;
  Object.defineProperty(profiles[id],'loaded',{value:true});
  saveProfile(id);
  for(const listener of listeners)listener(id,name,activated);return true;
}
export function defaultViewAppearance(id){
  const entry=appearanceViews.find(v=>v[0]===id);if(!entry)return;
  const domain=['active','stack','reconstructed'].includes(id)?'game':'explorer';
  const parent=id==='reconstructed'?'active':null;
  const base=parent?defaultViewAppearance(parent):{
    ...(id==='active'?{showWrongShapes:1}:{}),...shaderDefaults,...presetStages(startupDefaults[domain].pieceAppearance),...wireDefaults,...explodeDefaults(id),
    ...Object.fromEntries(Object.entries(visualSpecs).map(([name,spec])=>[name,startupDefaults.appearance[name]??spec.value])),
    ...splitComposition(startupDefaults.display[entry[2]]),size:startupDefaults.display[entry[3]],
    opacity:100-Number(startupDefaults[domain][domain==='game'?id+'Transparency':'targetTransparency']),
    modelShape:startupDefaults[domain].modelShape,effect:startupDefaults[domain].pieceAppearance,palette:defaultColors.slice(),
  };
  const overrides=shaderOverrides(startupDefaults.viewAppearance?.[id]??{});
  const profile={...base,...overrides};
  if(id==='family')for(const name of outerSwitches)delete profile[name];
  if(id==='familyOuter')delete profile.explodeSpacing;
  for(const field of opacityFields)for(const [category] of opacityCategories){
    profile[field+category]=overrides[field+category]??overrides[field]??base[field+category]??base[field];
  }
  profile.effect=shaderPreset(profile);
  if(!profile.wireMergeSet)profile.wireMergeAcross=0;
  return profile;
}
export function resetViewAppearance(id){
  const profile=defaultViewAppearance(id);
  if(!profile)return;
  if(id==='reconstructed')inheritActive=false;
  profiles[id]=profile;
  Object.defineProperty(profile,'loaded',{value:true});
  saveProfile(id);
  for(const listener of listeners)listener(id);
}
export function subscribeViewAppearance(listener){listeners.add(listener);return()=>listeners.delete(listener);}

const paletteLetters=['O','T','L','J','S','Z','B','D','F'];
export function setViewPalettePreset(id,presetId){
  const preset=palettePresets.find(p=>p.id===presetId);
  if(!preset||!appearanceViews.some(v=>v[0]===id))return false;
  return setViewAppearance(id,'palette',['#000000',...paletteLetters.map(letter=>preset.colors[letter])]);
}
export function viewPalettePreset(id){
  const values=getViewAppearance(id).palette;
  return palettePresets.find(p=>paletteLetters.every((letter,i)=>p.colors[letter].toLowerCase()===values[i+1].toLowerCase()))?.id||'custom';
}

// Geometry APIs currently consume shared settings. Scope those synchronous calls
// and restore in finally; worker requests capture their own immutable settings.
export function withViewAppearance(id,renderer,callback){
  if(!hasViewAppearance(id))return callback();
  const config=getViewAppearance(id,renderer),oldVisual={...visualSettings},oldColors=colors.slice();
  const entry=appearanceViews.find(v=>v[0]===id),oldMode=displaySettings[entry[2]];
  const oldShape=renderer.modelShape,oldEffect=renderer.appearance,oldProfile=scopedShaders.get(renderer);
  scopedShaders.set(renderer,config);
  try{
    for(const name of Object.keys(visualSpecs))visualSettings[name]=config[name];
    colors.splice(0,colors.length,...config.palette);
    displaySettings[entry[2]]={whole:config.whole,fragments:config.fragments,extras:config.extras};
    renderer.modelShape=config.modelShape;renderer.appearance=config.effect;
    return callback(config);
  }finally{if(oldProfile)scopedShaders.set(renderer,oldProfile);else scopedShaders.delete(renderer);Object.assign(visualSettings,oldVisual);colors.splice(0,colors.length,...oldColors);displaySettings[entry[2]]=oldMode;renderer.modelShape=oldShape;renderer.appearance=oldEffect;}
}

export function createViewAppearancePage(id,openTransparency){
  const title=appearanceViews.find(v=>v[0]===id)[1],section=document.createElement('fieldset');
  section.id='viewAppearance'+id;section.className='settings-section';
  const legend=document.createElement('legend');legend.textContent=title;section.append(legend);
  const defaults=defaultViewAppearance(id);
  const config=getViewAppearance(id),controls=[],paletteControls=[];
  // Keep the preset selector directly on each view page, above nested tuning pages.
  const presetRow=document.createElement('div');presetRow.className='setting-row';
  const presetLabel=document.createElement('label'),presetSelect=document.createElement('select');
  presetSelect.id=section.id+'-palettePreset';presetLabel.setAttribute('for',presetSelect.id);presetLabel.textContent='Color palette';
  for(const preset of [...palettePresets,{id:'custom',label:'Custom'}]){
    const option=document.createElement('option');option.value=preset.id;option.textContent=preset.label;option.disabled=preset.id==='custom';presetSelect.append(option);
  }
  presetSelect.dataset.defaultValue=palettePresets.find(p=>paletteLetters.every((l,i)=>p.colors[l].toLowerCase()===defaults.palette[i+1].toLowerCase()))?.id||'custom';
  presetSelect.value=viewPalettePreset(id);
  presetSelect.addEventListener('change',()=>{
    if(presetSelect.value==='custom')setViewAppearance(id,'palette',defaults.palette);
    else setViewPalettePreset(id,presetSelect.value);
  });
  presetRow.append(presetLabel,presetSelect);section.append(presetRow);
  if(id==='reconstructed'){
    const help=document.createElement('p');help.className='muted';
    help.textContent='Styles freed active groups during reconstruction in Stack It Up Game. Camera zoom is shared with the current piece.';
    presetRow.append(help);
    const inherit=document.createElement('button');
    inherit.type='button';inherit.textContent='Use Active appearance';
    inherit.addEventListener('click',useActiveAppearance);presetRow.append(inherit);
  }
  if (id === 'active') {
    const help=document.createElement('p');
    help.className='muted';
    help.textContent='This palette also colors the current piece, hold pocket, and upcoming queue.';
    presetRow.append(help);
  }
  const palette=document.createElement('div'),paletteLegend=document.createElement('h3');palette.className='piece-color-swatches';paletteLegend.textContent='Piece colors';palette.append(paletteLegend);
  section.append(palette);
  let parent=section;
  const group=title=>{const field=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;field.append(legend);section.append(field);return field;};
  function add(name,label,options,spec={}){
    if(spec.select)options=[[0,'Model default'],[1,'Surface angle'],[2,'Light proximity']];
    const row=document.createElement('div');row.className='setting-row';
    const caption=document.createElement('label'),input=document.createElement(options?'select':'input');
    input.dataset.defaultValue=String(spec.checkbox?!!defaults[name]:defaults[name]);
    input.dataset.profileField=name;
    input.id=section.id+'-'+(spec.id||name);caption.setAttribute('for',input.id);caption.textContent=label;
    if(options){
      let group;
      for(const [value,text,category]of options){
        if(category && group?.label!==category){
          group=document.createElement('optgroup');group.label=category;input.append(group);
        }
        const option=document.createElement('option');option.value=value;option.textContent=text;
        if(value==='custom')option.disabled=true;
        (category?group:input).append(option);
      }
    }
    else {input.type=spec.color?'color':spec.checkbox?'checkbox':'range';input.min=spec.min;input.max=spec.max;input.step=spec.step||1;}
    const output=document.createElement('output');output.setAttribute('for',input.id);
    if(spec.requiresWhole)input.disabled=config.whole!=='whole';
    if(spec.requires)input.disabled=!config[spec.requires];
    if(spec.unless)input.disabled=!!config[spec.unless];
    input.value=config[name];input.checked=!!config[name];output.textContent=spec.checkbox?'':String(config[name])+(spec.unit||'');
    const change=()=>{const value=spec.checkbox?Number(input.checked):spec.select?Number(input.value):options||spec.color?input.value:Number(input.value);setViewAppearance(id,name,value);};
    input.dataset.commit=spec.commit||(options||spec.color||spec.checkbox?'change':'input');
    input.addEventListener(input.dataset.commit,change);
    if(spec.commit==='change' && !options && !spec.checkbox && !spec.color)input.addEventListener('input',()=>{output.textContent=input.value+(spec.unit||'');});
    row.append(caption,input,output);if(spec.help){const help=document.createElement('p');help.textContent=spec.help;row.append(help);}parent.append(row);controls.push([name,input,output,spec]);
  }
  add('whole','Detected whole tetracubes',compositionOptions);
  if(id==='active'||id==='reconstructed')add('showWrongShapes','Show wrong shapes as whole tetrominos',null,{
    checkbox:true,requiresWhole:true,help:id==='active'
      ? 'Turn off to show shapes that do not match the current piece as fragments. J/L and S/Z free choices accept either mirror.'
      : 'Turn off to show shapes that fail their own reconstruction rules as fragments, even while the current piece is unfinished.'
  });
  add('fragments','Cubie fragments',compositionOptions);
  add('extras','Extra cubies',compositionOptions);
  const note=document.createElement('p');note.textContent='Retained fragments keep their original cut surfaces. Unassigned extras remain individual cubies in retained mode.';section.append(note);
  add('modelShape','Model shape',[['angular','Angular (Tengen)'],['jelly','Jelly'],['gameboy','Gameboy'],['text','Extruded text []']]);
  add('effect','Shader preset',[...shaderPresets,['custom','Custom']]);
  const gallery=group('Shader gallery');gallery.id=section.id+'-gallery';
  const syncGallery=createShaderGallery(gallery,id,config,(name,value)=>setViewAppearance(id,name,value));
  parent=group('Shader combinations');
  parent.id=section.id+'-shaders';
  for(const [name,spec] of Object.entries(shaderFields))add(name,spec.label,spec.options,spec);
  parent=section;
  if(id==='family'){
    add('explodeSpacing','Exploded cube spacing (cubies)',null,{min:3,max:8,step:0.1});
  }
  if(id==='familyOuter'){
    add('explodeOuterGrids','Show outer cube grids',null,{checkbox:true});
    add('explodeMenus','Show outer cube controls',null,{checkbox:true});
  }
  if(id!=='reconstructed')add('size','Cube size (%)',null,{min:50,max:160});
  parent=group('Wireframes');
  parent.id=section.id+'-wireframes';
  for(const [key,label] of [['wireWhole','Whole pieces'],['wireFragments','Individual / disconnected cubies'],['wireExtras','Extra cubies']])add(key,label,null,{checkbox:true});
  add('wireFollowShader','Use model shader for wireframes',null,{checkbox:true});
  add('wireWidth','Line thickness',null,{min:0.25,max:5,step:0.25,unit:' px'});
  add('wireColor','Line color',null,{color:true});
  for(const [key,label] of opacityCategories){
    add('wireOpacity'+key,label+' line opacity',null,{min:0,max:100,unit:'%'});
  }
  const modelOpacity=document.createElement('button');
  modelOpacity.type='button';modelOpacity.textContent='Edit model opacity';
  modelOpacity.addEventListener('click',()=>{
    openTransparency();
    controls.find(([name])=>name==='opacityWhole')[1].focus();
  });
  parent.append(modelOpacity);
  parent=group('Outlines');
  parent.id=section.id+'-outlines';
  for(const [key,label] of opacityCategories)add('outline'+key,label,null,{checkbox:true});
  add('outlineFollowShader','Use model shader for outlines',null,{checkbox:true});
  add('outlineWidth','Outline thickness',null,{min:0.25,max:5,step:0.25,unit:' px'});
  add('outlineColor','Outline color',null,{color:true});
  for(const [key,label] of opacityCategories)add('outlineOpacity'+key,label+' outline opacity',null,{min:0,max:100,unit:'%'});
  add('wireMergeWhole','Merge overlapping outlines of whole tetrominos',null,{checkbox:true,help:'Show one outline per complete piece, even when its cubies would have individual outlines.'});
  add('wireMergeSet','Merge overlapping outlines of the same set',null,{checkbox:true});
  add('wireMergeAcross','Merge overlapping outlines across sets',null,{checkbox:true,requires:'wireMergeSet',help:'Combine different sets inside this cube.'});
  add('wireMergeLayers','Merge overlapping outlines across views',null,{checkbox:true,help:'Enable in each participating view on the same canvas. Each outer cube counts as a separate view.'});
  parent=section;
  parent=group('Transparency');
  parent.id=section.id+'/transparency';
  for(const [key,label] of opacityCategories)add('opacity'+key,label+' model opacity',null,{min:0,max:100,unit:'%'});
  const groups=new Map([['Transparency',parent]]);
  for(const [name,spec]of Object.entries(visualSpecs)){
    if(name.startsWith('extra')&&spec.color)continue;
    const category=spec.group|| (name.startsWith('light')?'Lighting':name.startsWith('solid')?'Balls & Solids':'transparency');
    const title=({jelly:'Model shaping',cubie:'Cubie size',ascii:'ASCII',dither:'Dither',transparency:'Transparency'})[category]||category;
    if(!groups.has(title))groups.set(title,group(title));parent=groups.get(title);add(name,spec.label,null,spec);
  }
  parent=section;

  for(const [i,letter]of ['O','T','L','J','S','Z','B','D','F'].entries()){
    const label=document.createElement('label'),input=document.createElement('input');input.type='color';input.value=config.palette[i+1];label.textContent=letter;
    input.id=section.id+'-palette'+letter;
    input.dataset.profileField='palette['+(i+1)+']';
    input.dataset.defaultValue=defaults.palette[i+1];
    input.setAttribute('aria-label',title+' '+letter+' color');input.addEventListener('change',()=>{const values=getViewAppearance(id).palette.slice();values[i+1]=input.value;setViewAppearance(id,'palette',values);});label.append(input);palette.append(label);paletteControls.push([i+1,input]);
  }
  const extraRow=document.createElement('div');extraRow.className='extra-color-swatches';parent=extraRow;
  for(const name of ['extraCornerColor','extraEdgeColor','extraCenterColor','extraCoreColor'])add(name,visualSpecs[name].label,null,visualSpecs[name]);
  palette.append(extraRow);

  const reset=document.createElement('button');reset.type='button';reset.textContent='Reset this view';reset.addEventListener('click',()=>resetViewAppearance(id));section.append(reset);
  subscribeViewAppearance(changed=>{if(changed===id || (id==='reconstructed' && changed==='active' && !hasViewAppearance(id))){const latest=getViewAppearance(id);syncGallery(latest);presetSelect.value=viewPalettePreset(id);for(const [name,input,output,spec]of controls){if(spec.requiresWhole)input.disabled=latest.whole!=='whole';if(spec.requires)input.disabled=!latest[spec.requires];if(spec.unless)input.disabled=!!latest[spec.unless];input.value=latest[name];input.checked=!!latest[name];output.textContent=spec.checkbox?'':String(latest[name])+(spec.unit||'');}for(const [index,input]of paletteControls)input.value=latest.palette[index];}});
  return section;
}
