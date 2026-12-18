import './fixtures/behavior-defaults.mjs';
import assert from 'node:assert/strict';
import {tiles} from '../web/ui/shader-gallery.js';
import {shaderPresets,shaderPreset,presetStages} from '../web/render/shader-settings.js';
import {readFileSync} from 'node:fs';
const atlas=readFileSync(new URL('../web/ui/shader-gallery.png',import.meta.url));
assert.equal(atlas.readUInt32BE(16),7*140);
assert.equal(atlas.readUInt32BE(20),Math.ceil(tiles.length/7)*140);
assert.deepEqual([...tiles].sort(),shaderPresets.map(([id])=>id).sort());
assert.equal(new Set(tiles).size,tiles.length);
for(const id of tiles)assert.equal(shaderPreset(presetStages(id)),id);
import {createBrowserFixture} from './fixtures/browser.mjs';
import {startupDefaults} from '../web/ui/startup-defaults.js';
import {visualSettings} from '../web/render/visual-settings.js';
import {colors} from '../web/render/palette.js';
import {displaySettings} from '../web/ui/display-settings.js';
const key='stack-it-up.view-appearance',saved=new Map([[key,JSON.stringify({version:1,views:{family:{wireOutline:1,wireExtras:1,wireColor:'#123456',wireWidth:3,opacityExtras:50,wireOpacityExtras:80},target:{effect:'cel',opacity:38,wireModelOpacity:15,wireOpacity:65}}})]]);
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}});
const store=await import('../web/ui/view-appearance.js');
const before=store.getViewAppearance('stack'),shared={visual:{...visualSettings},colors:colors.slice(),display:{...displaySettings}};
for(const kind of ['Whole','Fragments','Extras']){
 const target=store.getViewAppearance('target');
 assert.equal(target['opacity'+kind],38);assert.equal(target['wireModelOpacity'+kind],15);assert.equal(target['wireOpacity'+kind],65);
}
const oldOutline=store.getViewAppearance('family');
assert.equal(store.getViewAppearance('target').surfaceShader,'cel');
assert.equal(store.getViewAppearance('target').screenShader,'none');
assert.equal(oldOutline.outlineExtras,1);assert.equal(oldOutline.wireExtras,0);
assert.equal(oldOutline.opacityExtras,0);assert.equal(oldOutline.outlineOpacityExtras,40);
assert.equal(oldOutline.outlineColor,'#123456');assert.equal(oldOutline.outlineWidth,3);
assert.equal(oldOutline.outlineWhole,0);
assert(store.setViewAppearance('active','extraCenterColor','#123456'));
assert(!store.setViewAppearance('active','extraCenterColor','red'));
assert(!Object.hasOwn(JSON.parse(saved.get(key)).views,'stack'),'Reading Stack must not create a saved override when editing Active');
assert.equal(store.getViewAppearance('stack').extraCenterColor,before.extraCenterColor);
const extraReload=await import('../web/ui/view-appearance.js?extraReload');
assert.equal(extraReload.getViewAppearance('active').extraCenterColor,'#123456');
assert.equal(store.getViewAppearance('target').wireFollowShader,0);
assert(store.setViewAppearance('active','outlineFollowShader',1));
const lineReload=await import('../web/ui/view-appearance.js?lineReload');
assert.equal(lineReload.getViewAppearance('active').outlineFollowShader,1);
assert.equal(lineReload.getViewAppearance('active').wireFollowShader,0);
assert.equal(lineReload.getViewAppearance('target').outlineFollowShader,0);
assert(store.setViewAppearance('active','effect','ascii'));
assert(store.setViewAppearance('active','whole','cubies'));
assert(store.setViewAppearance('active','fragments','whole'));
assert(store.setViewAppearance('active','extras','solids'));
assert(store.setViewAppearance('active','opacity',37));
assert(!store.setViewAppearance('active','opacity',101));
assert(!store.setViewAppearance('active','effect','invalid'));
assert(!store.setViewAppearance('missing','effect','ascii'));
assert.deepEqual(store.getViewAppearance('stack'),before,'Editing Active cannot alter Stack');
assert.equal(JSON.parse(saved.get(key)).views.target.effect,'cel','Saving one view preserves unvisited saved views');
const renderer={modelShape:'angular',appearance:'matte'};
assert.throws(()=>store.withViewAppearance('active',renderer,config=>{
 assert.equal(renderer.appearance,'ascii');
 assert.deepEqual(displaySettings.activePieces,{whole:'cubies',fragments:'whole',extras:'solids'});
 assert.equal(config.opacity,37);
 throw Error('fixture failure');
}),/fixture failure/);
assert.deepEqual({visual:{...visualSettings},colors:colors.slice(),display:{...displaySettings}},shared,'Scoped geometry restores globals even on failure');
assert.deepEqual(renderer,{modelShape:'angular',appearance:'matte'});
const reload=await import('../web/ui/view-appearance.js?reload');
assert.equal(reload.getViewAppearance('active').effect,'ascii');assert.equal(reload.getViewAppearance('target').effect,'cel');
store.resetViewAppearance('active');
assert.equal(store.getViewAppearance('active').extraCenterColor,startupDefaults.appearance.extraCenterColor);
assert.equal(store.getViewAppearance('active').effect,startupDefaults.game.pieceAppearance);
assert.equal(store.getViewAppearance('active').opacity,100-Number(startupDefaults.game.activeTransparency));
assert.deepEqual(store.getViewAppearance('stack'),before);
const {palettePresets}=await import('../web/render/palette-presets.js');
for(const preset of palettePresets){
 assert(store.setViewPalettePreset('active',preset.id));
 assert.equal(store.viewPalettePreset('active'),preset.id);
 assert.deepEqual(store.getViewAppearance('stack'),before,'Presets affect only the chosen view');
 assert.equal(JSON.parse(saved.get(key)).views.active.palette[1],preset.colors.O);
}
assert(!store.setViewPalettePreset('active','missing'));
assert(!store.setViewPalettePreset('missing','standard'));
const custom=store.getViewAppearance('active').palette.slice();custom[1]='#123456';
store.setViewAppearance('active','palette',custom);assert.equal(store.viewPalettePreset('active'),'custom');
const paletteReload=await import('../web/ui/view-appearance.js?paletteReload');
assert.deepEqual(paletteReload.getViewAppearance('active').palette,custom);
const fixture=createBrowserFixture('');fixture.install();
try {
  for(const [id] of store.appearanceViews) {
    const page=store.createViewAppearancePage(id);
    const wrong=page.children.flatMap(row=>Array.from(row.children||[])).find(input=>input.id==='viewAppearance'+id+'-showWrongShapes');
    if(id==='active'||id==='reconstructed'){
      assert.equal(wrong.checked,true);
      store.setViewAppearance(id,'whole','cubies');
      assert.equal(wrong.disabled,true);
      store.setViewAppearance(id,'whole','whole');
      assert.equal(wrong.disabled,false);
    }else assert.equal(wrong,undefined);
    const gallery=page.children.find(field=>field.id==='viewAppearance'+id+'-gallery');
    const [category,,grid]=gallery.children[1].children;
    if(id==='target'){
      grid.children.find(b=>b.value==='arcade').onclick();
      category.value='surfaceShader';category.onchange();
      grid.children.find(b=>b.value==='wood').onclick();
      const result=store.getViewAppearance(id);
      assert.deepEqual([result.surfaceShader,result.screenShader,result.colorProcessing,result.effect],['wood','crt','ega','custom']);
      for(const key of tiles)assert(store.setViewAppearance(id,'effect',key));
      store.setViewAppearance(id,'effect','cel');
    }
    const shaders=page.children.find(field=>field.id==='viewAppearance'+id+'-shaders');
    const inputs=shaders.children.flatMap(row=>Array.from(row.children||[]));
    for(const field of ['surfaceShader','illustrationShader','screenShader','colorProcessing','shaderSpace','shaderSpeed'])
      assert.ok(inputs.find(input=>input.id==='viewAppearance'+id+'-'+field),id+' needs '+field);
    const outlines=page.children.find(field=>field.id==='viewAppearance'+id+'-outlines');
    const layers=outlines.children.flatMap(row=>Array.from(row.children||[])).find(input=>input.id==='viewAppearance'+id+'-wireMergeLayers');
    assert.ok(layers && !layers.checked && !layers.disabled,id+' must allow independent cross-view merging');
    assert.equal(page.children[1].children[1].id,'viewAppearance'+id+'-palettePreset');
    const swatches=page.children[2];
    assert.equal(swatches.className,'piece-color-swatches','Swatches stay directly under the preset on the same page');
    assert.equal(swatches.children.filter(c=>c.children?.some(input=>input.type==='color')).length,9);
    const extras=swatches.children.at(-1);
    assert.equal(extras.children.length,4);
    assert.ok(extras.children.every(row=>row.children.some(input=>input.type==='color')));
  }
} finally {fixture.restore();}
assert(store.setViewAppearance('active','showWrongShapes',0));
assert(!store.setViewAppearance('active','showWrongShapes',2));
assert(!store.setViewAppearance('stack','showWrongShapes',0));
const wrongReload=await import('../web/ui/view-appearance.js?wrongReload');
assert.equal(wrongReload.getViewAppearance('active').showWrongShapes,0);
assert.equal(wrongReload.getViewAppearance('reconstructed').showWrongShapes,1);
store.resetViewAppearance('active');assert.deepEqual(store.getViewAppearance('active').palette,shared.colors);
assert.equal(store.getViewAppearance('active').showWrongShapes,1);
store.setViewAppearance('reconstructed','effect','cel');
store.useActiveAppearance();
store.setViewAppearance('active','effect','ascii');
const inherited=await import('../web/ui/view-appearance.js?inherited');
assert.equal(inherited.hasViewAppearance('reconstructed'),false);
assert.equal(inherited.getViewAppearance('reconstructed').effect,'ascii');
inherited.setViewAppearance('reconstructed','effect','matte');
assert.equal(inherited.hasViewAppearance('reconstructed'),true);
assert.equal(inherited.getViewAppearance('active').effect,'ascii');
const outerBefore=store.getViewAppearance('familyOuter');
assert.equal(outerBefore.outlineExtras,0,'untouched outer cubes ignore legacy center outlines');
assert.equal(outerBefore.opacityExtras,100);
assert(store.setViewAppearance('family','opacityWhole',14));
assert(store.setViewAppearance('family','outlineWhole',1));
assert(store.setViewAppearance('family','transparencyGrain',2));
store.withViewAppearance('family',renderer,()=>{
  assert.deepEqual(store.getViewAppearance('familyOuter'),outerBefore,'center draw scope cannot seed outer settings');
});
assert(!store.setViewAppearance('family','explodeMenus',0));
assert(!store.setViewAppearance('familyOuter','explodeSpacing',6));
store.setViewAppearance('familyOuter','outlineWidth',4);
store.setViewAppearance('family','outlineWidth',2);
const outerReload=await import('../web/ui/view-appearance.js?outerReload');
assert.equal(outerReload.getViewAppearance('familyOuter').outlineWidth,4);
assert.equal(outerReload.getViewAppearance('family').outlineWidth,2);
assert(store.setViewAppearance('familyOuter','wireMergeLayers',1));
assert(!store.setViewAppearance('familyOuter','wireMergeLayers',2));
const layerReload=await import('../web/ui/view-appearance.js?layerReload');
assert.equal(layerReload.getViewAppearance('familyOuter').wireMergeLayers,1);
assert.equal(layerReload.getViewAppearance('familyOuter').wireMergeAcross,0);
assert.equal(layerReload.getViewAppearance('family').wireMergeLayers,0);
layerReload.resetViewAppearance('familyOuter');
assert.equal(layerReload.getViewAppearance('familyOuter').wireMergeLayers,0);
for(const [name,value] of Object.entries({effect:'crystal',illustrationShader:'hologram',screenShader:'ascii',
  colorProcessing:'mono',shaderSpace:'cubie',shaderTint:'#cc4499',shaderSpeed:1.2,shaderSeed:53}))
  assert(layerReload.setViewAppearance('familyOuter',name,value));
