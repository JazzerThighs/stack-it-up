// The library supplies URFDLB notation and a common physical orientation.
// Renderer coordinates are R=-X, B=+Z, U=+Y.
export function cubeQuaternion(q) {
  if (!q || ![q.x,q.y,q.z,q.w].every(Number.isFinite)) return null;
  const n = Math.hypot(q.x,q.y,q.z,q.w);
  return n > 1e-6 ? [-q.x/n,q.z/n,q.y/n,q.w/n] : null;
}

// Keep native capture time, including distinct samples delivered together.
// Recovered moves have no local timestamp and must not become gesture pairs.
export function cubeReport(event,now=performance.now()){
  if(event.type==='DISCONNECT')return event;
  const time=event.capturedAt??event.localTimestamp??event.timestamp;
  const capturedAt=Number.isFinite(time)?Math.min(now,time):now;
  if(event.type==='GYRO'){
    const pose=cubeQuaternion(event.quaternion);
    return pose||event.velocity?{...event,pose,capturedAt}:null;
  }
  if(event.type!=='MOVE')return null;
  let move=typeof event.move==='string'?event.move.trim().replace('′',"'"):'';
  if(!move && Number.isInteger(event.face) && 'URFDLB'[event.face] && [0,1,2].includes(event.direction))
    move='URFDLB'[event.face]+['',"'",'2'][event.direction];
  if(!/^[URFDLB]['2]?$/.test(move))return null;
  return {...event,move,capturedAt};
}

export function validCubeState(state){
  if(typeof state!=='string')return false;
  // The 2x2 adapter already checks corner permutations and twists.
  if(state.length===24)return [...'URFDLB'].every(face=>state.split(face).length===5);
  return state.length===54 &&
    [...'URFDLB'].every(face=>state.split(face).length===10) &&
    new Set([4,13,22,31,40,49].map(index=>state[index])).size===6;
}

// A notification-only link has no initial state to read. Require a physical
// turn and its inverse before handing the stream to calibration. Ignore the
// decoder's synthetic solved state and any poses received during setup.
export function turnVerification(onStatus){
  let undo;
  onStatus('To check the connection, turn any face a quarter turn, then undo it.');
  return event=>{
    if(event.type!=='MOVE')return false;
    const move=cubeReport(event)?.move;
    if(!move||move.endsWith('2'))return false;
    if(undo===move)return true;
    undo=move.length===1?move+"'":move[0];
    onStatus('Turn detected. Undo that turn on the same face to finish connecting.');
    return false;
  };
}
