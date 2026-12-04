import {readFile,writeFile} from 'node:fs/promises';
import {createStartupDefaults} from '../web/ui/startup-defaults.js';

const source=await readFile(new URL('../web/ui/startup-defaults.js',import.meta.url),'utf8');
const document=new URL('../docs/SETTING_IDS.md',import.meta.url);
const previous=(await readFile(document,'utf8')).replaceAll('\r\n','\n');
const marker='<!-- generated setting IDs -->';
const start=previous.indexOf(marker);
if(start<0)throw Error('Missing setting ID table marker');

const rows=[],paths=new Set(),ids=new Set();
for(const match of source.matchAll(/\/\/ SID (\d+): ([\w.]+)(?: \| LEGACY - ([^\r\n]*))?/g)){
  const [,number,path,legacy]=match;
  if(ids.has(number)||paths.has(path))throw Error('Duplicate setting ID or path: '+match[0]);
  ids.add(number);paths.add(path);
  let status='Live default';
  if(legacy)status='Legacy: '+legacy;
  else if(path.startsWith('viewAppearance.'))status='Live override profile';
  else if(path==='orbit.touchCameraMode')status='Authoring choice for orbitSettling and orbitConfined';
  rows.push({id:Number(number),path,status});
}
const defaults=createStartupDefaults();
const authored=new Set(['orbit.touchCameraMode']);
for(const [domain,value] of Object.entries(defaults)){
  if(Array.isArray(value))authored.add(domain);
  else for(const field of Object.keys(value))authored.add(domain+'.'+field);
}
for(const path of authored)if(!paths.has(path))throw Error('Missing SID for '+path);
for(const path of paths)if(!authored.has(path))throw Error('Unknown SID path '+path);
rows.sort((a,b)=>a.id-b.id);
const table=['| SID | Setting path | Status / notes |','| --- | --- | --- |',
  ...rows.map(({id,path,status})=>'| '+id+' | `'+path+'` | '+status+' |')];
const output=previous.slice(0,start)+marker+'\n\n'+table.join('\n')+'\n';
if(process.argv.includes('--check')){
  if(previous!==output)throw Error('Run node tools/generate-setting-ids.mjs to update docs/SETTING_IDS.md');
}else await writeFile(document,output);
console.log('Verified '+rows.length+' startup setting IDs');
