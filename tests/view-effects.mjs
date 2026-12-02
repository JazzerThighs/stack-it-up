import './fixtures/behavior-defaults.mjs';
import assert from 'node:assert/strict';
import {createBrowserFixture} from './fixtures/browser.mjs';
import {renderPackets} from '../web/render/pipeline.js';
import {setViewAppearance,getViewAppearance} from '../web/ui/view-appearance.js';
const fixture=createBrowserFixture('');fixture.install();
const {gl}=fixture,uniforms=new Map(),draws=[],allocations=[],deletions=[],attachments=[];
gl.uniform1i=(name,value)=>uniforms.set(name,value);gl.uniform1f=(name,value)=>uniforms.set(name,value);
gl.texImage2D=(...args)=>allocations.push(args);gl.deleteTexture=t=>deletions.push(t);
gl.drawBuffers=list=>attachments.push(list);
gl.drawArrays=()=>draws.push(new Map(uniforms));
const renderer={gl,canvas:{width:640,height:480,dataset:{}},combined:true,appearance:'jelly',modelShape:'angular',uniforms:new Proxy({},{get:(_,key)=>key}),program:{},transparentBuffer:{}};
setViewAppearance('active','effect','ascii');setViewAppearance('active','asciiSize',1.7);setViewAppearance('active','lightIntensity',2);
setViewAppearance('stack','effect','cel');setViewAppearance('stack','lightIntensity',.5);
const packets=['stack','active'].map(id=>({id,target:{vao:{},count:3,data:new Float32Array(27)},opacity:1,breathe:1,type:gl.TRIANGLES}));
renderPackets.call(renderer,packets,{customLayers:false});
assert.equal(draws[0].get('appearance'),3);assert.equal(draws[1].get('appearance'),4);
assert.equal(draws[0].get('lightIntensity'),.5);assert.equal(draws[1].get('lightIntensity'),2);
assert.equal(draws[0].get('viewOwner'),1);assert.equal(draws[1].get('viewOwner'),2);
assert.deepEqual(attachments.at(-1),[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
assert.equal(renderer.viewEffectsPass.profiles[1].asciiSize,1.7);
assert.equal(allocations.length,2);renderPackets.call(renderer,packets,{customLayers:false});assert.equal(allocations.length,2,'Stable views reuse color and ownership textures');
renderer.canvas.width=800;renderPackets.call(renderer,packets,{customLayers:false});assert.equal(allocations.length,4);
renderer.viewEffectsPass.destroy();assert.equal(deletions.length,2);
assert.equal(getViewAppearance('stack').effect,'cel');assert.equal(renderer.appearance,'jelly');
// Identical mesh packets go through all three packing views. Each physical
// category should enable only its own triangles, even on a moving layer.
const {wireframePackets}=await import('../web/render/wireframes.js');
const cells=Array(27).fill(null);
for(const i of [0,1,3,4])cells[i]={piece:0};
cells[13]={piece:1};cells[26]={piece:-1};
const data=new Float32Array(81);
for(const [triangle,center] of [-1,0,1].entries())for(let vertex=0;vertex<3;vertex++)
  data.fill(center,triangle*27+vertex*9,triangle*27+vertex*9+3);
const target={count:9,data};
for(const [id,displayId] of [['family','familyExploreCube'],['start','practiceLeft'],['target','practiceRight']]){
  const view={gl,cells,displayId};
  for(const [i,key] of ['wireWhole','wireFragments','wireExtras'].entries()){
    setViewAppearance(id,key,1);
    const draws=wireframePackets(view,[{target,id:'packing',type:gl.TRIANGLES}]);
    assert.deepEqual(draws.filter(p=>p.wire).map(p=>[p.first,p.count]),[[3*i,3]]);
    setViewAppearance(id,key,0);
  }
}
fixture.restore();
console.log('PASS: combined Active/Stack have independent effects and lights, shared depth/ownership attachments, cached textures and cleanup.');
