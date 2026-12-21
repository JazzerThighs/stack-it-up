import {countSpecs,countLimits} from './filter-counts.js';
export const flags = [
  'surfaceOnly',
  'nonSurfaceOnly',
  'allSurfaceIdentities',
  'oneOfEach',
  'officialOnly',
  'iTunnelOnly',
  'somaVOnly',
  'somaSetOnly',
  'dominoGapOnly',
  'nonFaceboundSurface',
];
const types=countSpecs.map(([id])=>id);
export function validateFilters(info){
  const families=new Set(info.families.map(f=>f.id));
  return function checkFilters(f){
    return f&&flags.every(id=>typeof f[id]==='boolean')&&typeof f.inspect==='boolean'&&
      ['extraEdges','extraCorners','extraCenters'].every(id=>['any','yes','no'].includes(f[id]))&&
      (f.family===0||families.has(f.family))&&(f.bag===''||info.bags.includes(f.bag))&&
      (f.symmetry===undefined||['','self','nonself'].includes(f.symmetry))&&
      ['spatial','classic'].includes(f.collection)&&(f.collection!=='classic'||f.spatial==='none')&&
      ['','none','mixed','only'].includes(f.spatial)&&['','none','any','surface','core'].includes(f.planar)&&
      ['','O','T','JL','SZ','B','D','F'].includes(f.coreType)&&
      Array.isArray(f.counts)&&f.counts.length===types.length&&f.counts.every(({type,min,max},i)=>
        type===types[i]&&Number.isInteger(min)&&Number.isInteger(max)&&min>=0&&min<=max&&max<=countLimits[type]);
  };
}
