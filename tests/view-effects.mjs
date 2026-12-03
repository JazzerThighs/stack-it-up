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
const {box}=await import('../web/render/geometry.js');
const broad=[];
box(broad,[0,-1,-1],.45,[1,1,1]);
for(let n=0;n<broad.length;n+=9)broad[n]=broad[n]*2+.5;
const broadTarget={data:new Float32Array(broad),count:broad.length/9};
for(const [id,displayId] of [['family','familyExploreCube'],['start','practiceLeft'],['target','practiceRight'],['stack',null]]){
  const state=new Uint32Array(54);
  for(const i of [9,18])state[i]=1;
  const cellData=Array(27).fill(null);
  for(const i of [9,18])cellData[i]={piece:0};
  const view={gl,cells:cellData,state,displayId,buffer:()=>({}),upload(t,data){t.data=data;t.count=data.length/9;}};
  setViewAppearance(id,'wireFragments',1);
  setViewAppearance(id,'outlineFragments',1);
  setViewAppearance(id,'opacityFragments',43);
  setViewAppearance(id,'wireOpacityFragments',76);
  setViewAppearance(id,'outlineOpacityFragments',34);
  const draws=wireframePackets(view,[{target:broadTarget,id:displayId?'packing':'stack',type:gl.TRIANGLES}]);
  const surfaces=draws.filter(p=>!p.wire?.outline),outlines=draws.filter(p=>p.wire?.outline);
  assert.ok(surfaces.length && surfaces.every(p=>p.wire.modelAlpha===.43 && p.wire.alpha===.76));
  assert.equal(outlines.length,2);
  for(const draw of outlines){
    assert.equal(draw.opacity,1);assert.equal(draw.wire.alpha,.34);
    const cx=Math.floor(Math.log2(draw.shape)/9)-1;
    for(let n=draw.first*9;n<(draw.first+draw.count)*9;n+=9)assert.ok(Math.abs(draw.target.data[n]-cx)<=.50001,'Outline triangles must stay inside their source cubie');
  }
}
fixture.restore();
console.log('PASS: combined Active/Stack have independent effects and lights, shared depth/ownership attachments, cached textures and cleanup.');
