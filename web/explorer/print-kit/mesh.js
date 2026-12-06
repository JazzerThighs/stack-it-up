import {assembleSurface} from './surface.js';
import {carvePart,MountError} from './carve.js';
import {fitVolume,keepAttached} from './volume.js';
import {box,xyz} from '../../render/geometry.js';

// Marching tetrahedra with one indexed vertex per crossed lattice edge.
// The six tetrahedra use the same diagonal on both sides of each shared face.
const tetrahedra = [[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];

export function meshPart(design,kind,surface) {
  if(kind==='core')return layFlat(sampleMechanism(design,kind));
  if(!surface){
    const index={center:14,edge:23,corner:26}[kind],mesh=[];
    box(mesh,xyz(index),.5,[1,1,1]);
    surface={index,mesh};
  }
  const stock=surface.stock||assembleSurface(design,surface);
  // Move the hidden cut if a deep bevel intersects the mounting ring.
  for(const depth of kind==='center'?[1.29,1.25]:[1.29,1.40,1.48]){
    try{return layFlat(carvePart(design,kind,stock,depth));}
    catch(error){if(!(error instanceof MountError))throw error;}
  }
  return {...layFlat(sampleMechanism(design,kind,stock)),supported:true};
}

function sampleMechanism(design,kind,stock){
  const step=design.width/(stock?120:100);
  const bounds=design.bounds(kind);
  const origin=bounds.map(([min],k)=>min-(1.37+(stock?k*.093:0))*step);
  const [nx,ny,nz]=bounds.map(([,max],axis)=>Math.ceil((max-origin[axis])/step)+2);
  const count=nx*ny*nz, field=new Float64Array(count);
  const point=i=>[i%nx,Math.floor(i/nx)%ny,Math.floor(i/(nx*ny))].map((n,k)=>origin[k]+n*step);
  for(let i=0;i<count;i++)field[i]=design.field(kind,...point(i));
  if(stock){
    fitVolume(field,design,kind,stock,origin,step,[nx,ny,nz]);
    keepAttached(field,[nx,ny,nz],origin,step);
  }

  const vertices=[],triangles=[],crossings=new Map();
  function crossing(a,b) {
    if(b<a)[a,b]=[b,a];
    const key=a*count+b;
    if(crossings.has(key))return crossings.get(key);
    // A retained bevel can pass through a lattice vertex. Keep intersections
    // distinct even after a slicer rounds the coordinates to float32.
    const t=Math.max(1e-4,Math.min(1-1e-4,field[a]/(field[a]-field[b])));
    const start=point(a),end=point(b);
    const index=vertices.length;
    vertices.push(start.map((v,k)=>v+(end[k]-v)*t));
    crossings.set(key,index);
    return index;
  }
  function face(a,b,c,direction) {
    const p=vertices[a],q=vertices[b],r=vertices[c];
    const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2];
    const vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
    const dot=(uy*vz-uz*vy)*direction[0]+(uz*vx-ux*vz)*direction[1]+(ux*vy-uy*vx)*direction[2];
    triangles.push(dot>0?[a,b,c]:[a,c,b]);
  }
  const offsets=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1];
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const base=x+nx*(y+ny*z),sign=field[base]<0;
    if(offsets.every(offset=>(field[base+offset]<0)===sign))continue;
    for(const tet of tetrahedra){
      const inside=[],outside=[];
      for(const corner of tet){
        const i=base+offsets[corner];
        (field[i]<0?inside:outside).push(i);
      }
      if(!inside.length||!outside.length)continue;
      const p=point(inside[0]),direction=point(outside[0]).map((v,k)=>v-p[k]);
      if(inside.length===2){
        const [a,b]=inside,[c,d]=outside;
        const ac=crossing(a,c),ad=crossing(a,d),bc=crossing(b,c),bd=crossing(b,d);
        face(ac,ad,bd,direction);face(ac,bd,bc,direction);
      }else{
        const [single,three]=inside.length===1?[inside,outside]:[outside,inside];
        const [a,b,c]=three.map(i=>crossing(single[0],i));
        face(a,b,c,direction);
      }
    }
  }
  return {vertices,triangles};
}

function layFlat({vertices,triangles}){
  // Put a broad exterior face on the bed, preserving winding (180 degrees about X).
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const p of vertices){
    p[1]=-p[1];p[2]=-p[2];
    for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  }
  for(const p of vertices)for(let k=0;k<3;k++)p[k]-=min[k];
  return {vertices,triangles,size:max.map((v,k)=>v-min[k])};
}
