// A display-only mesh can contain disjoint glyphs, deep relief or a hole
// where the mounting ring must sit. For those cases intersect the full
// triangle volume with the mechanism and add a short internal support.
// Each scanline records *every* crossing so recesses survive on both sides.
export function fitVolume(field,design,kind,stock,origin,step,dims){
  const points=stock.map(p=>p.map((x,k)=>(x-origin[k])/step));
  const strides=[1,dims[0],dims[0]*dims[1]];
  const distances=new Float32Array(field.length).fill(Infinity);
  const inside=new Uint8Array(field.length);
  for(let axis=0;axis<3;axis++){
    const u=(axis+1)%3,v=(axis+2)%3,w=dims[u],h=dims[v];
    const lines=Array.from({length:w*h},()=>[]);
    for(let i=0;i<points.length;i+=3){
      const p=points[i],q=points[i+1],s=points[i+2];
      const ax=q[u]-p[u],ay=q[v]-p[v],bx=s[u]-p[u],by=s[v]-p[v];
      const det=ax*by-ay*bx;
      if(Math.abs(det)<1e-9)continue;
      const l=Math.max(0,Math.ceil(Math.min(p[u],q[u],s[u]))),r=Math.min(w-1,Math.floor(Math.max(p[u],q[u],s[u])));
      const b=Math.max(0,Math.ceil(Math.min(p[v],q[v],s[v]))),t=Math.min(h-1,Math.floor(Math.max(p[v],q[v],s[v])));
      for(let y=b;y<=t;y++)for(let x=l;x<=r;x++){
        const du=x-p[u],dv=y-p[v],a=(du*by-dv*bx)/det,c=(dv*ax-du*ay)/det;
        if(a>=-1e-8&&c>=-1e-8&&a+c<=1+1e-8){
          lines[x+y*w].push(p[axis]+a*(q[axis]-p[axis])+c*(s[axis]-p[axis]));
        }
      }
    }
    for(let j=0;j<lines.length;j++){
      const hits=lines[j].sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>1e-5);
      if(!hits.length||hits.length%2)continue;
      let offset=(j%w)*strides[u]+Math.floor(j/w)*strides[v],k=0;
      for(let t=0;t<dims[axis];t++,offset+=strides[axis]){
        while(k<hits.length&&hits[k]<t)k++;
        inside[offset]+=k%2;
        distances[offset]=Math.min(distances[offset],(hits[k]??Infinity)-t,t-(hits[k-1]??-Infinity));
      }
    }
  }
  const {pitch,end}=design,edge=kind==='edge',corner=kind==='corner';
  const norm=Math.sqrt(corner?3:edge?2:1),stop=norm*pitch;
  for(let i=0;i<field.length;i++){
    const x=origin[0]+step*(i%dims[0]),y=origin[1]+step*(Math.floor(i/dims[0])%dims[1]),z=origin[2]+step*Math.floor(i/strides[2]);
    const height=(z+(corner||edge?x:0)+(corner?y:0))/norm;
    const radius=Math.hypot(x,y,z),side=Math.sqrt(Math.max(0,radius*radius-height*height));
    const material=(inside[i]>=2?-1:1)*step*Math.min(2,distances[i]);
    const plate=Math.max(stop,pitch*1.33);
    const support=Math.max(side-pitch*.245,height-plate);
    const bridge=Math.max(side-pitch*.415,Math.abs(height-plate)-pitch*.055);
    const body=Math.max(material,pitch*1.29-height);
    field[i]=Math.max(field[i],Math.min(radius-end,support,bridge,body));
  }
}

// Discard isolated specks from a disconnected display mesh. Keep the solid
// containing the foot, which is always the innermost substantial component.
export function keepAttached(field,dims,origin,step){
  let seed=-1,nearest=Infinity;
  const [nx,ny]=dims,plane=nx*ny;
  for(let i=0;i<field.length;i++)if(field[i]<-step*.5){
    const r=Math.hypot(origin[0]+step*(i%nx),origin[1]+step*(Math.floor(i/nx)%ny),origin[2]+step*Math.floor(i/plane));
    if(r<nearest){seed=i;nearest=r;}
  }
  if(seed<0)throw Error('The captured part has no connected foot.');
  const seen=new Uint8Array(field.length),queue=new Int32Array(field.length);
  const offsets=[1,-1,nx,-nx,plane,-plane];
  let count=1;queue[0]=seed;seen[seed]=1;
  for(let j=0;j<count;j++)for(const delta of offsets){
    const i=queue[j]+delta;
    if(!seen[i]&&field[i]<0){seen[i]=1;queue[count++]=i;}
  }
  for(let i=0;i<field.length;i++)if(!seen[i]&&field[i]<0)field[i]=-field[i];
}
