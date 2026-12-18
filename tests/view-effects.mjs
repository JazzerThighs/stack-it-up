import './fixtures/behavior-defaults.mjs';
import assert from 'node:assert/strict';
import {createBrowserFixture} from './fixtures/browser.mjs';
import {renderPackets} from '../web/render/pipeline.js';
import {setViewAppearance,getViewAppearance} from '../web/ui/view-appearance.js';
let cancelled;
const fixture=createBrowserFixture('',{globals:{cancelAnimationFrame:id=>{cancelled=id;}}});fixture.install();
const {gl}=fixture,uniforms=new Map(),draws=[],allocations=[],deletions=[],attachments=[];
gl.uniform1i=(name,value)=>uniforms.set(name,value);gl.uniform1f=(name,value)=>uniforms.set(name,value);
gl.uniform1iv=(name,value)=>uniforms.set(name,value);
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
setViewAppearance('active','surfaceShader','crystal');
setViewAppearance('active','illustrationShader','hologram');
setViewAppearance('stack','screenShader','dither');
setViewAppearance('reconstructed','effect','hologram');
setViewAppearance('reconstructed','colorProcessing','mono');
draws.length=0;
renderPackets.call(renderer,[...packets,{...packets[1],id:'floating',appearanceId:'reconstructed'}],{customLayers:false});
assert.deepEqual(draws.slice(0,3).map(d=>['material','illustrationMix','screenStyle','colorMode'].map(k=>d.get(k))),
  [[2,0,1,0],[3,.8,2,0],[0,.8,0,1]],'Each visible game layer keeps its entire shader combination');
