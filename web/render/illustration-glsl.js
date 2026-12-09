export const illustrationGLSL=`
uniform float inkDensity;
uniform vec3 drawingInk,paperColor;
float dotField(vec2 grid,float radius){
  float d=length(fract(grid)-.5);
  float aa=max(.004,.42*max(fwidth(grid.x),fwidth(grid.y)));
  float dotInk=1.-smoothstep(radius-aa,radius+aa,d);
  return mix(dotInk,clamp(3.14159*radius*radius,0.,1.),smoothstep(.27,.59,aa));
}
// Nearest and second-nearest distances give the lead strip at each pane edge.
vec3 stainedGlass(vec2 uv,vec3 pigment){
  vec2 tile=floor(uv),local=fract(uv);
  float first=8.,second=8.,hue=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 offset=vec2(i,j),cell=tile+offset;
    vec2 site=offset+.12+.76*vec2(hash21(cell),hash21(cell+13.2));
    float d=length(site-local);
    if(d<first){second=first;first=d;hue=hash21(cell+92.);}
    else second=min(d,second);
  }
  float lead=smoothstep(.034*inkDensity,.034*inkDensity+.064,second-first);
  vec3 pane=mix(pigment,spectrum(hue),.39)*(.74+.54*hue)+.17*exp(-6.*first);
  return mix(drawingInk,pane,lead);
}
vec3 illustrationColor(vec3 surface,vec3 base,vec3 norm,vec3 p,float lit){
  if(USE_INK_HOLOGRAM)return hologramColor(surface,base,norm,p);
  vec2 uv=oblique(p);
  vec2 paperUV=mat2(.866,.5,-.5,.866)*uv;
  float darkness=clamp((1.-.56*lit-.44*luminance(surface))*inkDensity,.025,.98);
  float rim=1.-clamp(abs(norm.z),0.,1.);
  vec3 paper=mix(paperColor,surface,.28);
  vec3 pigment=mix(surface,base,.34);
  if(USE_INK_HALFTONE){
    float dots=dotField(paperUV*11.,.52*sqrt(darkness));
    return mix(mix(paperColor,pigment,.81),drawingInk,dots);
  }
  if(USE_INK_HATCH){
    vec2 q=paperUV*16.;
    float hatch=stripe(q.y,.16)*smoothstep(.14,.44,darkness);
    hatch=max(hatch,stripe(q.x,.15)*smoothstep(.37,.62,darkness));
    hatch=max(hatch,stripe(.72*(q.x+q.y),.12)*smoothstep(.58,.82,darkness));
    return mix(paper,drawingInk,hatch);
  }
  if(USE_INK_STIPPLE){
    vec2 grid=uv*20.,i=floor(grid);
    vec2 jitter=.46*(vec2(hash21(i),hash21(i+61.))-.5);
    float r=.16+.29*darkness;
    float d=length(fract(grid)-.5+jitter);
    float speck=(1.-smoothstep(r-.1,r+.1,d))*step(hash21(i+2.8),darkness*1.47);
    return mix(paper,drawingInk,speck);
  }
  if(USE_INK_WOODCUT){
    float gouge=uv.y*11.+1.3*sin(uv.x*4.+p.z)+.55*softNoise(uv*5.);
    float cuts=stripe(gouge,.46*darkness+.035);
    return mix(paperColor,drawingInk,max(cuts,smoothstep(.77,.95,darkness)));
  }
  if(USE_INK_PENCIL){
    vec2 q=paperUV*26.;
    float grain=hash21(floor(uv*145.));
    float stray=softNoise(q*vec2(.27,1.7));
    float stroke=stripe(q.y+.49*stray,.19)+.4*stripe(q.x+.3*stray,.12);
    float pencil=clamp(darkness*(.2+stroke+.45*grain)+rim*rim*.54,0.,1.);
    return mix(paperColor*(.93+.07*grain),drawingInk,pencil);
  }
  if(USE_INK_CONTOUR){
    float altitude=length(p+vec3(.19,-.31,.08))*8.;
    float major=stripe(altitude*.2,.027*inkDensity);
    float minor=stripe(altitude,.068*inkDensity);
    vec3 bands=pigment*(.72+.085*mod(floor(altitude),5.));
    return mix(bands,mix(paperColor,drawingInk,major),max(major,.84*minor));
  }
  if(USE_INK_BLUEPRINT){
    vec2 grid=uv*10.;
    float fine=max(stripe(grid.x,.033),stripe(grid.y,.033));
    float bold=max(stripe(grid.x*.2,.015),stripe(grid.y*.2,.015));
    float lines=clamp(.24*fine+.39*bold+.88*pow(rim,2.2),0.,1.);
    return mix(vec3(.026,.15,.38)+.23*surface,paperColor,lines*min(1.,inkDensity));
  }
  if(USE_INK_CHECKER){
    vec3 q=p*4.+.015;
    float odd=mod(dot(floor(q),vec3(1.)),2.);
    float aa=smoothstep(.4,1.,length(fwidth(q)));
    return mix(pigment*.54,mix(pigment,paperColor,.41),mix(odd,.5,aa));
  }
  if(USE_INK_RISO){
    vec2 q=uv*13.;
    float a=dotField(paperUV*13.+.18,.51*sqrt(darkness));
    float b=dotField(mat2(.94,-.342,.342,.94)*q-.13,.44*sqrt(1.-.68*darkness));
    vec3 printColor=paperColor*mix(vec3(1.),vec3(.08,.39,.81),a)*mix(vec3(1.),vec3(1.,.25,.36),b);
    return printColor*(.89+.15*hash21(floor(uv*99.)));
  }
  if(USE_INK_GLASS)return stainedGlass(uv*4.4,pigment);
  if(USE_INK_STRIPES){
    float axis=dot(p,vec3(.866,.5,-.866))*9.;
    return mix(pigment,mix(paperColor,base,.24),stripe(axis,.19*inkDensity));
  }
  if(USE_INK_CIRCUIT){
    vec2 q=uv*6.,cell=floor(q),d=fract(q)-.5;
    if(hash21(cell)>.5)d.x=-d.x;
    float bend=length(d-sign(d.x+d.y)*.5);
    float trace=1.-smoothstep(.035*inkDensity,.095*inkDensity,abs(bend-.5));
    float pad=(1.-smoothstep(.08,.16,length(d)))*step(.6,hash21(cell+4.));
    return pigment*.21+mix(base,vec3(.4,1.,.77),.65)*(trace+pad)*1.23;
  }
  if(USE_INK_WATERCOLOR){
    float pooled=turbulence(uv*5.8);
    float edge=1.-smoothstep(.0,.12,abs(pooled-.53));
    float tooth=hash21(floor(uv*148.));
    vec3 wash=mix(paperColor,pigment,clamp(.38+.63*pooled+.12*tooth,0.,1.));
    return mix(wash,drawingInk,clamp((.18*edge+.31*rim*rim)*inkDensity,0.,1.));
  }
  if(USE_INK_STITCH){
    vec2 q=uv*9.,f=fract(q)-.5;
    vec2 crossbar=abs(vec2(f.x-f.y,f.x+f.y));
    float thread=1.-smoothstep(.09,.22,min(crossbar.x,crossbar.y)/inkDensity);
    float yarn=.65+.35*cos(min(crossbar.x,crossbar.y)*12.);
    float fabric=.72+.16*stripe(q.x*3.,.21)+.12*stripe(q.y*3.,.21);
    return mix(paperColor*fabric,(.19+pigment)*yarn,thread);
  }
  if(USE_INK_WASH){
    float bleed=turbulence(uv*3.5);
    float grain=hash21(floor(uv*112.));
    float stroke=clamp(darkness+.46*(bleed-.5)+.52*rim*rim,0.,1.);
    float density=.66*stroke+.28*smoothstep(.53,.6,stroke)+.06*grain;
    return mix(paperColor,mix(drawingInk,surface,.08),density);
  }
  if(USE_INK_WAVES){
    // Overlapping rows of concentric arcs, staggered by half a repeat.
    vec2 q=uv*vec2(3.5,7.);
    float row=floor(q.y),wave=0.;
    for(int j=0;j<3;j++){
      float y=row+float(j);
      vec2 d=vec2(fract(q.x+.5*y)-.5,(q.y-y)*.5);
      float r=length(d);
      if(r<.64)wave=1.-smoothstep(.10,.24,abs(fract(r*6.4)-.5)/inkDensity);
    }
    return mix(mix(vec3(.025,.11,.28),pigment,.48),paperColor,wave);
  }
  if(USE_INK_DECO){
    vec2 q=uv*3.8;
    float x=abs(fract(q.x)-.5);
    float fan=fract(q.y-1.23*x);
    float rays=stripe(x*5.-.6*fan,.075*inkDensity);
    float border=stripe(q.y-1.23*x,.046*inkDensity);
    float foil=max(border,rays*smoothstep(.16,.8,fan));
    return mix(.18*surface+drawingInk*.46,vec3(1.,.71,.29)*(.67+.39*lit),foil);
  }
  if(USE_INK_CMYK){
    vec3 subtractive=1.-clamp(surface,0.,1.);
    float k=min(subtractive.r,min(subtractive.g,subtractive.b));
    vec3 radius=.58*sqrt(clamp((subtractive-k)*inkDensity,0.,1.));
    vec2 q=uv*11.;
    float c=dotField(mat2(.966,.259,-.259,.966)*q,radius.r);
    float m=dotField(mat2(.259,.966,-.966,.259)*q+.12,radius.g);
    float y=dotField(q-.09,radius.b);
    float black=dotField(mat2(.707,.707,-.707,.707)*q,.59*sqrt(k*inkDensity));
    return mix(paperColor*(1.-.94*vec3(c,m,y)),drawingInk,black);
  }
  if(USE_INK_TARTAN){
    vec2 q=uv*2.4;
    float warp=stripe(q.x,.18*inkDensity),weft=stripe(q.y,.18*inkDensity);
    float thread=max(stripe(q.x+.32,.023),stripe(q.y+.32,.023));
    vec3 cloth=mix(pigment,drawingInk,.46*(warp+weft));
    return mix(cloth,paperColor,thread*.78)*(.88+.12*stripe((q.x+q.y)*8.,.29));
  }
  if(USE_INK_TRON){
    float grid=max(stripe(uv.x*3.,.019),stripe(uv.y*3.,.019));
    return pigment*.1+mix(base,paperColor,.22)*(.75*grid+1.9*pow(rim,2.))*inkDensity;
  }
  return surface;
}
`;
