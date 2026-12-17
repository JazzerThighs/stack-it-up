import {appearanceSchema} from '../ui/appearance-schema.js';
import {controlsSchema} from '../ui/controls-schema.js';
import {displaySchema} from '../ui/display-schema.js';
import {orbitSchema} from '../ui/orbit-schema.js';
import {createSettingsStore} from '../ui/settings-store.js';
import {explorerPreferences} from '../ui/explorer-preferences.js';
import {viewport} from '../ui/viewport-preferences.js';
import {nextGamePool} from '../ui/queue-preferences.js';
import {validAppearanceProfile} from '../ui/view-appearance.js';
import {validFreePreferences} from '../free-placement/settings.js';

const domains=new Map([appearanceSchema,controlsSchema,displaySchema,orbitSchema]
  .map(schema=>[schema.storageKey,createSettingsStore(schema)]));
domains.set('stack-it-up.viewport',viewport);
domains.set('stack-it-up.explorer-preferences',explorerPreferences);
domains.set('stack-it-up.next-game-pool',nextGamePool);

function check(ok){if(!ok)throw Error('Invalid preference');}
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
export function validatePreference(key,text){
  const name=key.slice('stack-it-up.'.length);
  if(name==='last-screen.v1')return check(['game','free','explorer','solver'].includes(text));
  if(name==='topout-new'||name==='family-inspect')return check(['true','false'].includes(text));
  if(name==='family-demo.turn-ms'||name==='family-demo.spin-degrees')
    return check(text.trim()&&explorerPreferences.accepts(name.endsWith('turn-ms')?'familyDemoSpeed':'familyDemoSpin',Number(text)));
  const data=JSON.parse(text);
  if(name==='palette')return check(Array.isArray(data)&&data.length>=7&&data.length<=10&&
    data.slice(1).every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)));
  check(object(data));
  if(name==='view-appearance'){
    return check(data.version===1&&object(data.views)&&Object.entries(data.views).every(([id,values])=>validAppearanceProfile(id,values)));
  }
  if(name.startsWith('free-placement.settings.'))return check(validFreePreferences(data,name.endsWith('v1')));
  const store=domains.get(key);
  const versioned=Object.hasOwn(data,'version');
  check(store&&(!versioned||data.version===1));
  const values=versioned?data.values:data;
  check(object(values)&&Object.entries(values).every(([id,value])=>{
    const alias=!versioned&&key===displaySchema.storageKey&&displaySchema.legacyAliases.find(a=>a.from===id);
    return store.accepts(alias?.to||id,value);
  }));
}
