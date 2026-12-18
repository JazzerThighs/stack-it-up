import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {join} from 'node:path';

const terms=[
  ['smartcube-web-bluetooth','LICENSE.txt','smartcube'],
  ['aes-js','LICENSE.txt','aes-js'],
  ['rxjs','LICENSE.txt','rxjs'],
  ['lz-string','LICENSE','lz-string'],
  ['tslib','LICENSE.txt','tslib'],
];
const read=path=>readFile(path,'utf8');

export async function frontendNotices(root){
  const pages=['Stack It Up · Frontend dependencies and design credits'];
  for(const [name,license] of terms){
    const base=join(root,'node_modules',name);
    const {version}=JSON.parse(await read(join(base,'package.json')));
    pages.push(name+' '+version+'\n\n'+(await read(join(base,license))).trim());
  }
  pages.push((await read(join(root,'web/vendor/cube-mechanism/SOURCE.md'))).trim());
  return pages.join('\n\n────────────────────\n\n').replaceAll('\r\n','\n')+'\n';
}

export async function prepareAbout(root,output){
  for(const [name,file,label] of terms){
    await copyFile(join(root,'node_modules',name,file),join(output,'vendor',label+'-LICENSE.txt'));
  }
  await writeFile(join(output,'vendor/NOTICES.txt'),await frontendNotices(root));
  const {version}=JSON.parse(await read(join(root,'src-tauri/tauri.conf.json')));
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Expected a three-part application version.');
  const entry=join(output,'index.html');
  const html=await read(entry);
  const marker='<strong id="appVersion">Stack It Up</strong>';
  if(!html.includes(marker))throw Error('Missing release label.');
  await writeFile(entry,html.replace(marker,'<strong id="appVersion">Stack It Up '+version+'</strong>'));
}
