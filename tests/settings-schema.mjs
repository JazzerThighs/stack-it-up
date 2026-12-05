import assert from 'node:assert/strict';
import {appearanceSchema as schema} from '../web/ui/appearance-schema.js';
import {createSettingsStore} from '../web/ui/settings-store.js';
const defaults=createSettingsStore(schema).values;
const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
memory.set(schema.storageKey,JSON.stringify({cubieScale:67,asciiSize:1.5,solidColor:'#123456',missing:9,lightIntensity:'bad'}));
let store=createSettingsStore(schema,storage);
assert.equal(store.values.cubieScale,67);assert.equal(store.values.asciiSize,1.5);assert.equal(store.values.lightIntensity,defaults.lightIntensity);
let calls=0;const off=store.subscribe(()=>calls++);
assert(!store.set('missing',1));assert(!store.set('cubieScale',NaN));assert(!store.set('cubieScale','50'));assert(!store.set('solidColor','red'));assert.equal(calls,0);
store.set('cubieScale',0);assert.equal(store.values.cubieScale,40);
const envelope=JSON.parse(memory.get(schema.storageKey));assert.equal(envelope.version,1);assert.equal(envelope.values.asciiSize,1.5);assert(!Object.hasOwn(envelope.values,'missing'));
store=createSettingsStore(schema,storage);assert.equal(store.values.cubieScale,40);assert.equal(store.values.solidColor,'#123456');
assert(!store.patch({lightAzimuth:30,unknown:1}));assert.equal(store.values.lightAzimuth,defaults.lightAzimuth);
store.set('asciiSize',1.6);store.reset('dither');assert.equal(store.values.asciiSize,1.6);off();
memory.set(schema.storageKey,JSON.stringify({version:999,values:{cubieScale:50}}));store=createSettingsStore(schema,storage);assert.equal(store.values.cubieScale,defaults.cubieScale);const future=memory.get(schema.storageKey);store.set('cubieScale',60);assert.equal(memory.get(schema.storageKey),future,'Do not overwrite future formats');
for(const broken of [null,'{bad','42','[]','"bad"']){memory.set(schema.storageKey,broken);assert.equal(createSettingsStore(schema,storage).values.cubieScale,defaults.cubieScale);}
const denied=createSettingsStore(schema,{getItem(){throw Error('denied');},setItem(){throw Error('denied');}});assert(denied.set('cubieScale',70));assert.equal(denied.values.cubieScale,70);
console.log('PASS: legacy/versioned preference migration, invalid values, future formats, unavailable storage and scoped resets.');
