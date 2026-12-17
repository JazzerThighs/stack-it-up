import {transmittedModel} from './fixtures/document.mjs';
import assert from 'node:assert/strict';
import {inflateRawSync,crc32} from 'node:zlib';
import {mechanism,kinds} from '../web/vendor/cube-mechanism/design.js';
import {meshPart} from '../web/explorer/print-kit/mesh.js';
import {makeKitParts,printableCube} from '../web/explorer/print-kit/model.js';
import {gamePrintSnapshot,explorerPrintSnapshot,captureExplorerPrint} from '../web/explorer/print-kit/snapshot.js';
import {printFragments,partAxes,assembleCube,assembleSurface} from '../web/explorer/print-kit/surface.js';
import {carvePart} from '../web/explorer/print-kit/carve.js';
import {angularPiece} from '../web/render/angular-mesh.js';
import {xyz} from '../web/render/geometry.js';
import {turn} from '../web/explorer/model.js';
import {S,SNAPSHOT_WORDS} from '../web/engine/snapshot.js';

// A printable part needs one connected, oriented, closed shell, even at each
// end of the supported size range. The center has an actual through-bore.
function checkShell(design,kind,surface){
    const {vertices,triangles,size}=meshPart(design,kind,surface);
    const {width}=design;
    assert(size.every(n=>n>0 && n<width));
    const edges=new Map(),parent=vertices.map((_,i)=>i);
    function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
    let volume=0;
    for(const [a,b,c] of triangles){
      const [p,q,r]=[vertices[a],vertices[b],vertices[c]];
      volume+=p[0]*(q[1]*r[2]-q[2]*r[1])+p[1]*(q[2]*r[0]-q[0]*r[2])+p[2]*(q[0]*r[1]-q[1]*r[0]);
      for(const [i,j] of [[a,b],[b,c],[c,a]]){
        assert.notEqual(i,j);
        const key=Math.min(i,j)*vertices.length+Math.max(i,j);
        const edge=edges.get(key)??[0,0];
        edge[0]++;edge[1]+=i<j?1:-1;edges.set(key,edge);
        parent[root(i)]=root(j);
      }
    }
    assert(volume>0,kind+' outward normals');
    assert([...edges.values()].every(([uses,balance])=>uses===2 && balance===0),kind+' watertight');
    assert.equal(new Set(parent.map((_,i)=>root(i))).size,1,kind+' single shell');
    assert.equal(vertices.length-edges.size+triangles.length,kind==='center'?0:2);
    assert.equal(Math.min(...vertices.map(v=>v[2])),0);
    return volume/6;
}
// Cast a ray through the final triangles, independently of the CAD field.
function contains({vertices,triangles},[x,y,z]){
  let hits=0;
  for(const [i,j,k] of triangles){
    const a=vertices[i],b=vertices[j],c=vertices[k];
    const det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(det)<1e-9)continue;
    const s=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/det;
    const t=((y-a[1])*(b[0]-a[0])-(x-a[0])*(b[1]-a[1]))/det;
    if(s>=0 && t>=0 && s+t<=1 && a[2]+s*(b[2]-a[2])+t*(c[2]-a[2])>z)hits++;
  }
  return hits%2===1;
}
for(const width of [54,60,90]){
  const design=mechanism(width);
  for(const kind of kinds)checkShell(design,kind);
  const p=design.pitch;
  const [center,edge,corner]=[14,23,26].map((index,i)=>
    carvePart(design,kinds[i+1],assembleSurface(design,{mesh:angularPiece(1<<index),index})));
  // A straight pull moves a point inside the neighboring retaining lip.
  const a=.327,h=Math.sqrt(1.085**2-a*a),b=h/Math.SQRT2;
  const e=[a,.001,h].map(x=>x*p),c=[b+.001,a,b-.001].map(x=>x*p);
  assert(contains(edge,e) && !contains(center,e) && contains(center,e.map((x,i)=>i===1?x:x+.1*p)));
  assert(contains(corner,c) && !contains(edge,c) && contains(edge,c.map(x=>x+.1*p)));
  // Every cross-section of the corner neck must accept a 0.4-pitch pin.
  for(const height of [1.19,1.22,1.25,1.28]){
    for(let j=0;j<12;j++){
      const t=(j+.13)*Math.PI/6;
      const point=[0,1,2].map(i=>p*(height/Math.sqrt(3)+.2*Math.sqrt(2/3)*Math.cos(t+i*2*Math.PI/3)));
      assert(contains(corner,point),'thin corner connection at '+height);
    }
  }
  // By cube symmetry these three representatives sweep every kind of upper
  // layer part past each possible fixed neighbor (and the six-arm core).
  const stationaryField=(x,y,z)=>Math.min(
    design.field('core',x,y,z),
    design.field('center',y,z,Math.abs(x)),
    design.field('center',x,z,Math.abs(y)),
    design.field('edge',Math.abs(x),z,Math.abs(y)));
  for(const kind of ['center','edge','corner']){
    const [[xmin,xmax],[ymin,ymax],[zmin,zmax]]=design.bounds(kind);
    const step=width/48;
    let captured=false,samples=0;
    for(let x=xmin;x<=xmax;x+=step)for(let y=ymin;y<=ymax;y+=step)for(let z=zmin;z<=zmax;z+=step){
      if(design.field(kind,x,y,z)>=0)continue;
      samples++;
      for(let degrees=0;degrees<=90;degrees+=5){
        const a=degrees*Math.PI/180,dx=x*Math.cos(a)-y*Math.sin(a),dy=x*Math.sin(a)+y*Math.cos(a);
        assert(stationaryField(dx,dy,z)>0,kind+' binds during a face turn');
      }
      // Under a straight outward pull an edge foot meets a center, and
      // a corner foot meets an edge. A loose shell would pass through.
      const pull=width/24;
      if(kind==='edge')captured ||= design.field('center',x+pull,y,z+pull)<0;
      if(kind==='corner')captured ||= design.field('edge',x+pull,y+pull,z+pull)<0;
    }
    assert(samples>0);
    if(kind!=='center')assert(captured,kind+' must be mechanically retained');
  }
  for(const z of [design.seat-1,design.seat+1]){
    assert(design.field('center',0,0,z)>0,'screw passes');
  }
  assert(design.field('center',2.6,0,design.seat-1)<0,'screw seats on shoulder');
  assert(design.field('core',0,0,design.postEnd-3)>0,'tapping pilot');
  assert(design.field('core',0,0,0)<0,'core web');
}

