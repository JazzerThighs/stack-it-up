import {shaderCodes} from './shader-settings.js';
import {surfaceGLSL} from './surface-glsl.js';
import {illustrationGLSL} from './illustration-glsl.js';
import {colorGLSL} from './color-glsl.js';
import {materialsGLSL} from './material-glsl.js';
import {gameboyLightingGLSL} from './gameboy-lighting.js';
import {transparencyGLSL} from './transparency.js';
// Retained WebGL geometry. Orbiting changes uniforms only; no mesh rebuilds,
// triangle sorting, or idle redraws unless an animated effect is enabled.
const VS = `#version 300 es
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec3 color; layout(location=3) in vec3 coveragePosition;
uniform bool fixedShape;uniform mat3 modelRotation; uniform float modelScale; uniform vec3 modelOffset;
uniform mat3 orientation; uniform vec2 scale; uniform float breath; uniform float surfacePulse; uniform float cameraDistance;
out vec3 meshPoint,cubePoint;out vec3 triangleEdge; out vec3 viewPosition; out vec3 n; out vec3 rgb; flat out vec3 coverageAnchor;
vec3 rotate(vec3 p){return orientation*p;}
void main(){int corner=gl_VertexID%3;triangleEdge=vec3(corner==0,corner==1,corner==2);vec3 cell=floor(position+vec3(.5));vec3 local=cell+(position-cell)*breath+normal*surfacePulse;vec3 p=rotate((fixedShape?modelRotation*(cell*modelScale)+(local-cell)*modelScale:modelRotation*(local*modelScale))+modelOffset);float w=cameraDistance>0.?1.-p.z/cameraDistance:1.;float clipZ=cameraDistance>0.?((21./19.)*(cameraDistance-p.z)-40./19.)/cameraDistance:-p.z/8.;meshPoint=position;cubePoint=modelRotation*position+modelOffset/max(.00001,modelScale);viewPosition=p;gl_Position=vec4(p.xy*scale,clipZ,w);n=rotate(fixedShape?normal:modelRotation*normal);rgb=color;coverageAnchor=coveragePosition;}`;
const fragmentBody = `#version 300 es
precision highp float;
uniform int outlineMode;uniform highp sampler2D outlineDepth,solidDepth;uniform float outlineRadius;
in vec3 triangleEdge; uniform float wireWidth,wireAlpha,wireModelAlpha; uniform vec3 wireColor;uniform bool wireFollowShader;
in vec3 viewPosition;in vec3 n;in vec3 rgb;uniform bool gameboyLighting;uniform int ditherSeed;flat in vec3 coverageAnchor;uniform bool screenDoor;uniform bool unlit;uniform float opacity;uniform int appearance;uniform float pixelRatio;
uniform vec3 lightDirection;
uniform float transparencyGrain, transparencyResponse;
uniform float lightIntensity, lightAmbient, ditherLevels, ditherSize, ditherContrast, ditherMidpoint;
uniform int viewOwner;uniform bool mixedEffects;
layout(location=0) out vec4 outColor;layout(location=1) out vec4 ownerColor;
float bayer(vec2 point) {
  ivec2 p=ivec2(mod(floor(point),4.));
  const float matrix[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (matrix[p.y*4+p.x]+.5)/16.;
}
${transparencyGLSL}
${gameboyLightingGLSL}
${materialsGLSL}
${surfaceGLSL}
${illustrationGLSL}
${colorGLSL}
vec3 shade(vec3 rgb){
vec3 norm=normalize(n);
float direct=gameboyLighting?gameboyLight(viewPosition,norm,lightDirection):max(0.,dot(norm,lightDirection));
float light=clamp(direct*lightIntensity,0.,1.);
float illumination=clamp(lightAmbient+(1.-lightAmbient)*light,0.,1.);
float shine=pow(max(0.,dot(norm,normalize(lightDirection+vec3(0.,0.,1.001)))),28.)*.24*lightIntensity;
// Game Boy's dark ink must not acquire an additive white specular highlight.
vec3 shaded=gameboyLighting?rgb*illumination:rgb*illumination+shine;
if(unlit)return rgb;
vec3 plain=shaded;
if(material==1) shaded=rgb*(lightAmbient+(1.-lightAmbient)*(.25+.75*light));
if(material==2) shaded=rgb*(illumination<.4?.3:illumination<.7?.65:1.);
if(appearance==5) shaded=rgb*illumination;
if(screenStyle==2 && material==0) shaded=clamp(rgb*(lightAmbient+.20+1.70*light),0.,1.);
if(material>=MAT_CRYSTAL || illustrationMix>0.){
  vec3 pattern=patternPoint();
  vec3 tinted=mix(rgb,filterTint*max(.35,max(rgb.r,max(rgb.g,rgb.b))),filterMix);
  if(material>=MAT_CRYSTAL)shaded=surfaceColor(tinted,norm,pattern,illumination);
  if(material!=0)shaded=mix(plain,shaded,surfaceMix);
  if(illustrationMix>0.)shaded=mix(shaded,illustrationColor(shaded,tinted,norm,pattern,illumination),illustrationMix);
}else if(material!=0)shaded=mix(plain,shaded,surfaceMix);
// Keep the original brightness ramp for the standalone Dithered preset.
if(screenStyle==1){
  float brightness=material==0 && illustrationMix==0.?illumination:max(shaded.r,max(shaded.g,shaded.b));
  float coverage=clamp((brightness-ditherMidpoint)*ditherContrast+.5,0.,1.);
  coverage=floor(coverage*(ditherLevels-1.)+.5)/(ditherLevels-1.);
  vec3 ink=material==0 && illustrationMix==0.?rgb:shaded/max(.001,brightness);
  shaded=ink*step(bayer(gl_FragCoord.xy/(mixedEffects?max(1.,round(ditherSize*pixelRatio)):1.)),coverage);
}
if(colorMode!=COLOR_ORIGINAL)shaded=mix(shaded,processColor(shaded),colorStrength);
return tone.x*((shaded-.5)*tone.y+.5);
}
vec3 overlayColor(){return wireFollowShader?shade(wireColor):wireColor;}
vec3 ownerWeights(){return vec3(viewOwner==1,viewOwner==2,viewOwner==3);}
void main(){
if(outlineMode==1){outColor=vec4(1.);ownerColor=vec4(0.);return;}
if(outlineMode==2){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(outlineDepth,0);
  if(gl_FragCoord.z>texelFetch(outlineDepth,p,0).r+.000001)discard;
  float coverage=0.;
  for(int i=0;i<16;i++){
    float angle=float(i)*.39269908;
    vec2 delta=vec2(cos(angle),sin(angle))*max(1.,outlineRadius);
    ivec2 q=p+ivec2(round(delta));
    if(any(lessThan(q,ivec2(0))) || any(greaterThanEqual(q,size)))continue;
    float neighbor=texelFetch(outlineDepth,q,0).r;
    float blocker=texelFetch(solidDepth,q,0).r;
    // A hidden neighbor cannot continue the visible silhouette. Keep the
    // border of the foreground piece without tracing the occluder itself.
    if(neighbor==1. || (neighbor>blocker+.000001 && gl_FragCoord.z<=blocker+.000001))
      coverage=min(1.,outlineRadius);
  }
  if(coverage==0.)discard;
  outColor=vec4(overlayColor(),coverage*wireAlpha*opacity);
  ownerColor=vec4(wireFollowShader?ownerWeights():vec3(0.),outColor.a);
  return;
}
vec3 surface=shade(rgb);
float line=0.;
if(wireAlpha>0.){
  vec3 distancePx=triangleEdge/max(fwidth(triangleEdge),vec3(.000001));
  float edge=min(distancePx.x,min(distancePx.y,distancePx.z));
  float halfWidth=.5*wireWidth*pixelRatio;
  line=wireAlpha*(1.-smoothstep(halfWidth-.5,halfWidth+.5,edge));
}
float coverage=line+(1.-line)*wireModelAlpha;
if(coverage<=0.)discard;
if(line>0.)surface=mix(surface,overlayColor(),line/coverage);
float alpha=opacity*coverage;
if(screenDoor && alpha<1.) {
  vec2 pixel=floor(gl_FragCoord.xy/(transparencyGrain*(screenStyle==1?1.:max(pixelRatio,1.))));
  float threshold=transparencyThreshold(pixel,coverageAnchor);
  if(pow(alpha,transparencyResponse)<=threshold)discard;
}
outColor=vec4(surface,screenDoor?1.:alpha);
ownerColor=vec4(ownerWeights()*(wireFollowShader?1.:1.-line/coverage),outColor.a);}`;

// Only compile the expensive procedural branches used by this canvas. A
// renderer can contain several profiles, so retain their union. Fixed vertex
// locations keep existing VAOs valid when a different program is selected.
const features=[['surfaceShader','MAT','material'],['illustrationShader','INK','illustration'],['colorProcessing','COLOR','colorMode']];
export function materialKey(profiles){
  const keys=new Set();
  for(const profile of profiles)for(const [field,prefix] of features){
    const id=profile[field];
    if(shaderCodes[field][id]>(field==='surfaceShader'?2:0))keys.add(prefix+'_'+id.toUpperCase());
  }
  return [...keys].sort().join(' ');
}
export function fragmentFor(key){
  const selected=key===undefined?null:new Set(key.split(' '));
  const definitions=[];
  for(const [field,prefix,uniform] of features)for(const id of Object.keys(shaderCodes[field])){
    const name=prefix+'_'+id.toUpperCase();
    const condition=!selected || selected.has(name)?'('+uniform+'=='+name+')':'false';
    definitions.push('#define USE_'+name+' '+condition);
  }
  return fragmentBody.replace('precision highp float;',()=>['precision highp float;',...definitions].join('\n'));
}
export const FS=fragmentFor();
export { VS };
