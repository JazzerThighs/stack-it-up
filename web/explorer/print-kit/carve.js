// All coordinates are millimetres in the assembled mechanism frame. Only
// the hidden interface is cut. Never sample a depth image of the outer faces.
const tau=2*Math.PI,EPS=1e-5;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const unit=a=>{const length=Math.hypot(...a);return a.map(x=>x/length);};
const lerp=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x));

// Split planar faces without changing either side of their intersection.
function split(poly,distance){
  const positive=[],negative=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const da=distance(a),db=distance(b);
    if(da>=-EPS)positive.push(a);
    if(da<=EPS)negative.push(a);
    if(da>EPS && db< -EPS || da< -EPS && db>EPS){
      const p=lerp(a,b,da/(da-db));
      positive.push(p);negative.push(p);
    }
  }
  return [positive,negative];
}

// Renderer cuts and planar CSG can leave a long edge opposite two short
// edges. Weld endpoints and split just those T junctions before stitching.
function shellBuilder(){
  const vertices=[],triangles=[],ids=new Map();
  function vertex(p){
    const key=p.map(x=>Math.round(x/EPS)).join(',');
    // Bed placement mutates output positions. Keep assembled stock reusable.
    if(!ids.has(key)){ids.set(key,vertices.length);vertices.push(p.slice());}
    return ids.get(key);
  }
  function face(a,b,c){
    if(a===b||b===c||a===c)return;
    const normal=cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[a]));
    if(Math.hypot(...normal)>1e-9)triangles.push([a,b,c]);
  }
  function polygon(poly){
    if(poly.length<3)return;
    const ids=poly.map(vertex);
    for(let i=2;i<ids.length;i++)face(ids[0],ids[i-1],ids[i]);
  }
  function boundary(){
    const open=new Map();
    for(const t of triangles)for(let j=0;j<3;j++){
      const a=t[j],b=t[(j+1)%3],key=b*vertices.length+a;
      if(!open.delete(key))open.set(a*vertices.length+b,[a,b]);
    }
    return [...open.values()];
  }
  function stitch(){
    const open=boundary(),ends=[...new Set(open.flat())];
    const cuts=new Map();
    for(const [a,b] of open){
      const p=vertices[a],v=sub(vertices[b],p),length=dot(v,v);
      const along=[];
      for(const i of ends){
        if(i===a||i===b)continue;
        const d=sub(vertices[i],p),t=dot(v,d)/length;
        if(t>1e-6 && t<1-1e-6 && Math.hypot(...cross(v,d))<EPS*Math.sqrt(length))along.push([t,i]);
      }
      if(along.length)cuts.set(a*vertices.length+b,along.sort((a,b)=>a[0]-b[0]).map(pair=>pair[1]));
    }
    if(!cuts.size)return open;
    const count=vertices.length;
    for(const tri of triangles.splice(0)){
      const rim=[];
      for(let k=0;k<3;k++)rim.push(tri[k],...(cuts.get(tri[k]*count+tri[(k+1)%3])||[]));
      if(rim.length===3){triangles.push(tri);continue;}
      const center=vertex([0,1,2].map(k=>tri.reduce((s,id)=>s+vertices[id][k],0)/3));
      rim.forEach((v,j)=>face(center,v,rim[(j+1)%rim.length]));
    }
    return boundary();
  }
  return {vertices,triangles,vertex,face,polygon,stitch,boundary};
}

export class MountError extends Error {}

