import {mergeFragments} from '../../render/cell-fragments.js';
import {CubeStack} from '../../engine/coordinates.js';

// Slice in the settled cube frame, before rotating parts onto the bed. Active
// geometry takes precedence at overlaps, just like the material assignment.
export function printFragments(geometry){
  if(!geometry)return [];
  const stack=mergeFragments(geometry.stack);
  if(!geometry.activeMask)return stack;
  const active=mergeFragments(geometry.active);
  return stack.map((mesh,i)=>geometry.activeMask&(1<<i)?active[i]:mesh);
}

// Signed one-based world axes of the mechanical part's local X,Y,Z. Its
// exterior normals are +Z (center), +X,+Z (edge), +X,+Y,+Z (corner).
export function partAxes(index){
  const p=CubeStack.xyz(index).map(v=>v-1);
  const outer=[0,1,2].filter(a=>p[a]);
  const z=outer.pop(),x=outer.shift()??(z+1)%3,y=3-x-z;
  const axes=[x,y,z],signs=axes.map(a=>p[a]||1);
  if(signs[0]*signs[1]*signs[2]!==((x+1)%3===y?1:-1)){
    if(!p[y])signs[1]*=-1;
    else {axes.reverse();signs.reverse();}
  }
  return axes.map((a,k)=>(a+1)*signs[k]);
}

// Place the retained triangles in the assembled grid before any cuts. Fit
// opposing support planes to a common pitch. Each axis has a single affine
// transform per cubie, so a flat bevel stays flat, even on an asymmetric cut.
export function assembleSurface(design,{mesh,index}){
  const axes=partAxes(index),cell=CubeStack.xyz(index).map(x=>x-1);
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  for(let i=0;i<mesh.length;i+=9)for(let k=0;k<3;k++){
    min[k]=Math.min(min[k],mesh[i+k]);max[k]=Math.max(max[k],mesh[i+k]);
  }
  const width=design.pitch-design.pitchGap;
  const points=[];
  for(let i=0;i<mesh.length;i+=9){
    points.push(axes.map(a=>{
      const k=Math.abs(a)-1;
      if(!(max[k]-min[k]>1e-6))throw Error('Degenerate surface at cell '+index);
      return Math.sign(a)*(cell[k]*design.pitch+width*((mesh[i+k]-min[k])/(max[k]-min[k])-.5));
    }));
  }
  // Some display primitives (notably spheres) are wound inward. The
  // mechanical surface must have consistent outward-facing triangles.
  let volume=0;
  for(let i=0;i<points.length;i+=3){
    const [a,b,c]=[points[i],points[i+1],points[i+2]];
    volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
  }
  if(volume<0)points.reverse();
  return points;
}

export function assembleCube(design,geometry){
  return printFragments(geometry).map((mesh,index)=>index!==13 && mesh.length?
    {index,stock:assembleSurface(design,{mesh,index})}:null);
}