for(const [name,value] of [['surfaceShader','ascii'],['illustrationShader','crystal'],['shaderSpeed',-1],['shaderScale',0],['shaderTint','blue'],['shaderSeed',1.5],['shaderHue',181],['shaderAccent','yellow'],['shaderInkDensity',0],['shaderScreenSize',17]])
  assert(!layerReload.setViewAppearance('familyOuter',name,value));
const combo=await import('../web/ui/view-appearance.js?combo');
const edited=combo.getViewAppearance('familyOuter');
assert.deepEqual([edited.effect,edited.surfaceShader,edited.illustrationShader,edited.screenShader,edited.colorProcessing],
  ['custom','crystal','hologram','ascii','mono']);
assert.equal(edited.shaderSpeed,1.2);
assert.equal(combo.getViewAppearance('family').illustrationShader,'none');
combo.setViewAppearance('familyOuter','effect','dither');
const preset=combo.getViewAppearance('familyOuter');
assert.deepEqual([preset.surfaceShader,preset.illustrationShader,preset.screenShader,preset.colorProcessing,preset.shaderSeed],
  ['jelly','none','dither','original',53]);
combo.resetViewAppearance('familyOuter');
assert.equal(combo.getViewAppearance('familyOuter').shaderSpeed,0);
// In 0.1.9 the outer profile saved stale copies of the visibility switches.
saved.set(key,JSON.stringify({version:1,views:{
  family:{explodeOuterGrids:0,explodeMenus:1,explodeSpacing:6,opacityWhole:20},
  familyOuter:{explodeOuterGrids:1,explodeMenus:0,explodeSpacing:5,opacityWhole:70}
}}));
const migrated=await import('../web/ui/view-appearance.js?toggleMigration');
const outer=migrated.getViewAppearance('familyOuter');
assert.deepEqual([outer.explodeOuterGrids,outer.explodeMenus,outer.opacityWhole],[0,1,70]);
assert.equal(outer.explodeSpacing,undefined);
assert.equal(migrated.getViewAppearance('family').explodeOuterGrids,undefined);
migrated.resetViewAppearance('family');
const afterReset=await import('../web/ui/view-appearance.js?resetCenter');
assert.deepEqual(afterReset.getViewAppearance('familyOuter'),outer);
afterReset.setViewAppearance('familyOuter','explodeMenus',0);
const afterEdit=await import('../web/ui/view-appearance.js?editOuter');
assert.equal(afterEdit.getViewAppearance('familyOuter').explodeMenus,0);
assert.equal(afterEdit.getViewAppearance('family').explodeSpacing,4);
saved.set(key,JSON.stringify({version:999,views:{}}));
const future=await import('../web/ui/view-appearance.js?future');future.setViewAppearance('active','effect','cel');
assert.equal(JSON.parse(saved.get(key)).version,999,'Unknown preference versions remain intact');
console.log('PASS: independent view profiles, saved/reloaded preferences, validation, per-view resets, future versions and exception-safe geometry scopes.');
