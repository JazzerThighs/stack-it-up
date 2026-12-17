// Settings stores read synchronously at import time. Only the installed app
// supplies an adapter, before importing any of those modules.
/** @type {Pick<Storage,'getItem'|'setItem'>|undefined} */
let installed;
/** @param {typeof installed} storage */
export function useProfileStorage(storage){installed=storage;}
export function appStorage(){return installed??globalThis.localStorage;}
