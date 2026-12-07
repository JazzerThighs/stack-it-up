import {cellFragments,joinMeshes} from './cell-fragments.js';
import {getViewAppearance,appearanceViewFor,hasViewAppearance} from '../ui/view-appearance.js';
import {detectPieces,identifyMask} from '../explorer/family-exploration.js';
import {rgb} from './geometry.js';

function selectedMask(view,profile,stack,owners){
  let whole=0,extras=0,occupied=0;
  if(stack){
    const state=view.stackPackets?view.stackWireState:view.state;
    if(!state)return [];
    const groups=new Map();
    for(let i=0;i<27;i++)if(state[i]){
      const key=state[i]+':'+state[27+i];
      groups.set(key,(groups.get(key)||0)|(1<<i));
      occupied|=1<<i;
    }
    for(const mask of groups.values()){
      if(identifyMask(mask))whole|=mask;
      if(owners && (profile.wireMergeSet || (profile.wireMergeWhole && (whole & mask))))for(let i=0;i<27;i++)if(mask & (1<<i))owners[i]=mask;
    }
  }else{
    const cells=view.geometry?.readyCells||view.cells;
    if(!cells)return [];
    for(const group of detectPieces(cells,view.detectionFilters)){
      occupied|=group.mask;
      if(owners && (profile.wireMergeSet || (profile.wireMergeWhole && group.letter)))for(let i=0;i<27;i++)if(group.mask & (1<<i))owners[i]=group.mask;
      if(group.letter)whole|=group.mask;
    }
    cells.forEach((cell,i)=>{if(cell && cell.piece<0)extras|=1<<i;});
  }
  return Array.from({length:27},(_,i)=>{
    const bit=1<<i;
    if(whole & bit)return 'Whole';
    if(extras & bit)return 'Extras';
    if(occupied & bit)return 'Fragments';
    return null;
  });
}

const cached=new WeakMap();
function triangleRuns(target,categories,owners){
  const key=categories.join()+':'+owners.join();
  const data=target.data,previous=cached.get(target);
  if(previous?.data===data && previous.key===key)return previous.runs;
  const runs=[];
  for(let n=0;n<data.length;n+=27){
    let cell=0;
    for(let axis=0;axis<3;axis++){
      const center=(data[n+axis]+data[n+9+axis]+data[n+18+axis])/3;
      const inward=center-.001*data[n+3+axis];
      cell=3*cell+Math.max(0,Math.min(2,Math.floor(inward+1.5)));
    }
    const kind=categories[cell],shape=owners[cell];
    if(!runs.length || runs.at(-1).kind!==kind || runs.at(-1).shape!==shape)runs.push({first:n/9,kind,shape});
  }
  cached.set(target,{data,key,runs});
  return runs;
}

// Outlining an individual cell needs closed geometry at its boundaries. A
// broad triangle can cross several cells, even in a stationary assembled mesh.
const clipped=new WeakMap();
function outlineCells(view,target){
  let entry=clipped.get(target);
  if(entry?.data===target.data)return entry;
  const fragments=cellFragments(target.data),buffer=entry?.buffer??view.buffer();
  const ranges=[];
  let first=0;
  for(const {cell,mesh} of fragments){
    const count=mesh.length/9;
    ranges.push({cell,first,count});first+=count;
  }
  view.upload(buffer,joinMeshes(fragments.map(f=>f.mesh)));
  entry={data:target.data,buffer,ranges};clipped.set(target,entry);
  return entry;
}

export function wireframePackets(view,packets){
  const profiles=new Map(),styles=new Map(),masks=new Map();
  return packets.flatMap(packet=>{
    if(packet.type!==view.gl.TRIANGLES)return packet;
    const id=packet.appearanceId || (packet.id==='packing'?appearanceViewFor(view.displayId):packet.id==='stack'?'stack':
      ['active','centers','floating'].includes(packet.id)?'active':null);
    if(!id)return packet;
    if(!profiles.has(id))profiles.set(id,hasViewAppearance(id)?getViewAppearance(id):null);
    const profile=profiles.get(id);
    if(!profile)return packet;
    const kinds=['Whole','Fragments','Extras'];
    const merging=kind=>profile.wireMergeSet || (kind==='Whole' && profile.wireMergeWhole);
    if(!kinds.some(k=>profile['outline'+k] || profile['wire'+k] || profile['opacity'+k]!==profile.opacity))return packet;
    function style(kind,layer){
      if(!profile[layer+kind])return null;
      const key=id+layer+kind;
      if(!styles.has(key))styles.set(key,{
        color:rgb(profile[layer+'Color']),width:profile[layer+'Width'],alpha:profile[layer+'Opacity'+kind]/100,
        followShader:!!profile[layer+'FollowShader'],
        outline:layer==='outline',merge:!!(profile.wireMergeSet && profile.wireMergeAcross),mergeLayers:!!profile.wireMergeLayers,
        modelAlpha:profile['opacity'+kind]/100
      });
      return styles.get(key);
    }
    let runs=packet.target.wireGroups,layout;
    if(!runs){
      if(id==='active')return packet;
      if(!masks.has(id)){
        const owners=Array.from({length:27},(_,i)=>1<<i);
        masks.set(id,{categories:selectedMask(view,profile,id==='stack',owners),owners});
      }
      layout=masks.get(id);
      const cell=packet.wireCell;
      runs=cell===undefined?triangleRuns(packet.target,layout.categories,layout.owners):
        [{first:0,kind:layout.categories[cell],shape:layout.owners[cell]}];
    }
    // A triangle's centroid can miss an entire neighboring set. Clip assembled
    // silhouettes first, then combine closed cells by their physical owner.
    const cutOutlines=layout && packet.wireCell===undefined && !packet.replaceOutline &&
      !(profile.wireMergeSet && profile.wireMergeAcross) && layout.categories.some(kind=>kind && profile['outline'+kind]);
    const draws=[];
    for(const [i,run] of runs.entries()){
      const kind=run.kind??run.category?.slice(4);
      const base={...packet,outlineLayer:packet.outlineLayer??run.outlineLayer??id,first:run.first,count:(runs[i+1]?.first??packet.target.count)-run.first,
        shape:run.cell!==undefined && !merging(kind)?1<<run.cell:run.shape};
      if(!packet.outlineOnly && run.role!=='outline'){
        const wire=style(kind,'wire');
        draws.push({...base,wire,opacity:wire?1:(kind?profile['opacity'+kind]/100:packet.opacity)});
      }
      const outline=style(kind,'outline');
      if(!outline || packet.replaceOutline || run.role==='surface')continue;
      if(!cutOutlines)draws.push({...base,wire:outline,opacity:1});
    }
    if(cutOutlines){
      const {buffer,ranges}=outlineCells(view,packet.target);
      for(const {cell,first,count} of ranges){
        const outline=style(layout.categories[cell],'outline');
        if(outline)draws.push({...packet,outlineLayer:packet.outlineLayer??id,target:buffer,first,count,
          shape:layout.owners[cell],opacity:1,wire:outline});
      }
    }
    return draws;
  });
}
