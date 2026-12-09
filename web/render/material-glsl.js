import {shaderConstants} from './shader-settings.js';
export const materialsGLSL=`
${shaderConstants('surfaceShader','MAT')}
${shaderConstants('illustrationShader','INK')}
${shaderConstants('colorProcessing','COLOR')}
uniform int material,illustration,screenStyle,colorMode,patternSpace;
uniform float surfaceMix,illustrationMix,filterMix,scanPhase;
uniform vec3 tone,filterTint,patternParams;
uniform mat3 pieceBasis[27],undoTurn;
uniform vec3 pieceOrigin[27],turnSlice;
in vec3 meshPoint,cubePoint;

vec3 patternPoint(){
  vec3 p=cubePoint;
  if(patternSpace==0){
    float pixelSize=screenStyle==1 && !mixedEffects?max(1.,round(ditherSize*pixelRatio)):1.;
    p=vec3(gl_FragCoord.xy*pixelSize/(96.*pixelRatio),0.);
  }else if(patternSpace>=2){
    p=meshPoint;
    float depth=turnSlice.x==0.?p.x:turnSlice.x==1.?p.y:p.z;
    if(turnSlice.z>0. && abs(depth-turnSlice.y)<turnSlice.z)p=undoTurn*p;
    vec3 cell=clamp(floor(p+.5),-1.,1.);
    int i=int(dot(cell+1.,vec3(9.,3.,1.)));
    p=transpose(pieceBasis[i])*(p-cell);
    if(patternSpace==2)p+=pieceOrigin[i];
  }
  p.xy=mat2(patternParams.x,patternParams.y,-patternParams.y,patternParams.x)*p.xy;
  return p*patternParams.z+fract(tone.z*vec3(.173,.319,.457));
}

// Split an oblique lattice into triangular facets. Two reflected bands and
// a sharper internal highlight approximate the light returning from a cut gem.
vec3 crystalColor(vec3 base,vec3 norm,vec3 p,float illumination){
  vec2 uv=vec2(p.x+.53*p.z+.42*p.y,p.y-.37*p.z)*3.2;
  vec2 f=fract(uv);
  float side=step(1.,f.x+f.y);
  vec2 tile=floor(uv)+side;
  vec3 h=fract(vec3(tile.xyx)*vec3(.1031,.1030,.0973)+vec3(.23,.71,.41)*side);
  h+=dot(h,h.yzx+33.33);
  vec3 slope=fract((h.xxy+h.yzz)*h.zyx)-.5;
  vec3 facet=normalize(norm+.68*slope);
  vec3 ray=reflect(vec3(0.,0.,-1.),facet);
  float band=dot(ray,normalize(lightDirection+vec3(.35,.14,.72)));
  float bounce=pow(abs(dot(ray,normalize(vec3(-.65,.7,.34)))),6.);
  float flash=smoothstep(.80,.99,band)+.54*smoothstep(.97,1.,1.-abs(band+.24));
  float rim=pow(1.-abs(norm.z),2.);
  vec3 gem=base*(.28+.54*illumination+.48*bounce+.28*slope.z);
  return gem+mix(base,vec3(1.),.74)*(.48*rim+.72*flash+.14*bounce);
}
vec3 hologramColor(vec3 surface,vec3 base,vec3 norm,vec3 p){
  float y=(p.y+.23*p.z)*16.-scanPhase*4.;
  float lines=.5+.5*cos(6.2831853*y);
  lines=mix(lines,.5,smoothstep(.22,.75,fwidth(y)));
  float sweep=pow(.5+.5*cos(6.2831853*(y*.05)),14.);
  float rim=pow(1.-abs(norm.z),1.6);
  return (.42*surface+.58*base)*(.3+.72*lines+.68*rim)+
    mix(base,vec3(1.),.65)*(.35*sweep+.36*rim+.075*lines);
}
`;
