import {getViewAppearance,appearanceViewFor,hasViewAppearance} from '../ui/view-appearance.js';
import {detectPieces,identifyMask} from '../explorer/family-exploration.js';
import {rgb} from './geometry.js';

function selectedMask(view,profile,stack){
  let whole=0,extras=0,occupied=0;
  if(stack){
    const state=view.stackPackets?view.stackWireState:view.state;
    if(!state)return 0;
    const groups=new Map();
    for(let i=0;i<27;i++)if(state[i]){
      const key=state[i]+':'+state[27+i];
      groups.set(key,(groups.get(key)||0)|(1<<i));
      occupied|=1<<i;
    }
    for(const mask of groups.values())if(identifyMask(mask))whole|=mask;
  }else{
    const cells=view.geometry?.readyCells||view.cells;
    if(!cells)return 0;
    for(const group of detectPieces(cells,view.detectionFilters)){
      occupied|=group.mask;
      if(group.letter)whole|=group.mask;
    }
    cells.forEach((cell,i)=>{if(cell && cell.piece<0)extras|=1<<i;});
  }
  return (profile.wireWhole?whole:0)|(profile.wireFragments?(occupied & ~whole):0)|(profile.wireExtras?extras:0);
}

// Geometry is non-indexed. Cache contiguous triangle runs in source coordinates,
// so the same classification follows the mesh through orbit, Explode and turns.
const cached=new WeakMap();
function triangleRuns(target,mask){
  const data=target.data,previous=cached.get(target);
  if(previous?.data===data && previous.mask===mask)return previous.runs;
  const runs=[];
  for(let n=0;n<data.length;n+=27){
    let cell=0;
    for(let axis=0;axis<3;axis++){
      const center=(data[n+axis]+data[n+9+axis]+data[n+18+axis])/3;
      const inward=center-.001*data[n+3+axis];
      cell=3*cell+Math.max(0,Math.min(2,Math.floor(inward+1.5)));
    }
    const enabled=!!(mask & (1<<cell));
    if(runs.at(-1)?.enabled!==enabled)runs.push({first:n/9,enabled});
  }
  cached.set(target,{data,mask,runs});
  return runs;
}

export function wireframePackets(view,packets){
  const profiles=new Map(),styles=new Map(),masks=new Map();
  return packets.flatMap(packet=>{
    if(packet.type!==view.gl.TRIANGLES)return packet;
    const id=packet.id==='packing'?appearanceViewFor(view.displayId):packet.id==='stack'?'stack':
      ['active','centers','floating'].includes(packet.id)?'active':null;
    if(!id)return packet;
    if(!profiles.has(id))profiles.set(id,hasViewAppearance(id)?getViewAppearance(id):null);
    const profile=profiles.get(id);
    if(!profile || (!profile.wireOpacity && profile.wireModelOpacity===100) || !(profile.wireWhole||profile.wireFragments||profile.wireExtras))return packet;
    if(!styles.has(id))styles.set(id,{color:rgb(profile.wireColor),width:profile.wireWidth,alpha:profile.wireOpacity/100,modelAlpha:profile.wireModelOpacity/100});
    let runs=packet.target.wireGroups;
    if(!runs){
      if(id==='active')return packet;
      if(!masks.has(id))masks.set(id,selectedMask(view,profile,id==='stack'));
      const mask=masks.get(id);
      if(!mask)return packet;
      runs=triangleRuns(packet.target,mask);
    }
    return runs.map((run,i)=>({...packet,first:run.first,count:(runs[i+1]?.first??packet.target.count)-run.first,
      wire:(run.category?profile[run.category]:run.enabled)?styles.get(id):null}));
  });
}