const cells=Array.from({length:27},(_,i)=>({color:i%2?'#123456':'#ABCDEF',label:'piece '+i}));
// The reported monochrome geometry regression involved these six groups on
// line 50152. No cubie may need a sampled approximation in this packing.
const owners=[4,0,6,3,6,6,1,2,6,4,4,5,3,0,5,1,2,2,3,4,5,3,0,5,1,1,2];
const stack=[1,2,3,4,5,6].map(n=>angularPiece(owners.reduce((mask,id,i)=>id===n?mask|1<<i:mask,0)));
owners.forEach((id,i)=>{if(!id)stack.push(angularPiece(1<<i));});
const design=mechanism(60),assembled=assembleCube(design,{stack});
for(const cell of assembled){
  if(!cell)continue;
  const kind=kinds[xyz(cell.index).filter(Boolean).length];
  const result=meshPart(design,kind,cell);
  assert(!result.supported,'expected direct triangle cut at '+cell.index);
  for(let k=0;k<3;k++){
    const coords=cell.stock.map(p=>p[k]);
    assert(Math.abs(Math.max(...coords)-Math.min(...coords)-(design.pitch-1))<1e-6);
  }
  assert(Math.abs(Math.max(...cell.stock.map(p=>p[2]))-30)<1e-6);
}
const parts=makeKitParts(cells,'game');
assert.deepEqual(kinds.map(k=>parts.filter(p=>p.kind===k).length),[1,6,12,8]);
assert(parts[0].name.startsWith('DFR corner'));
assert(makeKitParts(cells,'explorer')[0].name.startsWith('DBL corner'));

