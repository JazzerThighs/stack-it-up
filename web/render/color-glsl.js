export const colorGLSL=`
uniform float colorStrength,hueAngle;
uniform vec3 accentColor;
vec3 processColor(vec3 c){
  c=clamp(c,0.,1.);
  float l=luminance(c);
  if(USE_COLOR_DUOTONE)return mix(drawingInk,paperColor,smoothstep(.04,.94,l));
  if(USE_COLOR_HUE){
    // Rotate about the gray axis, then restore perceived lightness.
    vec3 axis=vec3(.57735027);
    vec3 shifted=c*cos(hueAngle)+cross(axis,c)*sin(hueAngle)+axis*dot(axis,c)*(1.-cos(hueAngle));
    return clamp(shifted+l-luminance(shifted),0.,1.);
  }
  if(USE_COLOR_SPLASH){
    vec3 target=accentColor-dot(accentColor,vec3(1./3.));
    vec3 chroma=c-dot(c,vec3(1./3.));
    float match=dot(chroma,target)/max(.0001,length(chroma)*length(target));
    return mix(vec3(l),c,smoothstep(.65,.95,match));
  }
  if(USE_COLOR_MONO)return vec3(l);
  if(USE_COLOR_NEGATIVE)return 1.-c;
  if(USE_COLOR_SOLAR)return 1.-abs(2.*c-1.);
  if(USE_COLOR_DEPTH){
    float depth=clamp(.5+.26*viewPosition.z,0.,1.);
    vec3 farColor=vec3(.09,.04,.33);
    vec3 nearColor=vec3(1.,.72,.28);
    vec3 ocean=mix(farColor,vec3(.025,.68,.79),smoothstep(.02,.56,depth));
    return mix(ocean,nearColor,smoothstep(.5,.96,depth))*(.7+.45*l);
  }
  if(USE_COLOR_SEPIA)return vec3(1.21,1.01,.73)*l+vec3(.06,.021,.012);
  if(USE_COLOR_HANDHELD){
    if(l<.23)return vec3(.058,.22,.058);
    if(l<.46)return vec3(.19,.38,.19);
    if(l<.7)return vec3(.55,.67,.058);
    return vec3(.61,.74,.058);
  }
  if(USE_COLOR_VIRTUAL)return vec3(floor(l*3.+.5)/3.,0.,0.);
  if(USE_COLOR_CGA || USE_COLOR_EGA){
    // Nearest RGBI swatch, including the low-intensity brown exception.
    vec3 best=vec3(0.);
    float error=dot(c,c);
    for(int i=1;i<16;i++){
      if(USE_COLOR_CGA && i!=11 && i!=13 && i!=15)continue;
      vec3 swatch=vec3(float((i>>2)&1),float((i>>1)&1),float(i&1))*(2./3.)+float(i>>3)/3.;
      if(i==6)swatch.g=1./3.;
      float e=dot(c-swatch,c-swatch);
      if(e<error){error=e;best=swatch;}
    }
    return best;
  }
  if(USE_COLOR_THERMAL){
    vec3 t=mix(vec3(.01,.01,.13),vec3(.46,.02,.77),smoothstep(0.,.32,l));
    t=mix(t,vec3(1.,.08,.04),smoothstep(.28,.58,l));
    t=mix(t,vec3(1.,.85,.09),smoothstep(.55,.81,l));
    return mix(t,vec3(1.),smoothstep(.79,1.,l));
  }
  if(USE_COLOR_SYNTH){
    vec3 sunset=mix(vec3(.09,.026,.32),vec3(.99,.045,.54),smoothstep(.08,.58,l));
    return mix(sunset,vec3(.12,.97,1.),smoothstep(.53,.91,l+.16*(c.b-c.r)));
  }
  if(USE_COLOR_BLACKLIGHT){
    vec3 excited=pow(c,vec3(1.9));
    return vec3(.065,.008,.17)+excited*vec3(1.43,1.28,1.56)+vec3(.29,.0,.36)*l;
  }
  if(USE_COLOR_POSTER)return floor(c*4.+.5)*.25;
  if(USE_COLOR_CYANOTYPE)return mix(vec3(.018,.06,.21),vec3(.91,1.,.95),vec3(l*l,l,l*.84));
  if(USE_COLOR_AMBER)return vec3(1.,.57,.12)*sqrt(l)*1.12;
  if(USE_COLOR_ICE)return mix(vec3(.01,.14,.33),vec3(.94,1.,1.),vec3(l*l,sqrt(l),sqrt(l)));
  if(USE_COLOR_NOIR)return vec3(smoothstep(.23,.72,l));
  return c;
}
`;
