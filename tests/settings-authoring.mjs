import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,readFile,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const project=fileURLToPath(new URL('../',import.meta.url));
const fixture=await mkdtemp(path.join(tmpdir(),'stack-settings-'));
try{
 const files=['data/appearance-settings.json','data/display-settings.json','data/controls-settings.json','data/orbit-settings.json','web/index.html','web/explorer/index.html','web/style.css','web/explorer/workspace.css','web/ui/game-settings.css','web/ui/explorer-settings.css'];
 for(const file of files){await mkdir(path.dirname(path.join(fixture,file)),{recursive:true});await copyFile(path.join(project,file),path.join(fixture,file));}
 await writeFile(path.join(fixture,'package.json'),'{"type":"module"}');
 const run=(...args)=>spawnSync(process.execPath,[path.join(project,'tools/generate-settings.mjs'),'--root',fixture,...args],{encoding:'utf8'});
 const schema=JSON.parse(await readFile(path.join(fixture,'data/appearance-settings.json'),'utf8'));
 // This is the sole authoring change. No HTML, binder, store or renderer edit.
 schema.fields.fixtureGain={value:.5,min:0,max:1,step:.1,label:'Fixture gain',help:'A schema-only setting.',commit:'input',group:'dither',wrapper:'fixtureGainOptions'};
 schema.availability.fixtureGainOptions={id:'pieceAppearance',values:['dither']};
 await writeFile(path.join(fixture,'data/appearance-settings.json'),JSON.stringify(schema));
 assert.notEqual(run('--check').status,0,'Stale outputs must fail');
 const generated=run();assert.equal(generated.status,0,generated.stderr);assert.equal(run('--check').status,0);
 const html=await readFile(path.join(fixture,'web/index.html'),'utf8');
 assert(!html.includes('id="fixtureGain"'),'No duplicate hidden appearance control');
 const generatedSchema=await import(pathToFileURL(path.join(fixture,'web/ui/appearance-schema.js')));
 assert.deepEqual(generatedSchema.appearanceSchema.fields.fixtureGain,schema.fields.fixtureGain);
 const gameHtml=path.join(fixture,'web/index.html');
 await writeFile(gameHtml,html.replace(/\r?\n/g,'\r\n'));
 assert.equal(run('--check').status,0);
 await writeFile(gameHtml,html.replace('id="setup-poolPiece1"','id="missingPool"'));
 assert.notEqual(run('--check').status,0);
 assert.equal(run().status,0);
 // Component edits regenerate at their original cascade position.
 const cssFile=path.join(fixture,'web/ui/game-settings.css');await writeFile(cssFile,(await readFile(cssFile,'utf8'))+'\n.fixture-settings {color:inherit}\n');
 assert.notEqual(run('--check').status,0);assert.equal(run().status,0);assert.equal(run('--check').status,0);
 assert((await readFile(path.join(fixture,'web/style.css'),'utf8')).includes('.fixture-settings {color:inherit}'));
 console.log('PASS: schema additions reach the profile schema; stale draft controls and component CSS fail the build.');
}finally{
 if(path.dirname(fixture)!==path.resolve(tmpdir())||!path.basename(fixture).startsWith('stack-settings-'))throw Error('Unexpected fixture path');
 await rm(fixture,{recursive:true,force:true});
}