assert.deepEqual(renderer.viewEffectsPass.profiles.map(p=>p.screenShader),['dither','ascii','none']);
setViewAppearance('stack','effect','arcade');
setViewAppearance('active','effect','dots');
setViewAppearance('reconstructed','screenShader','oil');
renderPackets.call(renderer,[...packets,{...packets[1],id:'floating',appearanceId:'reconstructed'}],{customLayers:false});
assert.deepEqual(uniforms.get(renderer.viewEffectsPass.uniforms.effects),[4,5,12]);
setViewAppearance('stack','effect','cel');
setViewAppearance('active','effect','ascii');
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
  // Only a narrow strip reaches cell 18. No triangle center lies in it.
  // It still needs its own border when these cells belong to different sets.
  const face=[[0,-1.4],[.56,-1.4],[.56,-.6],[0,-1.4],[.56,-.6],[0,-.6]];
  const stripTarget={data:new Float32Array(face.flatMap(([x,y])=>[x,y,-1,0,0,1,1,1,1])),count:6};
  state[27+9]=1;state[27+18]=2;cellData[18]={piece:1};
  setViewAppearance(id,'wireMergeSet',1);
  const stripDraws=wireframePackets(view,[{target:stripTarget,id:displayId?'packing':'stack',type:gl.TRIANGLES}]);
  assert.deepEqual(stripDraws.filter(p=>p.wire?.outline).map(p=>p.shape),[1<<9,1<<18],id+' must preserve both set boundaries');
  setViewAppearance(id,'wireMergeSet',0);
}
const {outlineGroups}=await import('../web/render/outline-mask.js');
const outlines=(view,packets)=>wireframePackets(view,packets).filter(p=>p.wire?.outline);
const stack=new Uint32Array(54);
for(const i of [0,1,2,3]){stack[i]=1;stack[27+i]=i<2?1:2;}
const stackView={gl,state:stack};
const stackPackets=[0,1,2,3].map(wireCell=>({id:'stack',wireCell,type:gl.TRIANGLES,target}));
const gamePackets=[...stackPackets,...['active','reconstructed'].map(appearanceId=>({
  id:appearanceId==='active'?'active':'floating',appearanceId,type:gl.TRIANGLES,
  target:{count:3,wireGroups:[{category:'wireFragments',shape:3,cell:0,first:0}]}
}))];
for(const id of ['stack','active','reconstructed']){
  setViewAppearance(id,'outlineFragments',1);
  setViewAppearance(id,'wireMergeSet',1);
}
const gameGroups=()=>outlineGroups(outlines(stackView,gamePackets));
assert.deepEqual(gameGroups().map(g=>g.group.length),[2,2,1,1],'Same-color stack sets and matching masks in other views stay separate');
for(const id of ['stack','active','reconstructed'])setViewAppearance(id,'wireMergeAcross',1);
assert.deepEqual(gameGroups().map(g=>g.group.length),[4,1,1],'Across sets stays inside each game view');
setViewAppearance('stack','wireMergeAcross',0);
setViewAppearance('stack','wireMergeLayers',1);
assert.ok(gameGroups().every(g=>!g.peers.length),'One view cannot opt another view in');
setViewAppearance('active','wireMergeLayers',1);
assert.deepEqual(gameGroups().map(g=>[g.group.length,g.peers.length]),[[2,1],[2,1],[1,4],[1,0]]);
setViewAppearance('reconstructed','wireMergeLayers',1);
const scene=outlines(stackView,gamePackets);
assert.deepEqual(outlineGroups(scene.slice(0,4),scene).map(g=>g.peers.length),[2,2],'Custom draw passes may read other views without merging sibling sets');
const packingView={gl,displayId:'familyExploreCube',cells:[{piece:0},{piece:0},{piece:1},{piece:1}]};
const packingPackets=stackPackets.map(p=>({...p,id:'packing',opacity:1}));
const outerPackets=packingPackets.map(p=>({...p,appearanceId:'familyOuter',outlineLayer:'outer:'+(p.wireCell>>1)}));
const mixed=[...packingPackets,...outerPackets];
setViewAppearance('family','wireFragments',0);
setViewAppearance('family','opacityFragments',25);
setViewAppearance('family','outlineFragments',1);
assert.deepEqual(wireframePackets(packingView,mixed).filter(p=>!p.wire).map(p=>p.opacity),[.25,.25,.25,.25,1,1,1,1]);
assert.deepEqual(outlines(packingView,mixed).map(p=>p.outlineLayer),Array(4).fill('family'));
setViewAppearance('familyOuter','opacityFragments',60);
setViewAppearance('familyOuter','outlineFragments',1);
setViewAppearance('family','outlineFragments',0);
assert.deepEqual(wireframePackets(packingView,mixed).filter(p=>!p.wire).map(p=>p.opacity),[.25,.25,.25,.25,.6,.6,.6,.6]);
assert.deepEqual(outlines(packingView,mixed).map(p=>p.outlineLayer),['outer:0','outer:0','outer:1','outer:1']);
for(const id of ['family','familyOuter']){
  setViewAppearance(id,'outlineFragments',1);
  setViewAppearance(id,'wireMergeSet',1);
  setViewAppearance(id,'wireMergeAcross',1);
}
const cubeGroups=()=>outlineGroups(outlines(packingView,mixed));
assert.deepEqual(cubeGroups().map(g=>g.group.length),[4,2,2]);
setViewAppearance('family','wireMergeAcross',0);
setViewAppearance('familyOuter','wireMergeLayers',1);
assert.deepEqual(cubeGroups().map(g=>[g.group.length,g.peers.length]),[[2,0],[2,0],[2,2],[2,2]]);
setViewAppearance('family','wireMergeLayers',1);
assert.deepEqual(cubeGroups().map(g=>g.peers.length),[4,4,6,6]);
const {patternFrames,animateMaterials}=await import('../web/render/materials.js');
const {turnTransform}=await import('../web/render/transforms.js');
const rotation=turnTransform(0,1).map(Math.round);
const turned=[{assemblyOrigin:26,solidRotation:rotation}];
const frames=patternFrames({cells:turned},'packing');
assert.deepEqual(Array.from(frames.origin.slice(0,3)),[1,1,1]);
assert.deepEqual(Array.from(frames.basis.slice(0,9)),rotation);
const pose={origin:[0,0,0],center:[1,1,1],rotation};
const placed=patternFrames({state:{stackShapes:[{origin:26,patternPose:pose}]}},'stack');
assert.deepEqual(Array.from(placed.origin.slice(0,3)),[0,0,0]);
const animated={requestDraw(){},canvas:{isConnected:false}};
const scan={illustrationShader:'hologram',shaderIllustrationStrength:80,shaderSpeed:1};
assert.equal(animateMaterials(animated,[scan]),false,'Reduced motion pauses scan lines');
globalThis.matchMedia=()=>({matches:false});
assert.equal(animateMaterials(animated,[scan]),true);
const scheduled=animated.shaderFrame;
assert.ok(scheduled);
animateMaterials(animated,[scan]);
assert.equal(animated.shaderFrame,scheduled);
animateMaterials(animated,[{...scan,shaderSpeed:0}]);
assert.equal(animated.shaderFrame,0);
assert.equal(cancelled,scheduled);
for(const effect of [{screenShader:'vhs',shaderScreenStrength:100},{screenShader:'ripple',shaderScreenStrength:100},...['plasma','lava','aurora','galaxy','caustics'].map(surfaceShader=>({surfaceShader,shaderSurfaceStrength:100}))]){
  assert.equal(animateMaterials(animated,[{...effect,shaderSpeed:1}]),true);
  assert.equal(animateMaterials(animated,[{...effect,shaderSpeed:0}]),false);
}
fixture.restore();
console.log('PASS: combined Active/Stack have independent effects and lights, shared depth/ownership attachments, cached textures and cleanup.');
