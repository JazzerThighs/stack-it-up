import {ScenePass} from './scene-pass.js';
import {ASCII_FRAGMENT} from './ascii-pass.js';
import {shaderCodes,shaderDefaults} from './shader-settings.js';
import {screenGLSL} from './screen-glsl.js';

// One shared depth buffer keeps the combined cube physically occluded. A second
// color attachment records which view owns each pixel, so post effects cannot
// turn the other view into glyphs or apply its pixel size to the whole scene.
const glyphs=ASCII_FRAGMENT.slice(ASCII_FRAGMENT.indexOf('const int glyphs'),ASCII_FRAGMENT.indexOf('void main()'));
export const viewEffectsFragment=`#version 300 es
precision highp float;
uniform sampler2D scene, owners;
uniform vec2 resolution;
uniform float pixelRatio;
uniform int profileCount,effects[3];
uniform float sizes[3], exposure[3], density[3], coverage[3], blend[3], pixels[3];
out vec4 outColor;
${glyphs}
${screenGLSL}
// Sample coverage and premultiplied color on the same grid. Every output
// pixel of a block (or character) sees the same set of visible fragments.
vec4 grain(int id){
  bool ascii=effects[id]==SCREEN_ASCII;
  vec2 size=ascii?vec2(8.,12.)*pixelRatio*sizes[id]:vec2(max(1.,round(pixels[id]*pixelRatio)));
  vec2 cell=floor(gl_FragCoord.xy/size);
  vec4 sum=vec4(0.);
  float peak=0.;
  for(int y=0;y<3;y++)for(int x=0;x<3;x++){
    ivec2 p=ivec2(min((cell+(vec2(x,y)+.5)/3.)*size,resolution-1.));
    float owned=dot(texelFetch(owners,p,0).rgb,channel(id));
    vec4 sampleColor=texelFetch(scene,p,0);
    sum.rgb+=sampleColor.rgb*(owned/max(sampleColor.a,.0001));
    sum.a+=owned;
    peak=max(peak,owned);
  }
  if(!ascii)return sum/9.;
  if(sum.a<=0.)return vec4(0.);
  vec3 straight=clamp(sum.rgb/sum.a*exposure[id],0.,1.);
  float visibility=peak*smoothstep(0.,coverage[id],sum.a/(9.*peak));
  float level=clamp(dot(straight,vec3(.2126,.7152,.0722))*8.*density[id],0.,6.);
  int glyph=int(floor(level));
  ivec2 pixel=ivec2(floor(fract(gl_FragCoord.xy/size)*vec2(8.,12.)));
  float ink=mix(glyphInk(glyph,pixel.x-1,9-pixel.y),glyphInk(min(glyph+1,6),pixel.x-1,9-pixel.y),mix(step(.5,fract(level)),smoothstep(0.,1.,fract(level)),blend[id]));
  return vec4(straight*ink*visibility,visibility);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 color=texelFetch(scene,p,0);
  vec3 weights=texelFetch(owners,p,0).rgb;
  float shaded=0.;
  for(int id=0;id<profileCount;id++){
    if(effects[id]!=SCREEN_NONE)shaded+=dot(weights,channel(id));
  }
  // Only plain surfaces and opt-out lines keep a display-resolution edge.
  // Depth testing has already removed hidden contributions from the samples.
  float native=clamp(color.a-shaded,0.,1.);
  if(native>=1.){outColor=vec4(color.rgb,1.);return;}
  vec4 filtered=vec4(0.);
  for(int id=0;id<profileCount;id++){
    if(effects[id]==SCREEN_DITHER || effects[id]==SCREEN_ASCII)filtered+=grain(id);
    else if(effects[id]!=SCREEN_NONE)filtered+=displayEffect(id);
  }
  vec3 raw=color.rgb*(native/max(color.a,.0001));
  float available=1.-native;
  outColor=vec4(raw+filtered.rgb*min(1.,available/max(filtered.a,.0001)),1.);
}`;
export class ViewEffectsPass extends ScenePass {
  constructor(gl){
    super(gl,viewEffectsFragment);
    for(const name of ['owners','profileCount','effects','detail','strength','phase','sizes','exposure','density','coverage','blend','pixels'])this.uniforms[name]=gl.getUniformLocation(this.program,name);
    this.owners=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.owners);
    for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,name,gl.NEAREST);
    for(const name of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,name,gl.CLAMP_TO_EDGE);
  }
  begin(width,height){
    const gl=this.gl,resized=width!==this.width||height!==this.height;
    // Resize both attachments before ScenePass checks framebuffer completeness.
    if(resized){gl.bindTexture(gl.TEXTURE_2D,this.owners);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);}
    super.begin(width,height);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,this.owners,0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  }
  finish(pixelRatio){
    const gl=this.gl;gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.owners);gl.uniform1i(this.uniforms.owners,1);
    gl.uniform1i(this.uniforms.profileCount,this.profiles.length);
    gl.uniform1iv(this.uniforms.effects,this.profiles.map(p=>shaderCodes.screenShader[p.screenShader??p.effect]??0));
    gl.uniform1fv(this.uniforms.detail,this.profiles.map(p=>p.shaderScreenSize??shaderDefaults.shaderScreenSize));
    gl.uniform1fv(this.uniforms.strength,this.profiles.map(p=>(p.shaderScreenStrength??100)/100));
    gl.uniform1fv(this.uniforms.phase,this.profiles.map(p=>((this.seconds||0)*(p.shaderSpeed||0))%20));
    for(const [name,key]of [['sizes','asciiSize'],['exposure','asciiExposure'],['density','asciiDensity'],['coverage','asciiCoverage'],['blend','asciiBlend'],['pixels','ditherSize']])gl.uniform1fv(this.uniforms[name],this.profiles.map(p=>p[key]));
    super.finish(pixelRatio);
  }
  destroy(){this.gl.deleteTexture(this.owners);super.destroy();}
}
