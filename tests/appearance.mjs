import assert from 'node:assert/strict';
import {startupDefaults} from '../web/ui/startup-defaults.js';
import {createSettingsStore} from '../web/ui/settings-store.js';
import {appearanceSchema} from '../web/ui/appearance-schema.js';
const defaults=createSettingsStore(appearanceSchema).values;
import {appearances,appearanceIndex} from '../web/render/appearance.js';
import {FS} from '../web/render/shaders.js';
assert.deepEqual(appearances.map(([id])=>id),['jelly','dither','matte','cel','ascii','gameboy']);
for(const [style,branch,expression]of [['cel','material==2','rgb*(illumination<.4?'],['ascii','screenStyle==2 && material==0','clamp(rgb*'],['gameboy','appearance==5','rgb*illumination']]) {
 assert(FS.includes(`if(${branch}) shaded=${expression}`),`${style} selects its intended shader branch`);
}
assert.equal(appearanceIndex('unknown'),0);
const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
const palette=await import('../web/render/palette.js');
const {colors,setPieceColor,resetPalette,defaultColors}=palette;
assert.deepEqual(defaultColors,['#000000',...['O','T','L','J','S','Z','B','D','F'].map(k=>startupDefaults.palette[k].toLowerCase())]);
assert(!setPieceColor(0,'#ffffff'));assert(!setPieceColor(1,'red'));
assert(setPieceColor(4,'#AaBBcc'));assert.equal(colors[4],'#aabbcc');
const reloaded=await import('../web/render/palette.js?reload');
assert.equal(reloaded.colors[4],'#aabbcc');
assert.equal(reloaded.packingPalette.b,'#aabbcc');
resetPalette();assert.deepEqual(colors,defaultColors);
storage.set('stack-it-up.palette','not JSON');
const corrupted=await import('../web/render/palette.js?corrupted');assert.deepEqual(corrupted.colors,defaultColors);
const {AsciiPass}=await import('../web/render/ascii-pass.js');
let allocations=0,draws=0,deletions=0;const bindings=[];
const enums=new Map();
const gl=new Proxy({
 createProgram:()=>({}),createShader:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,
 createTexture:()=>({}),createRenderbuffer:()=>({}),createFramebuffer:()=>({}),createVertexArray:()=>({}),
 checkFramebufferStatus:()=>gl.FRAMEBUFFER_COMPLETE,
 bindFramebuffer:(_,value)=>bindings.push(value),texImage2D:()=>allocations++,drawArrays:()=>draws++,
 deleteTexture:()=>deletions++,deleteRenderbuffer:()=>deletions++,deleteFramebuffer:()=>deletions++,deleteVertexArray:()=>deletions++,deleteProgram:()=>deletions++,
},{get:(o,k)=>k in o?o[k]:k===k.toUpperCase()?(enums.has(k)?enums.get(k):(enums.set(k,enums.size+1),enums.get(k))):()=>{}});
const pass=new AsciiPass(gl);
pass.begin(640,480);pass.finish(1);pass.begin(640,480);pass.finish(1);
assert.equal(allocations,1);assert.equal(draws,2);assert.equal(bindings.at(-1),null);
pass.begin(480,640);pass.finish(2);assert.equal(allocations,2);assert.equal(pass.height,640);
pass.destroy();assert.equal(deletions,5);
console.log('PASS: palette persistence/validation/reset and ASCII retained framebuffer, resize, target restoration and cleanup.');

const visual=await import('../web/render/visual-settings.js');
const {visualSettings,setVisualSetting,resetVisualSettings,faceLight,lightDirection}=visual;
assert.equal(visualSettings.ditherLevels,defaults.ditherLevels);
assert(!setVisualSetting('missing',1));assert(!setVisualSetting('ditherLevels',NaN));
setVisualSetting('ditherLevels',3.7);assert.equal(visualSettings.ditherLevels,4);
setVisualSetting('asciiCoverage',0);assert.equal(visualSettings.asciiCoverage,.02);
setVisualSetting('lightIntensity',100);assert.equal(visualSettings.lightIntensity,3);
setVisualSetting('lightAzimuth',90);setVisualSetting('lightElevation',0);
assert(Math.abs(lightDirection()[0]-1)<1e-10);
faceLight();assert.deepEqual(lightDirection(),[0,0,1]);
setVisualSetting('asciiSize',1.5);resetVisualSettings('dither');
assert.equal(visualSettings.ditherLevels,defaults.ditherLevels);assert.equal(visualSettings.asciiSize,1.5);
const restored=await import('../web/render/visual-settings.js?restore');assert.equal(restored.visualSettings.asciiSize,1.5);
resetVisualSettings();assert.equal(visualSettings.asciiSize,defaults.asciiSize);
console.log('PASS: lighting coordinates, saved filter controls, numeric validation and independent resets.');

const {DitherPass,pixelLayout}=await import('../web/render/dither-pass.js');
assert.deepEqual(pixelLayout(641,479,2,2),{block:4,width:161,height:120});
const viewports=[];gl.viewport=(...args)=>viewports.push(args);
Object.defineProperty(globalThis,'devicePixelRatio',{configurable:true,value:2});
setVisualSetting('ditherSize',2);
const dither=new DitherPass(gl);const beforeAllocations=allocations;
dither.begin(641,479);assert.deepEqual(viewports.at(-1),[0,0,161,120]);
dither.finish(2);assert.deepEqual(viewports.at(-1),[0,0,641,479]);
dither.begin(641,479);dither.finish(2);assert.equal(allocations,beforeAllocations+1);
setVisualSetting('ditherSize',3);dither.begin(641,479);dither.finish(2);
assert.deepEqual(dither.layout,{block:6,width:107,height:80});assert.equal(allocations,beforeAllocations+2);
dither.destroy();resetVisualSettings();
console.log('PASS: whole-scene dither renders at low resolution, restores output viewport, reuses buffers and resizes with pixel tuning.');

assert(setVisualSetting('solidColor','#abc123'));assert.equal(visualSettings.solidColor,'#abc123');
assert(!setVisualSetting('solidColor','invalid'));resetVisualSettings('solid');
assert.equal(visualSettings.solidUniform,defaults.solidUniform);assert.equal(visualSettings.solidColor,defaults.solidColor);assert.equal(visualSettings.solidFixed,defaults.solidFixed);
console.log('PASS: chosen solid color validation and requested display defaults.');
