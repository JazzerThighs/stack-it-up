import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBrowserFixture} from '../fixtures/browser.mjs';
import {createLaunchPreference} from '../../web/platform/launch.js';
import {bindNavigation} from '../../web/shell/navigation.js';
import {createPackingClient} from '../../web/explorer/data-client.js';

const store = new Map();
const storage = () => ({
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
});
const launch = (options = {}) => createLaunchPreference({installed:true, storage, ...options});
assert.equal(launch().initial(), 'explorer');
launch().remember('free');
assert.equal(launch().initial(), 'free');
assert.equal(launch({installed:false}).initial(), 'explorer');
launch({installed:false}).remember('game');
assert.equal(launch().initial(), 'free');
for (const [hash, expected] of [['#game','game'],['#solver','solver'],['#free-placement','free'],['#explorer','explorer']]) {
  assert.equal(launch({location:{hash}}).initial(), expected);
}
assert.equal(launch({location:{search:'?packings=classic'}}).initial(), 'explorer');
const denied = launch({storage(){throw Error('denied');}});
denied.remember('game');
assert.equal(denied.initial(), 'explorer');
const key = [...store.keys()][0];
store.set(key, 'invalid');
assert.equal(launch().initial(), 'explorer');

const html = readFileSync(new URL('../../dist/index.html',import.meta.url), 'utf8');
const fixture = createBrowserFixture(html);
const {$} = fixture;
fixture.install();
try {
  let fail = 'Index checksum mismatch; reload the app', attempts = 0, games = 0, free = 0;
  const nav = bindNavigation({
    $, startupCheck(){}, startupError(error){throw error;}, invalidate(){},
    setupGame(){games++;},setupFreeGame(){free++;},
    async mountExplorer(host) {
      attempts++;
      if (fail) throw Error(fail);
      host.explorerReady = Promise.resolve();
      host.selectScreen = screen => { host.mode = screen; };
    },
  },launch());
  await nav.start();
  nav.ready();
  assert.equal($('catalogRecovery').hidden, false);
  assert.equal($('catalogError').textContent, 'A packing file is damaged or incomplete.');
  assert.equal(store.get(key),'invalid', 'failed loads never replace the preference');
  await $('catalogPlayFree').onclick();
  assert.equal(free, 1);
  assert.equal(launch().initial(),'free');
  fail = 'Failed to fetch';
  await nav.select('solver');
  assert.equal($('catalogError').textContent, 'A local packing file could not be read.');
  await $('catalogPlayGame').onclick();
  assert.equal(games, 1);
  assert.equal(launch().initial(),'game');
  await nav.select('solver');
  assert.equal(launch().initial(),'game');
  fail = null;
  await $('retryCatalog').onclick();
  assert.equal(attempts,4);
  assert.equal($('explorer').mode, 'solver');
  assert($('catalogRecovery').hidden && !$('explorer').hidden);
  assert.equal(launch().initial(),'solver');
  let reject;
  $('explorer').explorerReady = new Promise((_,fail)=>{reject=fail;});
  const stale = nav.select('explorer');
  await nav.select('game');
  reject(Error('late failure'));
  await stale;
  assert($('catalogRecovery').hidden && !$('gamePage').hidden);
  assert.equal(launch().initial(),'game');
} finally {
  fixture.restore();
}

let terminated = 0;
const Worker = globalThis.Worker;
globalThis.Worker = class {
  postMessage({method,id,args}) {
    if (method === 'init') this.onmessage({data:{id,value:{count:1871891}}});
    else {
      assert.equal(method,'record');
      assert.equal(args[0],50152);
      this.onmessage({data:{id,error:'First family checksum mismatch'}});
    }
  }
  terminate() { terminated++; }
};
try {
  await assert.rejects(createPackingClient({initialLine:50152}),/First family checksum/);
  assert.equal(terminated,1);
} finally {
  if (Worker) globalThis.Worker = Worker;
  else delete globalThis.Worker;
}
console.log('PASS: launch routes, denied storage, both game exits, retry, stale failures and first-family worker cleanup.');
