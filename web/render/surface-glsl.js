// All materials are procedural. Pattern coordinates are in the selected frame,
// while reflection and rim lighting use the camera-space normal.
export const surfaceGLSL=`
const float TAU=6.28318530718;
float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float hash21(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float softNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
             mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
}
float turbulence(vec2 p){
  mat2 turn=mat2(1.64,1.22,-1.22,1.64);
  return .56*softNoise(p)+.28*softNoise(turn*p+4.7)+.16*softNoise(turn*turn*p-7.2);
}
vec3 spectrum(float phase){return .5+.5*cos(TAU*(phase+vec3(.0,.67,.33)));}
vec2 oblique(vec3 p){return vec2(p.x+.51*p.z,p.y-.67*p.z);}
float stripe(float x,float width){
  float aa=max(.001,.55*fwidth(x));
  float band=1.-smoothstep(width-aa,width+aa,abs(fract(x+.5)-.5));
  return mix(band,clamp(width*2.,0.,1.),smoothstep(.3,.7,aa));
}
vec3 studio(vec3 ray){
  float h=ray.y+.1*ray.x;
  vec3 env=mix(vec3(.055,.07,.12),vec3(.75,.86,1.),smoothstep(-.1,.83,h));
  env+=vec3(.85,.72,.55)*smoothstep(.18,.32,-h)*(1.-smoothstep(.32,.95,-h));
  env+=vec3(1.35)*smoothstep(.91,.99,abs(dot(ray,normalize(vec3(-.82,.25,.51)))));
  env+=.85*(1.-smoothstep(.025,.075,abs(h-.23)));
  return env;
}
vec3 surfaceColor(vec3 base,vec3 N,vec3 p,float lit){
  float facing=clamp(abs(N.z),0.,1.);
  float rim=1.-facing;
  vec3 L=lightDirection;
  float nl=dot(N,L);
  float halfLight=clamp(dot(N,normalize(L+vec3(0.,0.,1.001))),0.,1.);
  vec2 uv=oblique(p);
  float phase=scanPhase*TAU/20.;
  if(USE_MAT_CRYSTAL)return crystalColor(base,N,p,lit);
  if(USE_MAT_NORMALS)return .5+.5*N;
  if(USE_MAT_GOOCH){
    vec3 cool=.37*base+vec3(.055,.14,.37);
    vec3 warm=.67*base+vec3(.46,.36,.09);
    return mix(cool,warm,clamp(.5+.5*nl,0.,1.))+.45*pow(halfLight,42.);
  }
  if(USE_MAT_CHROME || USE_MAT_BRUSHED){
    vec3 ray=reflect(normalize(vec3(.21*viewPosition.xy,-1.)),N);
    vec3 metal=studio(ray)*mix(vec3(.72),base,.58)+base*.15;
    if(USE_MAT_BRUSHED){
      float grain=softNoise(uv*vec2(4.,155.))-.5;
      float sheen=pow(max(0.,1.-abs(ray.y-.36)),4.);
      metal=mix(metal,base*(.33+.52*lit)+.55*sheen,.61)+.32*grain;
    }
    return metal+.25*rim*rim;
  }
  if(USE_MAT_PORCELAIN){
    vec3 glaze=mix(base,vec3(1.),.23)*(.25+.75*lit);
    return glaze+.24*pow(halfLight,8.)+.78*pow(halfLight,72.)+.22*rim*rim;
  }
  if(USE_MAT_CLAY){
    float fleck=softNoise(uv*83.)-.5;
    vec3 pigment=mix(base,vec3(.89,.47,.27),.36);
    return pigment*(.34+.63*smoothstep(-.62,1.,nl)+.11*fleck)+.065*pow(halfLight,5.);
  }
  if(USE_MAT_VELVET){
    float pile=.82+.25*hash21(floor(uv*125.));
    return base*(.18+.46*lit)*pile+mix(base,vec3(1.),.46)*pow(rim,1.6)*1.34;
  }
  if(USE_MAT_WAX){
    float scatter=pow(max(0.,-nl),2.)+.72*rim;
    return base*(.4+.6*lit)+mix(base,vec3(1.,.36,.1),.56)*scatter*.66+.27*pow(halfLight,13.);
  }
  if(USE_MAT_PEARL || USE_MAT_IRIDESCENT){
    float bend=1.45*rim+.36*nl+.12*(p.x+p.y)+.16*softNoise(uv*1.8);
    vec3 film=spectrum(bend);
    if(USE_MAT_PEARL)return mix(base,vec3(.92,.92,1.),.34)*(.38+.57*lit)+
      film*(.08+.36*rim)+.39*pow(halfLight,18.);
    return mix(base,film,.64)*(.48+.68*lit)+.26*rim+.34*pow(halfLight,35.);
  }
  if(USE_MAT_FRESNEL)return base*(.075+.17*lit)+mix(base,vec3(1.),.3)*1.55*pow(rim,1.35);
  if(USE_MAT_MARBLE){
    float vein=abs(sin(uv.x*5.+uv.y*2.2+9.*turbulence(uv*1.7)));
    vec3 stone=mix(base*.28,mix(base,vec3(1.),.65),smoothstep(.01,.45,vein));
    return stone*(.39+.61*lit)+.25*pow(halfLight,25.);
  }
  if(USE_MAT_WOOD){
    float knots=turbulence(uv*vec2(1.3,3.8));
    float rings=length(vec2(p.x+.25*p.y,p.z+.19*p.y)+vec2(.34,-.45))*9.+knots*2.;
    float grain=.49+.29*sin(TAU*rings)+.22*softNoise(uv*vec2(86.,4.));
    vec3 wood=mix(vec3(.28,.095,.036),vec3(1.,.7,.35),grain);
    return mix(wood,base*(.31+.9*grain),.43)*(.33+.72*lit);
  }
  if(USE_MAT_GRANITE){
    float chip=softNoise(uv*52.);
    float grit=hash21(floor(uv*107.));
    vec3 rock=mix(base,vec3(.63,.58,.56),.5);
    return (rock*(.44+grit*.88)+.31*step(.72,chip)-.18*step(chip,.25))*(.42+.58*lit);
  }
  if(USE_MAT_CARBON){
    vec2 grid=mat2(.8,.6,-.6,.8)*uv*10.;
    float across=mod(floor(grid.x)+floor(grid.y),2.);
    vec2 thread=mix(grid,grid.yx,across);
    float weave=sin(3.14159*fract(thread.x))*(.7+.3*stripe(thread.y*3.,.2));
    return mix(vec3(.054,.065,.09),base,.26)*(.34+weave*(.5+lit))+.21*weave*across;
  }
  if(USE_MAT_COPPER){
    vec2 q=uv*14.;
    vec2 d=fract(q)-.5;
    float hammer=hash21(floor(q));
    vec3 facet=normalize(N+.56*vec3(d,hammer-.5));
    vec3 ray=reflect(normalize(vec3(.14*viewPosition.xy,-1.)),facet);
    vec3 copper=mix(vec3(.98,.44,.21),base,.26);
    return copper*(.22+studio(ray)*.94+hammer*.14)+.24*rim;
  }
  if(USE_MAT_XRAY){
    float halo=pow(rim,.78);
    float glow=.055+.86*halo+.17*pow(1.-lit,2.);
    return vec3(.42,.87,1.)*glow+base*.09+vec3(.06,.13,.17)*stripe(viewPosition.z*7.,.075);
  }
  if(USE_MAT_KINTSUGI){
    // Warp a fractured glaze and fill narrow cracks with reflective gold.
    vec2 q=uv*2.7+.38*vec2(turbulence(uv*5.),turbulence(uv*5.+17.));
    float a=5.,b=5.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 offset=vec2(i,j),tile=floor(q)+offset;
      float d=length(fract(q)-offset-.15-.7*vec2(hash21(tile),hash21(tile+3.)));
      b=min(b,max(a,d));a=min(a,d);
    }
    float seam=1.-smoothstep(.026,.084,b-a);
    vec3 glaze=base*(.24+.54*lit)+.22*pow(halfLight,14.)+.14*rim;
    vec3 gold=vec3(1.,.68,.19)*(.78+.44*lit)+vec3(.31,.29,.24)*exp(-42.*(b-a));
    return mix(glaze,gold,seam);
  }
  if(USE_MAT_OPAL){
    vec2 q=uv*6.+.45*vec2(N.x,N.y);
    float fire=turbulence(q);
    float fleck=softNoise(q*3.+fire);
    vec3 flash=spectrum(1.65*fire+.52*rim+.24*fleck);
    return (.31*base+.24+flash*(.23+.78*smoothstep(.43,.72,fleck)))*(.54+.52*lit)+.34*rim;
  }
  if(USE_MAT_CAUSTICS){
    vec2 q=uv*6.;
    q+=vec2(sin(q.y+2.*phase),cos(q.x-3.*phase))*.65;
    float net=sin(q.x+sin(q.y+phase))+cos(q.y+sin(q.x-phase))+.56*sin(q.x-q.y+phase);
    float beam=exp(-4.7*abs(net));
    return (.34*base+vec3(.015,.31,.45))*(.54+.67*lit)+vec3(.46,.95,1.)*(.86*beam+.17*rim);
  }
  if(USE_MAT_GALAXY){
    vec2 q=uv*2.4;
    float dust=turbulence(q+.22*vec2(cos(phase),sin(phase)));
    float veil=exp(-5.*abs(dust-.57));
    vec2 cell=floor(uv*14.);
    float seed=hash21(cell);
    vec2 point=fract(uv*14.)-.2-.6*vec2(hash21(cell+8.),hash21(cell-3.));
    float star=step(.76,seed)*exp(-19.*dot(point,point))*(1.+.42*cos(phase*7.+seed*93.));
    vec3 gas=mix(vec3(.17,.09,.72),vec3(.91,.19,.54),smoothstep(.39,.72,dust));
    return vec3(.015,.01,.07)+mix(gas,base,.42)*veil*veil+star+.09*rim;
  }
  if(USE_MAT_PLASMA){
    float wave=sin(uv.x*5.+phase*3.)+cos(uv.y*6.-phase*4.)+sin(5.*length(uv+vec2(cos(phase),sin(phase))));
    return mix(base,spectrum(wave*.185+phase/TAU),.69)*(.65+.43*lit);
  }
  if(USE_MAT_LAVA){
    float field=0.;
    for(int i=0;i<6;i++){
      float k=float(i);
      vec2 center=vec2(sin(3.1*k+phase*(1.+mod(k,3.))),cos(1.7*k+phase*2.));
      vec2 d=uv*.86-center;
      field+=.08/(.035+dot(d,d));
    }
    float edge=smoothstep(.64,.71,field);
    return mix(.14*base+vec3(.04,.012,.08),mix(base,vec3(1.,.34,.03),.63),edge)+
      vec3(1.,.68,.13)*(.55*exp(-18.*abs(field-.71))+.29*smoothstep(.85,1.9,field));
  }
  if(USE_MAT_AURORA){
    float fold=.42*sin(3.*uv.x+2.*phase)+.36*sin(5.*uv.x-3.*phase);
    float ribbon=fract(.75*uv.y+fold+phase/TAU);
    float rays=.5+.65*softNoise(vec2(uv.x*39.,sin(phase)));
    vec3 glow=mix(vec3(.08,1.,.62),vec3(.64,.19,1.),ribbon);
    return base*.17+mix(glow,base,.25)*rays*exp(-3.*ribbon)+.25*rim;
  }
  return base*lit;
}
`;