export function carvePart(design,kind,stock,depth=1.29){
  const {pitch,end,track,innerRadius,seat,postEnd,postRadius,clearance}=design;
  const center=kind==='center',corner=kind==='corner';
  const n=unit([center?0:1,corner?1:0,1]);
  const u=unit(cross([0,1,0],n)),v=cross(n,u);
  const height=p=>dot(p,n);
  const azimuth=p=>(Math.atan2(dot(p,v),dot(p,u))+tau+1e-8)%tau;
  const segments=center?96:144;
  const rays=Array.from({length:segments},(_,j)=>u.map((x,k)=>
    x*Math.cos(j*tau/segments)+v[k]*Math.sin(j*tau/segments)));
  const shell=shellBuilder(),{vertex,face,vertices}=shell;
  const join=pitch*depth;
  const head=3.1;
  // Open a polygonal access bore in the original upper surface, leaving
  // the outside triangles intact wherever the cutter does not touch them.
  const apothem=head*Math.cos(Math.PI/segments);
  const planes=rays.map((r,j)=>unit(lerp(r,rays[(j+1)%segments],.5)));
  for(let i=0;i<stock.length;i+=3){
    let [poly]=split(stock.slice(i,i+3),p=>height(p)-join);
    if(poly.length<3)continue;
    if(center && !planes.some(axis=>poly.every(p=>dot(p,axis)>=apothem-EPS))){
      for(const axis of planes){
        const [outside,inside]=split(poly,p=>dot(p,axis)-apothem);
        shell.polygon(outside);
        poly=inside;
        if(poly.length<3)break;
      }
    }else shell.polygon(poly);
  }
  const bottom=new Set(),bore=new Set();
  for(const [a,b] of shell.stitch()){
    const atBase=i=>Math.abs(height(vertices[i])-join)<EPS;
    if(atBase(a)&&atBase(b)){bottom.add(a);bottom.add(b);}
    else if(center && [a,b].every(i=>Math.abs(Math.hypot(vertices[i][0],vertices[i][1])-head)<.01)){
      bore.add(a);bore.add(b);
    }else throw new MountError('Open seam in the captured '+kind+' surface.');
  }
  if(bottom.size<3 || center && bore.size<3)throw new MountError('The '+kind+' does not cover its mounting face.');
  const sorted=set=>[...set].sort((a,b)=>azimuth(vertices[a])-azimuth(vertices[b]));
  // Advance whichever edge has the earlier angular midpoint. Matching
  // endpoints instead can fold the annulus across a long bevel edge.
  function band(low,high){
    function sweep(loop){
      const events=loop.map((id,i)=>{
        const next=loop[(i+1)%loop.length];
        const mid=(azimuth(vertices[id])+azimuth(vertices[next])+(i+1===loop.length?tau:0))/2;
        return {id,next,mid:mid%tau};
      });
      if(events.at(-1).mid<events[0].mid)events.unshift(events.pop());
      return events;
    }
    const a=sweep(low),b=sweep(high);
    let i=0,j=0;
    while(i<a.length||j<b.length){
      if(j===b.length || i<a.length && a[i].mid<=b[j].mid){
        face(a[i].id,a[i].next,b[j%b.length].id);i++;
      }else{
        face(a[i%a.length].id,b[j].next,b[j].id);j++;
      }
    }
  }
  const circle=(z,r)=>sorted(rays.map(ray=>vertex(n.map((x,k)=>z*x+r*ray[k]))));
  const neck=pitch*(corner ? .21 : center ? .23 : .26);
  // Spherical sections of the captured foot. At each radius intersect
  // directions with all three moving layer boundaries. The same profile
  // defines the clearance test in the mechanism module.
  const inner=Math.max(innerRadius,pitch*(corner ? .72 : center ? 0 : .60));
  function section(r){
    const {limit,margin}=track(r);
    return sorted(rays.map(ray=>{
      let theta=Math.PI/2;
      // Blend adjacent track constraints inward. This keeps the capture
      // surfaces inside their clearance envelope as the limiting axis changes.
      const fillet=.055*pitch/r;
      function constrain(angle){
        const t=Math.max(0,fillet-Math.abs(theta-angle));
        theta=Math.min(theta,angle)-t*t/(4*fillet);
      }
      for(let k=0;k<3;k++){
        const a=n[k],b=ray[k];
        if(a){
          const angle=Math.atan2(b,a)+Math.acos(Math.min(1,(limit+margin)/(r*Math.hypot(a,b))));
          constrain(angle);
        }else if(b)constrain(Math.asin(Math.min(1,(limit-margin)/(r*Math.abs(b)))));
      }
      // The center turns about its own axis. A circular post fits the
      // square envelope at every angle and avoids four fragile points.
      const radius=center ? limit-margin :
        Math.min(r*Math.sin(theta),corner ? neck+Math.max(0,end-r)*1.7 : pitch*.535);
      const z=Math.sqrt(r*r-radius*radius);
      return vertex(n.map((x,k)=>x*z+ray[k]*radius));
    }));
  }
  let previous=section(inner);
  if(center){
    const socket=postRadius+clearance;
    const rings=[sorted(bore),circle(seat,head),circle(seat,1.7),circle(postEnd+clearance,1.7),
      circle(postEnd+clearance,socket),circle(Math.sqrt(inner*inner-socket*socket),socket)];
    const rim=rings.at(-1);
    for(let j=1;j<8;j++)rings.push(previous.map((id,i)=>
      vertex(unit(lerp(vertices[rim[i]],vertices[id],j/8)).map(x=>x*inner))));
    rings.push(previous);
    for(let i=1;i<rings.length;i++)band(rings[i-1],rings[i]);
  }else{
    const pole=vertex(n.map(x=>x*inner));
    let cap=null;
    for(let j=1;j<=10;j++){
      const ring=j===10?previous:previous.map(id=>{
        const p=unit(lerp(n,unit(vertices[id]),j/10));
        return vertex(p.map(x=>x*inner));
      });
      if(cap)band(cap,ring);
      else ring.forEach((a,i)=>face(pole,ring[(i+1)%ring.length],a));
      cap=ring;
    }
  }
  for(let j=1;j<=72;j++){
    const ring=section(inner+(end-inner)*j/72);
    band(previous,ring);previous=ring;
  }
  const flange=circle(join,neck);
  band(previous,flange);
  const baseStart=shell.triangles.length;
  band(flange,sorted(bottom));
  for(let i=baseStart;i<shell.triangles.length;i++){
    const [a,b,c]=shell.triangles[i].map(id=>vertices[id]);
    if(height(cross(sub(b,a),sub(c,a)))>=0)throw new MountError('Folded mounting face.');
  }
  if(shell.boundary().length || vertices.length-shell.triangles.length/2!==(center?0:2)){
    throw new MountError('Could not close the '+kind+' mounting seam.');
  }
  return {vertices,triangles:shell.triangles};
}
