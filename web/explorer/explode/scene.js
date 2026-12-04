// Positions use the Explorer frame, with F toward +Z and U toward +Y.
export const normals=[[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
export const sceneScale=.32;
// Equal projected lengths for the three axes keep all six satellites visible.
const diagonal=1/Math.sqrt(2),slope=1/Math.sqrt(6),depth=1/Math.sqrt(3);
export const sceneOrientation=[diagonal,-slope,depth, 0,2*slope,depth, -diagonal,-slope,depth];
export const sceneCenters=spacing=>[[0,0,0],...normals.map(n=>n.map(v=>v*spacing))];
export const centers=sceneCenters(4);
export const atCube=(center,local,scale=1)=>center.map((v,i)=>(v+local[i]*scale)*sceneScale);

export function menuAnchor(i,folded,layout=centers,scale=1){
  const n=normals[i];
  return atCube(layout[i+1],n.map((v,a)=>folded?(v?1.52*v:(a===1?1:-1)):v*3.85),scale);
}
export function pickScene(ray,layout=centers,outerScale=1){
  let nearest=Infinity,hit=null;
  for(const center of layout){
    const scale=center===layout[0]?1:outerScale;
    const origin=ray.origin.map((v,i)=>v/sceneScale-center[i]);
    for(let axis=0;axis<3;axis++)for(const side of [-1.5,1.5]){
      if(Math.abs(ray.dir[axis])<1e-8)continue;
      const t=(side*scale-origin[axis])/ray.dir[axis];
      if(t<0||t>=nearest)continue;
      const p=origin.map((v,i)=>(v+t*ray.dir[i])/scale);
      if(p.every(v=>Math.abs(v)<=1.50001)){nearest=t;hit={p,axis,center,scale};}
    }
  }
  return hit;
}
