import {appStorage} from '../platform/storage.js';
import {pieces} from '../engine/queue-pieces.js';
import {startupDefaults} from './startup-defaults.js';
import {preferenceStorage} from './preference-storage.js';
import {createSettingsStore} from './settings-store.js';

export const poolIds=pieces.map(piece=>'poolPiece'+piece.id);
const fields=Object.fromEntries(poolIds.map(id=>[id,{value:startupDefaults.game[id]}]));
let storage;
try { storage=appStorage(); } catch {}
export const nextGamePool=createSettingsStore(
  {storageKey:'stack-it-up.next-game-pool',version:1,fields},
  preferenceStorage(fields,{},storage),
);
export function queuePoolMask(){
  return pieces.reduce((mask,piece)=>nextGamePool.values['poolPiece'+piece.id]?mask|(1<<(piece.id-1)):mask,0);
}
