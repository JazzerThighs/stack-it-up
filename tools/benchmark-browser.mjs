import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const build=JSON.parse(await readFile(path.join(root,'build-info.json'),'utf8'));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.wasm':'application/wasm','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
// Run the exact same versioned page as the installed app.
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname==='/'){
      res.writeHead(302,{Location:'/'+build.assets+'/performance/index.html'});res.end();return;
    }
    const file=path.resolve(root,'.'+pathname);
    const relative=path.relative(root,file);
    if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('path');
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    res.setHeader('Cache-Control','no-store');res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
});
server.listen(Number(process.env.PORT||4174),'127.0.0.1',()=>console.log(`Browser benchmark: http://127.0.0.1:${server.address().port}/ (Ctrl+C to stop)`));
