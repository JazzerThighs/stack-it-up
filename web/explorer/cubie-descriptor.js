// The family index encodes core, corner count, edge count and six center bits.
// Projecting the input positions first also supports canonical family rotations.
const centers=[4,10,12,14,16,22];
const weights=Array.from({length:27},(_,i)=>{
  if(i===13)return 1<<15;
  const center=centers.indexOf(i);
  if(center>=0)return 1<<center;
  const edge=[Math.floor(i/9),Math.floor(i/3)%3,i%3].includes(1);
  return edge?1<<6:1<<9;
});
export function cubieDescriptor(mask,rotation){
  let result=0;
  while(mask){
    const bit=mask & -mask;
    const cell=31-Math.clz32(bit);
    result+=weights[rotation?rotation[cell]:cell];
    mask^=bit;
  }
  return result;
}
