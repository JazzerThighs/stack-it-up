import {shaderConstants} from './shader-settings.js';

// Effects operate on premultiplied samples attributable to just one view.
// Native outlines and other views keep their own coverage in the final pass.
export const screenGLSL=`
${shaderConstants('screenShader','SCREEN')}
uniform float detail[3],strength[3],phase[3];
vec3 channel(int id){return vec3(id==0,id==1,id==2);}
vec4 layerAt(int id,vec2 pixel){
  ivec2 q=ivec2(clamp(pixel,vec2(0.),resolution-1.));
  vec4 color=texelFetch(scene,q,0);
  float alpha=dot(texelFetch(owners,q,0).rgb,channel(id));
  return vec4(color.rgb*(alpha/max(color.a,.0001)),alpha);
}
vec4 displayEffect(int id){
  int style=effects[id];
  vec2 pos=gl_FragCoord.xy;
  float unit=max(2.,round(detail[id]*pixelRatio));
  vec4 nativeColor=layerAt(id,pos);
  if(strength[id]<=0.)return nativeColor;
  vec4 result=nativeColor;
  if(style==SCREEN_EMBOSS){
    vec2 offset=vec2(.36,.62)*unit;
    vec4 a=layerAt(id,pos-offset),b=layerAt(id,pos+offset);
    float relief=dot(b-a,vec4(.28,.57,.15,.38));
    result.rgb=nativeColor.a*clamp(.52+relief,0.,1.)*vec3(1.,.96,.87)+.13*nativeColor.rgb;
  }else if(style==SCREEN_RIPPLE){
    float t=phase[id]*6.2831853/20.;
    vec2 p=(pos-resolution*.5)/unit;
    float r=length(p);
    vec2 offset=p/max(.01,r)*sin(.91*r-5.*t)*unit*.78;
    result=layerAt(id,pos+offset);
    result.rgb*=.92+.16*cos(.91*r-5.*t);
  }else if(style==SCREEN_HEX){
    // The closer center of two staggered rectangular lattices owns the pixel.
    vec2 grid=vec2(1.,1.73205)*unit*1.8;
    vec2 a=mod(pos,grid)-grid*.5,b=mod(pos+grid*.5,grid)-grid*.5;
    vec2 d=dot(a,a)<dot(b,b)?a:b;
    float radius=max(abs(d.x),dot(abs(d),vec2(.5,.866025)));
    float fill=1.-smoothstep(.76*unit,.91*unit,radius);
    result=layerAt(id,pos-d);
    result.rgb*=.16+.84*fill;
  }else if(style==SCREEN_OIL){
    // Kuwahara filtering selects the quadrant with the smallest luminance
    // variance, preserving edges between adjacent pieces and masked views.
    if(nativeColor.a<=.001)return nativeColor;
    float best=2.;
    for(int quadrant=0;quadrant<4;quadrant++){
      vec2 dir=2.*vec2(quadrant&1,quadrant>>1)-1.;
      vec4 sum=vec4(0.);
      float square=0.;
      for(int y=0;y<3;y++)for(int x=0;x<3;x++){
        vec4 c=layerAt(id,pos+vec2(x,y)*dir*unit*.52);
        float l=dot(c.rgb,vec3(.2126,.7152,.0722));
        sum+=c;square+=l*l/max(.001,c.a);
      }
      float mean=dot(sum.rgb,vec3(.2126,.7152,.0722))/sum.a;
      float variance=square/sum.a-mean*mean+.0004*(9.-sum.a);
      if(variance<best){
        best=variance;
        result.rgb=nativeColor.a*floor(14.*sum.rgb/sum.a+.5)/14.;
      }
    }
  }else if(style==SCREEN_VECTOR){
    vec2 dx=vec2(max(1.,unit*.31),0.),dy=dx.yx;
    vec4 a=layerAt(id,pos+dx),b=layerAt(id,pos-dx);
    vec4 c=layerAt(id,pos+dy),d=layerAt(id,pos-dy);
    float edge=clamp(1.62*(length(a-b)+length(c-d)),0.,1.);
    vec4 bright=max(max(a,b),max(c,d));
    result=vec4((bright.rgb*1.32+.13*bright.a)*edge+nativeColor.rgb*.055,max(nativeColor.a,edge*bright.a));
  }else if(style==SCREEN_PRINTER){
    vec2 cell=floor(pos/max(1.,round(unit*.42)));
    float rand=fract(sin(dot(cell,vec2(17.13,43.536)))*43152.7);
    float feed=.95+.05*cos(pos.y*3.14159/max(1.,pixelRatio));
    float l=dot(nativeColor.rgb,vec3(.2126,.7152,.0722));
    vec3 printRGB=mix(vec3(.092,.075,.12),vec3(.98,.93,.85),step(rand*nativeColor.a,l));
    result=vec4(printRGB*nativeColor.a*feed,nativeColor.a);
  }else if(style==SCREEN_CRT){
    vec2 uv=pos/resolution*2.-1.;
    vec2 q=pos+uv*dot(uv,uv)*.007*resolution;
    float pitch=max(2.,round(unit*.6));
    float beam=.78-.22*cos(6.2831853*pos.y/pitch);
    vec3 phosphor=.89+.16*cos(6.2831853*(pos.x/pitch+vec3(0.,.333,.667)));
    vec4 soft=.64*layerAt(id,q)+.18*(layerAt(id,q+vec2(1,0))+layerAt(id,q-vec2(1,0)));
    result=vec4(soft.rgb*phosphor*beam*1.29*(1.-.21*dot(uv,uv)),soft.a);
  }else if(style==SCREEN_SPLIT || style==SCREEN_VHS){
    vec2 shift=(pos/resolution-.5)*unit*1.4;
    vec2 q=pos;
    float noise=0.;
    if(style==SCREEN_VHS){
      float line=floor(pos.y/max(1.,pixelRatio));
      float t=phase[id]*6.2831853/20.;
      float wobble=sin(.12*line+3.*t)+.52*sin(.037*line-9.*t);
      float tear=pow(max(0.,cos(6.2831853*pos.y/resolution.y+t)),62.);
      noise=fract(sin(dot(floor(pos/pixelRatio),vec2(12.9898,78.233))+floor(phase[id]*12.))*43758.5453)-.5;
      q.x+=(wobble*.18+tear*(1.5+noise))*unit;
      shift=vec2(.55*unit,0.);
    }
    vec4 r=layerAt(id,q+shift),g=layerAt(id,q),b=layerAt(id,q-shift);
    float a=max(r.a,max(g.a,b.a));
    result=vec4(max(vec3(0.),vec3(r.r,g.g,b.b)+.17*a*noise),a);
  }else if(style==SCREEN_BLOOM){
    vec4 glow=vec4(0.);
    for(int k=0;k<8;k++){
      float angle=float(k)*.78539816;
      vec2 delta=vec2(cos(angle),sin(angle))*unit;
      glow+=.075*layerAt(id,pos+delta*.65)+.05*layerAt(id,pos+delta*1.68);
    }
    float energy=max(glow.r,max(glow.g,glow.b));
    result=vec4(nativeColor.rgb+glow.rgb*(.45+.58*energy),max(nativeColor.a,glow.a*.77));
  }else{
    vec2 size=vec2(unit);
    if(style==SCREEN_MOSAIC)size*=1.6;
    vec2 tile=floor(pos/size),f=fract(pos/size)-.5;
    vec2 center=(tile+.5)*size;
    vec4 c=layerAt(id,center);
    float aa=.55/unit;
    if(style==SCREEN_PIXEL){
      result=vec4(floor(c.rgb*7.+.5)/7.,c.a);
    }else if(style==SCREEN_DOTS){
      float d=length(f);
      float light=1.-smoothstep(.36-aa,.36+aa,d);
      result=vec4(c.rgb*(.07+light*1.18+.25*exp(-22.*d*d)),c.a);
    }else if(style==SCREEN_LCD){
      float grid=1.-smoothstep(.415-aa,.415+aa,max(abs(f.x),abs(f.y)));
      vec3 triad=.88+.2*cos(6.2831853*(f.x+vec3(.33,.0,.67)));
      result=vec4((.06*c.a+.94*c.rgb)*triad*(.45+.62*grid),c.a);
    }else if(style==SCREEN_BRAILLE){
      // Sample the eight positions of each 2 by 4 character independently.
      vec2 dotIndex=mod(tile,vec2(2.,4.));
      vec2 at=f+vec2((dotIndex.x-.5)*.21,(dotIndex.y-1.5)*.092);
      float l=dot(c.rgb,vec3(.2126,.7152,.0722))/max(.0001,c.a);
      float rank=mod(dot(dotIndex,vec2(4.,3.)),8.);
      float on=step(rank+.5,l*9.);
      float ink=1.-smoothstep(.31-aa,.31+aa,length(at));
      result=vec4(mix(c.rgb,vec3(c.a),.38)*ink*on,c.a);
    }else if(style==SCREEN_MOSAIC){
      float bevel=1.-smoothstep(.33,.48,max(abs(f.x),abs(f.y)));
      float shine=max(0.,f.y-f.x)*.47;
      result=vec4(mix(vec3(.07*c.a),c.rgb+shine*c.a,bevel),c.a);
    }
  }
  return mix(nativeColor,result,strength[id]);
}
`;