const state=new Uint32Array(SNAPSHOT_WORDS);
state[S.ACTIVE]=1;state[S.PIECE]=2;state[1]=1;state[S.IDS+1]=7;
const snapshot=gamePrintSnapshot(state,'Stack It Up');
assert.equal(snapshot.cells[0].label,'active');assert.equal(snapshot.cells[1].label,'stack 7');
assert.equal(snapshot.cells[2].label,'empty');
const initial=Array.from({length:27},(_,i)=>({color:i===0?'m':'b',piece:i===0?4:0}));
const view={cells:turn(initial,0),initial,displayId:'familyExploreCube',assembly:'cubies',fixedPieceColors:true};
const packing=explorerPrintSnapshot(view,'Family');
assert.equal(packing.cells.findIndex(c=>c.label==='piece 5'),view.cells.findIndex(c=>c.piece===4));
assert.throws(()=>explorerPrintSnapshot({...view,busy:true},'Family'),/Finish/);
// On the +Z face, cell 26 joins cell 17 across X. A loose corner of
// identical color must have less material along that seam.
const joined=angularPiece((1<<26)|(1<<17)),loose=angularPiece(1<<26);
const capture=await captureExplorerPrint({...view,solid:{data:joined},fixedSolidBuffers:[{data:angularPiece(1)}]},'Family');
assert.notEqual(capture.geometry.stack[0].buffer,joined.buffer);
const fragments=printFragments(capture.geometry);
assert(fragments[0].length && fragments[17].length && fragments[26].length);
const overlap=state.slice();overlap[S.ACTIVE]=1<<26;overlap[26]=1;
const active=gamePrintSnapshot(overlap,'Game',{stackMesh:{data:joined},activeOnly:{data:loose}});
assert.deepEqual(printFragments(active.geometry)[26],printFragments({stack:[loose]})[26]);
for(const width of [54,60,90]){
  const design=mechanism(width);
  const volume=mesh=>checkShell(design,'corner',{mesh,index:26});
  assert(volume(fragments[26])>volume(loose)+100,'Tengen join must reach the turning seam');
  checkShell(design,'edge',{mesh:fragments[17],index:17});
  checkShell(design,'center',{mesh:angularPiece(1<<14),index:14});
}
for(let i=0;i<27;i++)if(i!==13){
  const axes=partAxes(i),p=xyz(i);
  const [a,b,c]=axes.map(Math.abs);
  assert.equal(new Set([a,b,c]).size,3);
  assert.equal(Math.sign(axes[0]*axes[1]*axes[2]),a%3+1===b?1:-1,'proper rotation');
  assert.deepEqual(axes.map(axis=>Math.sign(axis)*p[Math.abs(axis)-1]||0),
    {corner:[1,1,1],edge:[1,0,1],center:[0,0,1]}[parts[i].kind]);
}
await assert.rejects(captureExplorerPrint({...view,geometry:{ready:async()=>false}},'Family'),/Retry/);
assert.throws(()=>mechanism(12),/54 to 90/);
await assert.rejects(()=>printableCube({cells,title:'Game',width:60,gap:-1}),/spacing/);

const blob=await printableCube({cells,title:'test <cube>',width:60,gap:3,frame:'game',geometry:capture.geometry});
const zip=Buffer.from(await transmittedModel(blob,'test-cube-print-kit.3mf'));
const files=new Map();
let i=0;
while(zip.readUInt32LE(i)===0x04034b50){
  const size=zip.readUInt32LE(i+18),length=zip.readUInt16LE(i+26),start=i+30+length;
  const packed=zip.subarray(start,start+size),raw=zip.readUInt16LE(i+8)===8?inflateRawSync(packed):packed;
  assert.equal(raw.length,zip.readUInt32LE(i+22));assert.equal(crc32(raw),zip.readUInt32LE(i+14));
  files.set(zip.toString('utf8',i+30,start),raw.toString());i=start+size;
}
assert.equal(zip.readUInt32LE(i),0x02014b50);assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
assert.match(files.get('_rels/.rels'),/Target="\/3D\/3dmodel.model"/);
const model=files.get('3D/3dmodel.model');
assert.match(model,/unit="millimeter"/);assert.match(model,/test &lt;cube&gt;/);
assert.equal([...model.matchAll(/<item objectid=/g)].length,27);
assert.equal([...model.matchAll(/partnumber="cell-/g)].length,27);
assert.match(model,/name="corner-26#ABCDEF"/);
assert.match(model,/name="corner-0#ABCDEF"/);
assert.match(files.get('Metadata/assembly.html'),/Plate \+X/);
assert(model.includes('#ABCDEFFF')&&model.includes('#123456FF'));
assert.match(files.get('Metadata/assembly.txt'),/M3 x 12/);
assert.match(files.get('Metadata/assembly.html'),/Figure 9, Zeng/);
console.log('PASS: face-turn clearance, captured feet, manifold mechanical parts, screw interfaces, current-cell identities, face frames and colored 27-object 3MF package.');
