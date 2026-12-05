import assert from 'node:assert/strict';
import {createSettingsStore} from '../web/ui/settings-store.js';
import {preferenceStorage} from '../web/ui/preference-storage.js';
import {createFreeRules} from '../web/free-placement/settings.js';
import {startupDefaults} from '../web/ui/startup-defaults.js';

const data = new Map();
const storage = {
  getItem: key => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value),
};
const key = 'test.viewport';
const fields = {
  motion: {value: true}, spin: {value: 10, min: 0, max: 360, step: 1, rangePolicy: 'reject'},
  grid: {value: true}, rings: {value: true},
};
const open = () => createSettingsStore({fields, storageKey: key, version: 1},
  preferenceStorage(fields, {motion: 'old.motion', spin: 'old.spin'}, storage));
data.set('old.motion', 'false');
data.set('old.spin', '0');
data.set(key, JSON.stringify({version: 1, values: {rings: false, extra: 17}}));
const prefs = open();
assert.deepEqual(prefs.values, {motion: false, spin: 0, grid: true, rings: false});
const changes = [];
const unsubscribe = prefs.subscribe(id => changes.push(id));
prefs.set('grid', false);
assert.deepEqual(JSON.parse(data.get(key)).values, {rings: false, grid: false, extra: 17});
prefs.reset('spin');
assert.equal(data.get('old.spin'), '10');
assert.equal(data.get('old.motion'), 'false');
assert.deepEqual(open().values, {...prefs.values});
unsubscribe();
assert.equal(prefs.set('spin', -1), false);
prefs.set('motion', true);
assert.deepEqual(changes, ['grid', undefined]);
data.set(key, '{"version":9,"values":{"grid":false}}');
prefs.set('rings', true);
open().set('spin', 50);
assert.equal(data.get(key), '{"version":9,"values":{"grid":false}}');
assert.equal(data.get('old.spin'), '10');
data.set(key, '{broken');
data.set('old.spin', 'bad');
assert.deepEqual(open().values, {motion: true, spin: 10, grid: true, rings: true});

const freeKey = 'stack-it-up.free-placement.settings.v2';
data.set('stack-it-up.free-placement.settings.v1', JSON.stringify({gravity: '2', rings: false}));
data.set(freeKey, JSON.stringify({pool: [10, 11], freeOneStep: false}));
const free = createFreeRules(storage);
assert.deepEqual(free.pool(), [3, 4, 5, 6]);
assert.equal(free.values.gravity, 'down');
assert.equal(free.values.timing, 'always');
assert.equal(free.values.freeOneStep, false);
assert.equal(free.set('pool', []), false);
free.set('gravity', 'off');
assert.equal(Object.hasOwn(JSON.parse(data.get(freeKey)), 'timing'), false);
assert.deepEqual(createFreeRules(storage).pool(), [3, 4, 5, 6]);
const copy = free.pool();
copy.pop();
assert.deepEqual(free.pool(), [3, 4, 5, 6]);
free.reset();
assert.equal(free.values.gravity, startupDefaults.freePlacement.gravity);
assert.deepEqual(free.pool(), startupDefaults.freePlacement.pool);
data.set(freeKey, '{"version":8,"values":{}}');
createFreeRules(storage).reset();
assert.equal(data.get(freeKey), '{"version":8,"values":{}}');
console.log('PASS: migrated preference values, isolated edits and resets, old bags and future storage versions.');
