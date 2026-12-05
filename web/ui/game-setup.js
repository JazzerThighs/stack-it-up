import {startupDefaults} from './startup-defaults.js';
import {readGameplay} from './gameplay-settings.js';
import {queuePoolMask} from './queue-preferences.js';

/** Read the setup controls once; application of rules belongs to the session. */
export function readGameSetup($,seed) {
  return {
    seed,rules:readGameplay({getElementById:$}),current:+$('debugCurrent').value,held:+$('debugHeld').value,
    releaseRules:[+startupDefaults.game.releaseTrigger,startupDefaults.game.releaseBandaged,startupDefaults.game.releaseScattered,+startupDefaults.game.releaseSelection],
    earlyLock:startupDefaults.game.earlyLock,gravityMode:+startupDefaults.game.gravityMode,
    gravityRules:[$('sliceGravity').checked,startupDefaults.game.gravityOneStep],
    sliceClearMode:+startupDefaults.game.sliceClearMode,fragments:startupDefaults.game.fragmentPerk,
    bandaged:startupDefaults.game.bandagedFragments,randomCubies:startupDefaults.game.randomCubies,rebuildMode:+startupDefaults.game.rebuildMode,
    pool:queuePoolMask(),
  };
}
