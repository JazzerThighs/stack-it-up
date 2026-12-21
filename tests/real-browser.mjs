import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const executable=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
assert(executable,'Install Chrome/Edge or set BROWSER_PATH; this test must not silently skip.');
const profile=await mkdtemp(path.join(tmpdir(),'stack-browser-'));
// Serve explicit scenario preferences only from this test server; dist stays untouched.
const behaviorDefaults=JSON.parse(await readFile(new URL('./fixtures/behavior-defaults.json',import.meta.url),'utf8'));
// The controls capture Bluetooth support at bind time. Install the test API in
// the app's own module graph before startup, including on Linux without Web Bluetooth.
const scenarioScript=`
for(const [group,value] of Object.entries(${JSON.stringify(behaviorDefaults)})){
  if(Array.isArray(value))startupDefaults[group]=value;
  else Object.assign(startupDefaults[group],value);
}
if(typeof window!=='undefined' && !navigator.bluetooth)
  Object.defineProperty(navigator,'bluetooth',{value:{getAvailability:async()=>true}});
`;
// Replay notifications through the actual connection UI without a physical cube.
let replayBluetooth=false;
const replayAdapter=`export const replay=true;
export async function connectSmartCube(){
  const gyroscope=!window.replayTurnsOnly;
  return {deviceName:'Replay cube',capabilities:{gyroscope,facelets:true},
    async sendCommand(){window.replayCubeEvent({type:'FACELETS',facelets:[...'URFDLB'].map(f=>f.repeat(9)).join('')});},
    async disconnect(){},events$:{subscribe(observer){
    window.replayCubeEvent=e=>observer.next(e);
    return {unsubscribe(){delete window.replayCubeEvent;}};
  }}};
}`;
const mime={'.js':'text/javascript','.html':'text/html','.wasm':'application/wasm','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!file.startsWith(root))throw Error('path');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');if(replayBluetooth && p.endsWith('/vendor/smartcube.js')){res.end(replayAdapter);return;}const body=await readFile(file);res.end(p.endsWith('/ui/startup-defaults.js')?body.toString()+scenarioScript:body);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
// Keep software WebGL in Chrome's normal GPU subprocess. In-process GPU
// initialization can terminate the browser when ANGLE/EGL fails on a CI runner.
const browserArgs=[
 '--headless=new','--no-first-run','--no-default-browser-check',
 '--remote-debugging-pipe','--user-data-dir='+profile,
 '--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader',
 'about:blank',
];
const browser=spawn(executable,browserArgs,{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
let browserLog="";browser.stderr.on("data",d=>browserLog+=d);
const pending=new Map(),errors=[];let id=0,sessionId,connectionError;
const failConnection=error=>{connectionError=error;for(const p of pending.values())p.reject(error);pending.clear();};
browser.on('error',error=>failConnection(Error('Browser launch failed: '+error.message)));
browser.on('exit',(code,signal)=>failConnection(Error('Browser exited ('+code+', '+signal+'): '+browserLog)));
for(const pipe of [browser.stdio[3],browser.stdio[4]])pipe.on('error',error=>failConnection(Error('CDP pipe error: '+error.message+' '+browserLog)));
// Chrome's debugging pipe carries UTF-8 JSON messages terminated by NUL.
let incoming='';browser.stdio[4].setEncoding('utf8');
browser.stdio[4].on('data',chunk=>{
 incoming+=chunk;let boundary;
 while((boundary=incoming.indexOf('\0'))>=0){
  const raw=incoming.slice(0,boundary);incoming=incoming.slice(boundary+1);
  if(!raw)continue;
  let m;try{m=JSON.parse(raw);}catch(error){failConnection(Error('Invalid CDP reply: '+error.message));return;}
  if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(Error(m.error.message)):p?.resolve(m.result);}
  else if(m.method==='Runtime.exceptionThrown'&&m.sessionId===sessionId)errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 }
});
browser.stdio[4].on('end',()=>failConnection(Error('Browser debugging pipe closed: '+browserLog)));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,label){const end=Date.now()+90000;while(Date.now()<end){if(browser.exitCode!==null)throw Error('Browser exited: '+browserLog);if(await fn()){console.log('PASS: '+label);return;}await delay(100);}throw Error('Timed out: '+label);}
function call(method,params={},session=sessionId){return new Promise((resolve,reject)=>{
 if(connectionError){reject(connectionError);return;}
 const n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout: '+method+' '+browserLog));},30000);
 pending.set(n,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
 browser.stdio[3].write(JSON.stringify({id:n,method,params,...(session?{sessionId:session}:{})})+'\0',error=>{if(error)failConnection(Error('CDP write failed: '+error.message));});
});}
async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
async function checkPrintDownload(prefix,standalone=false){
 const filename=await evaluate(`(async()=>{
   const $=id=>document.getElementById(id);
   if(${standalone})$('settingsPanel').open=true;else $('settingsOpen').click();
   const root=$(${standalone}?'settingsPanel':'settingsDialog');
   const search=root.querySelector('.settings-search input');
   search.value='printable cube';search.dispatchEvent(new Event('input',{bubbles:true}));
   const button=$('printCurrentCube');
   if(!button.checkVisibility())throw Error('Printable cube action is hidden');
   await button.onclick();
   if(button.disabled)throw Error('Export action stayed disabled');
   const status=$('familyExportStatus').textContent;
   if(!status.startsWith('Downloaded '))throw Error(status);
   if(${standalone})$('settingsPanel').open=false;else $('settingsClose').click();
   return status.slice(11).split('.3mf')[0]+'.3mf';
 })()`);
 assert(filename.startsWith(prefix),filename);
 const file=path.join(profile,filename);
 await waitFor(()=>existsSync(file),prefix+' mechanical kit download');
 const bytes=await readFile(file);
 assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50);
 await rm(file);
}
async function checkBluetoothMonitor(){
 replayBluetooth=true;
 try{
   await call('Emulation.setDeviceMetricsOverride',{width:1280,height:844,deviceScaleFactor:1,mobile:false});
   await evaluate(`(async()=>{
     const $=id=>document.getElementById(id);
     $('bluetoothOpen').click();
     const failure=()=>new Error('Bluetooth replay setup failed: '+JSON.stringify({
       secure:isSecureContext,bluetooth:!!navigator.bluetooth,mode:$('gameInputSource').value,
       status:$('bluetoothStatus').textContent
     }));
     if(!isSecureContext || !navigator.bluetooth || $('gameInputSource').value!=='bluetooth')throw failure();
     // Await the same dynamic import as the change handler so loading errors
     // surface here instead of timing out on a disabled button.
     const entry=document.querySelector('script[type="module"][src]').src;
     const adapter=await import(new URL('./vendor/smartcube.js',entry));
     if(!adapter.replay)throw Error('Expected the replay adapter before Connect');
     const deadline=performance.now()+5000;
     while($('bluetoothConnect').disabled && performance.now()<deadline)
       await new Promise(resolve=>setTimeout(resolve,50));
     if($('bluetoothConnect').disabled)throw failure();
   })()`);
   console.log('PASS: Bluetooth replay adapter ready');
   await evaluate("document.getElementById('bluetoothConnect').click()");
   await waitFor(()=>evaluate("typeof window.replayCubeEvent==='function' && document.getElementById('bluetoothMonitorOpen').checkVisibility()"),'motion-capable Bluetooth notifications subscribed');
   await evaluate("document.getElementById('bluetoothMonitorOpen').click()");
   await waitFor(()=>evaluate("!document.getElementById('cubeCalibration').hidden"),'monitor permits on-board calibration');
   await evaluate(`(()=>{
     const panel=document.getElementById('bluetoothMonitor');
     panel.querySelector('details').open=true;
     replayCubeEvent({type:'GYRO',quaternion:{x:0,y:0,z:0,w:1}});
     for(const face of ['U','F','R'])for(const move of [face,face+"'"])replayCubeEvent({type:'MOVE',move});
     replayCubeEvent({type:'GYRO',quaternion:{x:0,y:0,z:0,w:1}});
   })()`);
   const point=await evaluate(`(()=>{
     for(const canvas of document.querySelectorAll('#gamePage canvas')){
       if(!canvas.checkVisibility())continue;
       const r=canvas.getBoundingClientRect();
       for(const fx of [.35,.55,.2,.7])for(const fy of [.4,.65,.25]){
         const x=r.left+r.width*fx,y=r.top+r.height*fy;
         if(r.width>60 && document.elementFromPoint(x,y)?.matches('#gamePage canvas') &&
           document.elementFromPoint(x+16,y+8)?.matches('#gamePage canvas'))return {x,y};
       }
     }
     throw Error('Calibration canvas missing: '+document.getElementById('cubeCalibrationStatus').textContent);
   })()`);
   await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,...point,clickCount:1});
   await call('Input.dispatchMouseEvent',{type:'mouseMoved',buttons:1,x:point.x+16,y:point.y+8});
   await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x:point.x+16,y:point.y+8,clickCount:1});
   await evaluate("if(document.getElementById('calibrationConfirm').disabled)throw Error(document.getElementById('cubeCalibrationStatus').textContent);document.getElementById('calibrationConfirm').click()");
   await waitFor(()=>evaluate("document.querySelector('#bluetoothMonitor [data-status]').textContent.includes('Game · calibrated')"),'live calibrated gyro monitor');
   await evaluate(`(()=>{
     const panel=document.getElementById('bluetoothMonitor');
     for(const box of panel.querySelectorAll('.gyro-layers input'))if(box.value!=='raw')box.click();
     window.beforeGyro=panel.querySelector('canvas').toDataURL();
     replayCubeEvent({type:'GYRO',quaternion:{x:0,y:.6,z:0,w:.8},velocity:{x:0,y:1,z:0}});
   })()`);
   await waitFor(()=>evaluate("document.querySelector('#bluetoothMonitor dd').textContent.includes('y 0.600') && document.querySelector('#bluetoothMonitor canvas').toDataURL()!==window.beforeGyro"),'raw gyro rotates its sphere and updates the reading');
   await call('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:1,mobile:true});
   const layout=await evaluate(`(async()=>{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const p=document.getElementById('bluetoothMonitor'),r=p.getBoundingClientRect();
     return {left:r.left,right:r.right,width:innerWidth,scroll:p.scrollWidth,client:p.clientWidth,
       overflowing:[...p.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>r.right).map(e=>e.tagName)};
   })()`);
   assert(layout.client>0 && layout.left>=0 && layout.right<=layout.width && layout.scroll<=layout.client+1,JSON.stringify(layout));
   await evaluate("replayCubeEvent({type:'DISCONNECT'})");
   await waitFor(()=>evaluate("document.getElementById('bluetoothMonitor').hidden && document.getElementById('bluetoothMonitorOpen').hidden && !window.replayCubeEvent"),'disconnect closes the monitor and drops the subscription');
   await evaluate("window.replayTurnsOnly=true;document.getElementById('bluetoothOpen').click()");
   await waitFor(()=>evaluate("!document.getElementById('bluetoothConnect').disabled"),'turn-only reconnect available');
   await evaluate("document.getElementById('bluetoothConnect').click()");
   await waitFor(()=>evaluate("typeof window.replayCubeEvent==='function' && !document.getElementById('bluetoothCalibrate').disabled"),'turn-only Bluetooth notifications subscribed');
   await evaluate(`(()=>{
     const $=id=>document.getElementById(id);
     if(!$('bluetoothSliceWindow').checkVisibility()||['bluetoothWideWindow','bluetoothMonitorOpen','bluetoothNeutralTolerance','bluetoothMac'].some(id=>$(id).checkVisibility()))
       throw Error('Turn-only settings must offer slices without motion or address fields');
     $('settingsClose').click();
   })()`);
   await waitFor(()=>evaluate("!document.getElementById('cubeCalibration').hidden"),'turn-only calibration starts');
   await evaluate(`(()=>{
     const $=id=>document.getElementById(id);
     for(const face of ['U','F','R'])for(const move of [face,face+"'"])replayCubeEvent({type:'MOVE',move});
     if(!$('cubeCalibration').hidden||$('bluetoothUfrReset').disabled||!$('bluetoothGyroReset').hidden)
       throw Error('Turn-only calibration did not finish after R undo');
     delete window.replayTurnsOnly;
     $('gameInputSource').value='manual';$('gameInputSource').dispatchEvent(new Event('change'));
   })()`);
 }finally{replayBluetooth=false;}
}
async function checkSettingsDrag(standalone=false){
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:844,deviceScaleFactor:1,mobile:false});
 const selector=standalone?'#settingsPanel .settings-content':'#settingsDialog';
 const handle=standalone?'.settings-heading':'.settings-title';
 await evaluate(standalone?"document.getElementById('settingsPanel').open=true":"document.getElementById('settingsOpen').click()");
 const rect=()=>evaluate(`(()=>{const panel=document.querySelector('${selector}'),r=panel.getBoundingClientRect(),h=panel.querySelector('${handle}').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,x:h.left+40,y:h.top+h.height/2};})()`);
 if(!standalone)assert.equal(await evaluate("getComputedStyle(document.getElementById('settingsDialog'),'::backdrop').backdropFilter"),'none');
 const before=await rect(),dx=before.left>50?-44:44;
 await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,x:before.x,y:before.y,clickCount:1});
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',buttons:1,x:before.x+dx,y:before.y});
 await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x:before.x+dx,y:before.y,clickCount:1});
 const after=await rect();
 assert(Math.abs(after.left-before.left-dx)<2,'Settings header moves the panel');
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await waitFor(()=>evaluate(`!document.querySelector('${selector}').hasAttribute('data-positioned')`),'settings returns to mobile layout');
 await evaluate(standalone?"document.getElementById('settingsPanel').open=false":"document.getElementById('settingsClose').click()");
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:844,deviceScaleFactor:1,mobile:false});
}
async function checkPaletteNavigation(rootExpression){
 assert(await evaluate(`(()=>{
   const root=${rootExpression};
   const require=(condition,message)=>{if(!condition)throw Error('Palette navigation: '+message);};
   require(root,'settings root is missing');
   const category=name=>[...root.querySelectorAll('.settings-sidebar button')].find(b=>b.textContent===name);
   const parent=category('Cube Appearances');
   require(parent?.checkVisibility(),'Cube Appearances category is not visible');
   require(category('Active (Game)') && !category('Active (Game)').checkVisibility(),'view categories must be collapsed before opening Cube Appearances');
   parent.click();
   for(const [id,title] of [['active','Active (Game)'],['reconstructed','Reconstructed pieces (Game)'],['stack','Stack (Game)'],['family','Family Explorer'],['familyOuter','Family Explorer outer cubes'],['start','Start Cube (2 Packing)'],['target','Target Cube (2 Packing)']]){
     const button=category(title);require(button?.checkVisibility(),title+' category is not visible');button.click();
     const select=root.querySelector('#viewAppearance'+id+'-palettePreset');
     const field=name=>root.querySelector('#viewAppearance'+id+'-'+name);
     const shaderLabel=field('effect')?.labels[0]?.textContent;
     require(shaderLabel==='Shader preset',title+' expected shader label "Shader preset", got '+JSON.stringify(shaderLabel));
     require(!field('opacityWhole').checkVisibility(),title+' model opacity belongs in Transparency');
     const sub=[...root.querySelectorAll('.settings-sidebar button')].find(b=>b.title==='Cube Appearances / '+title+' / Transparency');
     require(sub?.checkVisibility(),title+' Transparency page');sub.click();
     require(['Whole','Fragments','Extras'].every(k=>field('opacity'+k).checkVisibility()),title+' three opacity controls');
     button.click();
     require(select?.checkVisibility(),title+' palette selector is not visible');
     require([...select.options].some(o=>o.value==='standard'),title+' lacks the Standard Tetris option');
   }
   const select=root.querySelector('#viewAppearancetarget-palettePreset');
   select.value='sega-tetris';select.dispatchEvent(new Event('change',{bubbles:true}));
   require(select.value==='sega-tetris','selected preset was not retained');
   require(JSON.parse(localStorage.getItem('stack-it-up.view-appearance')).views.target.palette[2]==='#26eeee','target preset was not saved');
   return true;
 })()`));
 console.log('PASS: Cube Appearances navigation, visible palette selectors for all seven appearance profiles and saved preset selection');
}
try{
 await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:profile},false);
 await call('Browser.getVersion');console.log('PASS: browser start and debugging pipe');
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});
 ({sessionId}=await call('Target.attachToTarget',{targetId,flatten:true}));
 await call('Runtime.enable');
 await call('Page.navigate',{url:base+'/#game'});
 await waitFor(()=>evaluate("document.querySelector('#control')?.width>0 && document.querySelector('#engineStatus')?.textContent==='Ready'"),'game startup');
 await waitFor(()=>evaluate("document.querySelector('#qrOpen img')?.naturalWidth>0 && document.querySelector('#startupScreen img')?.naturalWidth>0"),'cube logo on startup and in the header');
 // Fresh profiles first open the new-game dialog. Complete that user flow
 // before opening Settings; both dialogs share the navigation owner.
 await waitFor(()=>evaluate("document.querySelector('#startupScreen').hidden && document.querySelector('#setupDialog').open"),'initial game setup ready');
 await evaluate("document.querySelector('#setupStart').click()");
 await evaluate("document.querySelector('#freeTab').click()");
 assert(await evaluate(`(()=>{
   const $=id=>document.getElementById(id);
   const queue=()=>[...$('freeQueue').querySelectorAll('small')].map(e=>e.previousElementSibling.title);
   const before=queue(),first=$('freeTarget').title;
   $('freeHoldPiece').click();
   if(before.length!==5 || $('freeHeldShape').title!==first || !$('freeHoldPiece').disabled || $('freeTarget').title!==before[0])return false;
   $('freeTurns').firstElementChild.click();
   $('freePlace').click();
   if ($('freeCount').textContent!=='1' || $('freeHoldPiece').disabled)return false;
   const after=queue(),previous=$('freeTarget').title;
   $('freeHoldPiece').click();
   if($('freeTarget').title!==first || $('freeHeldShape').title!==previous || String(queue())!==String(after))return false;
   $('settingsOpen').click();
   $('navgameRules').click();
   $('settingsDialog').querySelector('[data-settings-target="freeSettings"]').click();
   const ownSettings=$('settingsDialog').open && $('freeGravity').value==='off' && $('freeFullFace').checked && !$('freeRingSlice').checked && $('freePool9').checked && !$('gravityEnabled').checkVisibility();
   $('settingsClose').click();
   $('freeSplit').click();
   $('freeMapToggle').click();
   const maps=$('freeLayers').children.length===9;
   $('freeMapToggle').click();
   $('freeSplit').click();
   $('gameTab').click();
   $('freeTab').click();
   const retained=$('freeCount').textContent==='1' && $('freeBoard').getContext('webgl2') && $('freeStack').getContext('webgl2');
   $('gameTab').click();
   return Boolean(ownSettings && maps && retained);
 })()`));
 console.log('PASS: Free Placement manual lock, layer views, settings and mode switching.');
 await waitFor(()=>evaluate("!document.querySelector('#setupDialog').open && !document.querySelector('#new').disabled"),'initial game setup complete');
 await checkBluetoothMonitor();
 await checkSettingsDrag();
 await checkPrintDownload('stack-it-up');
 await evaluate("document.getElementById('freeTab').click()");
 await checkPrintDownload('free-placement');
 await evaluate("document.getElementById('gameTab').click()");
 assert(await evaluate(`(()=>{
   const $=id=>document.getElementById(id);
   const live=['chooseNext','poolPiece1','gravityEnabled'];
   const before=live.map(id=>$(id).checked);
   $('new').click();
   for(const id of live)$('setup-'+id).click();
   $('setupCancel').click();
   $('new').click();
   const restored=live.every((id,i)=>$(id).checked===before[i] && $('setup-'+id).checked===before[i]);
   $('setupCancel').click();
   const pool=$('poolPiece1');
   pool.click();
   const choice=JSON.parse(localStorage.getItem('stack-it-up.next-game-pool')).values.poolPiece1;
   pool.checked=before[1];
   $('new').click();
   const fromStore=$('setup-poolPiece1').checked===choice;
   $('setupCancel').click();
   pool.dispatchEvent(new Event('change',{bubbles:true}));
   return restored && choice!==before[1] && fromStore;
 })()`),'cancelling a New Game draft preserves live rules and queue choices');
 for(const [width,height] of [[320,640],[360,740],[390,844],[430,900],[640,320],[844,390],[768,1024],[1280,720]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<900});
   for(const page of ['free','game']){
     assert(await evaluate(`(async()=>{
       document.getElementById('${page}Tab').click();
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
       const stage=document.querySelector('#${page}Page .views');
       const box=selector=>stage.querySelector(selector).getBoundingClientRect();
       const board=box('.control-viewport'),tools=box('.stage-tools'),hud=box('.piece-hud');
       const docked=${height<=390 || width===1280};
       if(stage.classList.contains('docked')!==docked || board.height<90 || board.width<125 ||
          tools.height<30 || tools.bottom>innerHeight+1 || hud.right>innerWidth+1 ||
          (docked ? board.right>Math.min(hud.left,tools.left)+1 :
             board.top<hud.bottom-1 || board.bottom>tools.top+1))
         throw Error('Board overlaps controls '+JSON.stringify({board,tools,hud,innerWidth,innerHeight}));
       return true;
     })()`),page+' board and tools at '+width+' × '+height);
   }
 }
 await evaluate("document.getElementById('freeTab').click(); document.getElementById('freeMapToggle').click()");
 for (const width of [320,390,1280]) {
   await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<600});
   const measure=async id=>evaluate(`(async()=>{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const net=document.getElementById('${id}');
     const cells=[...net.children].map(el=>Math.round(el.getBoundingClientRect().left));
     return [new Set(cells).size,getComputedStyle(net).getPropertyValue('--face-map-size')];
   })()`);
   const checkHud=page=>evaluate(`(async()=>{
     await document.fonts.ready;
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const hud=document.querySelector('#${page} .piece-hud');
     const box=selector=>hud.querySelector(selector).getBoundingClientRect();
     const current=box('.current-piece'),hold=box('.hold-pocket'),queue=box('.upcoming'),score=box('.score-hud');
     const fits=Math.abs(current.top-queue.top)<2 && hold.right<=queue.left && queue.right<=score.left && score.right<=innerWidth
       && Math.abs(score.top-queue.top)<2;
     if(!fits || (hud.querySelector('#freePlace') && box('#freePlace').top<Math.max(current.bottom,hold.bottom,queue.bottom,score.bottom)))
       throw Error('HUD layout at ${width}px on ${page}: '+JSON.stringify({current,hold,queue,score,place:hud.querySelector('#freePlace') && box('#freePlace'),innerWidth}));
     const free='${page}'==='freePage';
     const toggle=hud.querySelector('[aria-controls~="'+(free?'freeTools':'gameTools')+'"]');
     const tools=document.querySelector('#${page} .stage-tools');
     const visible=()=>[...tools.querySelectorAll('button')].filter(b=>b.checkVisibility()).map(b=>b.id).join(',');
     const full=visible(),before=tools.offsetHeight;
     const rect=toggle.getBoundingClientRect();
     if(rect.right>innerWidth || rect.left<0 || (free && rect.left<box('#freePlace').right))
       throw Error('HUD switch does not fit at ${width}px on ${page}');
     toggle.click();
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     if(visible()!==(free?'freeDragMode':'openHowToPlay,turnWidth,stageUndo') ||
        toggle.getAttribute('aria-expanded')!=='false' || tools.offsetHeight>before)
       throw Error('Compact HUD controls at ${width}px on ${page}: '+visible());
     toggle.click();
     if(visible()!==full || toggle.getAttribute('aria-expanded')!=='true')
       throw Error('Could not restore full HUD on ${page}');
     return true;
   })()`);
   assert(await checkHud('freePage'),'Free Placement HUD layout at '+width);
   const free=await measure('freeLayers');
   await evaluate("document.getElementById('gameTab').click()");
   assert.deepEqual(free,await measure('stageNet'));
   assert(await checkHud('gamePage'),'Stack It Up HUD layout at '+width);
   assert(free[0]>1,'Free Placement facemaps must wrap into multiple columns at '+width);
   await evaluate("document.getElementById('freeTab').click()");
 }
 await evaluate("document.getElementById('freeMapToggle').click(); document.getElementById('gameTab').click()");
 for (const width of [320, 390, 621, 1280]) {
   await call('Emulation.setDeviceMetricsOverride', {width, height:844, deviceScaleFactor:1, mobile:width < 621});
   assert(await evaluate(`(() => {
     const rects = ['#qrOpen', '.brand span', '#screenSelect', '#settingsOpen', '#bluetoothOpen', '#resetGraphics']
       .map(selector => document.querySelector(selector).getBoundingClientRect());
     const center = rect => rect.top + rect.height / 2;
     return rects.every((rect, i) => rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth
       && Math.abs(center(rect) - center(rects[0])) <= 1 && (!i || rect.left >= rects[i - 1].right));
   })()`), `Shared header must fit on one row at ${width}px`);
   await evaluate(`(async () => {
     const button = document.getElementById('toggleFacemaps');
     const split = document.getElementById('viewMode');
     const previousLabel = split.textContent;
     button.click();
     await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
     const panel = document.getElementById('stageFaceMapPanel');
     const bounds = panel.getBoundingClientRect();
     const toolbar = document.querySelector('.stage-tools').getBoundingClientRect();
     if (button.getAttribute('aria-pressed') !== 'true' || !panel.checkVisibility() ||
         panel.clientHeight <= 0 || panel.scrollWidth > panel.clientWidth + 1 ||
         (bounds.bottom > toolbar.top + 1 && bounds.right > toolbar.left + 1))
       throw Error('Facemaps overflow or overlap controls at ' + innerWidth);
     const grids = [...panel.querySelectorAll('.face-grid')];
     if (grids.length !== 9 || grids.some(grid => {
       const rect = grid.getBoundingClientRect();
       return rect.left < bounds.left - 1 || rect.right > bounds.right + 1 || rect.width <= 0;
     })) throw Error('Face grids exceed the map panel at ' + innerWidth);
     const cell = grids[0].querySelector('i');
     for (const boundary of [25,75,100,0]) {
       cell.style.setProperty('--map-boundary', boundary+'%');
       const [oldLayer,newLayer] = [...cell.children].map(layer=>getComputedStyle(layer).clipPath);
       if (oldLayer !== 'inset(0px 0px '+(100-boundary)+'%)' ||
           newLayer !== 'inset('+boundary+'% 0px 0px)') throw Error('Unexpected sticker clips: '+oldLayer+' / '+newLayer);
     }
     cell.style.removeProperty('--map-boundary');
     button.click();
     if (button.getAttribute('aria-pressed') !== 'false' || split.textContent !== previousLabel ||
         document.getElementById('stageFaceMap').checked) throw Error('Facemaps toggle did not restore the layout');
   })()`);

 }
 await call('Emulation.clearDeviceMetricsOverride');
 await evaluate("document.querySelector('#settingsOpen').click()");
 assert(await evaluate("document.querySelector('#settingsDialog').open && !document.querySelector('#setupDialog').open"));
 await checkPaletteNavigation("document.querySelector('#settingsDialog')");
 assert(await evaluate(`(() => {
   const select=document.getElementById('viewAppearanceactive-palettePreset');
   select.value='sega-tetris';select.dispatchEvent(new Event('change',{bubbles:true}));
   const palette=JSON.parse(localStorage.getItem('stack-it-up.view-appearance')).views.active.palette;
   const color=document.createElement('span');
   return [...document.querySelectorAll('#queue .queue-item')].every(item=>{
     const id='OTLJSZBDF'.indexOf(item.querySelector('small').textContent);
     color.style.color=palette[id+1];
     return id>=0 && item.querySelector('.shape').style.color===color.style.color;
   });
 })()`), 'Queue previews must immediately follow Active (Game) palette changes');

 await call('Emulation.setDeviceMetricsOverride',{width:320,height:680,deviceScaleFactor:1,mobile:true});
 assert(await evaluate(`(()=>{
   const dialog=document.getElementById('settingsDialog');
   const search=dialog.querySelector('.settings-search input');
   search.value='interface theme';search.dispatchEvent(new Event('input'));
   const selectors=[...dialog.querySelectorAll('.settings-search-result select')].filter(el=>el.checkVisibility());
   if(selectors.length!==1 || selectors[0].id!=='uiTheme')return false;
   selectors[0].closest('.settings-search-result').querySelector('.settings-result-link').click();
   if(document.activeElement!==selectors[0])return false;
   document.getElementById('settingsClose').click();document.getElementById('settingsOpen').click();
   const rect=selectors[0].getBoundingClientRect();
   return selectors[0].checkVisibility() && rect.left>=0 && rect.right<=innerWidth;
 })()`),'one searchable interface theme, keyboard focus and route restoration at 320 px');
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert(await evaluate(`(async()=>{
   const root=document.querySelector('#settingsDialog');
   document.querySelector('#settingsClose').click();document.querySelector('#bluetoothOpen').click();
   const source=document.querySelector('#gameInputSource');
   if(source.value!=='bluetooth'||!root.open||!source.checkVisibility()||!['bluetoothConnect','bluetoothDisconnect','bluetoothCalibrate','bluetoothShowAll'].every(id=>document.getElementById(id).checkVisibility()))throw Error('Bluetooth shortcut must show the Input page and connection controls');
   const slider=document.querySelector('#bluetoothNeutralTolerance');
   if(slider.checkVisibility()||document.querySelector('#bluetoothMac').checkVisibility())throw Error('Unexpected gyro or address options before connection');
   // The replay module is cached for this document. Reconnect to test live controls.
   document.querySelector('#bluetoothConnect').click();
   const deadline=performance.now()+5000;
   while(!slider.checkVisibility() && performance.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
   if(!slider.checkVisibility())throw Error('Neutral correction slider hidden for motion cube on mobile');
   const original=slider.value;
   slider.value='17';slider.dispatchEvent(new Event('input'));
   if(document.querySelector('#bluetoothNeutralToleranceValue').textContent!=='17 degrees')throw Error('Neutral correction label did not update');
   if(JSON.parse(localStorage.getItem('stack-it-up.controls')).values.bluetoothNeutralTolerance!==17)throw Error('Neutral correction was not saved');
   slider.value=original;slider.dispatchEvent(new Event('input'));
   for(const [id,value,suffix] of [['bluetoothNeutralDelay',375,' ms'],['bluetoothNeutralSpeed',20,'x'],['bluetoothGyroTightness',6,'x'],['bluetoothNeutralCutoff',18,' degrees/s'],['bluetoothGyroResponse',10,' ms'],['bluetoothGyroResponse',500,' ms'],['bluetoothGyroSpeed',240,' degrees/s'],['bluetoothGyroAcceleration',1500,' degrees/s²']]){
     const control=document.getElementById(id),saved=control.value;
     if(!control.checkVisibility())throw Error(id+' hidden on mobile');
     control.value=String(value);control.dispatchEvent(new Event('input'));
     if(document.getElementById(id+'Value').textContent!==String(value)+suffix)throw Error(id+' label not updated');
     if(JSON.parse(localStorage.getItem('stack-it-up.controls')).values[id]!==value)throw Error(id+' not saved');
     control.value=saved;control.dispatchEvent(new Event('input'));
   }

   source.value='manual';source.dispatchEvent(new Event('change'));
   document.querySelector('#settingsClose').click();document.querySelector('#settingsOpen').click();
   const search=root.querySelector('.settings-search input');search.value='turnAnimationSpeed';search.dispatchEvent(new Event('input'));
   root.querySelector('#turnAnimationSpeed').closest('.settings-search-result').querySelector('.settings-result-link').click();
   const speed=document.querySelector('#turnAnimationSpeed'),animations=document.querySelector('#animations');
   if(!speed.checkVisibility()||!animations.checkVisibility())throw Error('Turn animation controls hidden on mobile');

   const originalSpeed=speed.value;
   speed.value='2.5';speed.dispatchEvent(new Event('input'));
   if(document.querySelector('#turnAnimationSpeedValue').textContent!=='2.5x')throw Error('Turn speed label did not update');
   if(JSON.parse(localStorage.getItem('stack-it-up.controls')).values.turnAnimationSpeed!==2.5)throw Error('Turn speed not saved');
   document.querySelector('#turnAnimationReset').click();
   if(speed.value!==originalSpeed)throw Error('Turn speed reset did not restore authored default');
   return true;
 })()`));
 await call('Emulation.clearDeviceMetricsOverride');
 console.log('PASS: mobile neutral gyro slider visibility, live value and persistence');

 assert(await evaluate(`(async()=>{
   const source=document.querySelector('#gameInputSource');
   if(source.value!=='manual')return false;
   source.value='bluetooth';source.dispatchEvent(new Event('change'));
   const entry=document.querySelector('script[type="module"][src]').src;
   // The replay adapter is cached by URL for this document's lifetime.
   const library=await import(new URL('./vendor/smartcube.js?production',entry));
   if(library.replay || typeof library.connectSmartCube!=='function'||document.querySelector('#bluetoothOptions').hidden)return false;
   source.value='manual';source.dispatchEvent(new Event('change'));
   return document.querySelector('#bluetoothOptions').hidden && document.querySelector('#bluetoothConnect').disabled;
 })()`));
 await evaluate("document.querySelector('#settingsClose').click()");
 await evaluate("window.__canvas=document.querySelector('#control');window.__lost=0;window.__restored=0;__canvas.addEventListener('webglcontextlost',()=>__lost++);__canvas.addEventListener('webglcontextrestored',()=>__restored++);window.__ext=__canvas.getContext('webgl2').getExtension('WEBGL_lose_context');if(!__ext)throw Error('No context-loss extension');__ext.loseContext()");
 await waitFor(()=>evaluate('window.__lost===1'),'context lost');await evaluate('__ext.restoreContext()');
 await waitFor(()=>evaluate('window.__restored===1'),'context restored');
 await evaluate(`(()=>{
   document.getElementById('settingsOpen').click();
   const dialog=document.getElementById('settingsDialog');
   const search=dialog.querySelector('.settings-search input');search.value='turn duration';search.dispatchEvent(new Event('input'));
   const speed=dialog.querySelector('#familyDemoSpeed');
   if(!speed.checkVisibility()||document.querySelector('#explorer').shadowRoot)throw Error('Demo preferences should be available before mounting Explorer');
   const spin=dialog.querySelector('#familyDemoSpin');
   const previousSpin=spin.value, published=speed.value;
   speed.value=published==='770'?'780':'770';
   speed.dispatchEvent(new Event('input',{bubbles:true}));
   speed.focus();
   speed.dispatchEvent(new KeyboardEvent('keydown',{key:'Backspace',altKey:true,bubbles:true}));
   if(speed.value!==published || spin.value!==previousSpin || document.activeElement!==speed)throw Error('Scoped keyboard reset changed a sibling or lost focus');
 })()`);
 await waitFor(()=>evaluate("document.getElementById('familyDemoSpeed')?.checkVisibility()"),'demo controls load from game settings search');
 await evaluate(`(()=>{
   const back=()=>!window.dispatchEvent(new Event('stack-it-up:back',{cancelable:true}));
   const settings=document.getElementById('settingsDialog');
   if(!back()||!settings.open||settings.querySelector('.settings-search input').value)
     throw Error('First Back should clear the search and leave settings open');
   for(let i=0;i<12&&settings.open;i++)if(!back())throw Error('Back left a settings page open');
   if(settings.open||back())throw Error('Back should return control to Android at the board');
 })()`);
 console.log('PASS: Back clears search, closes settings and yields to the host.');
 await evaluate("document.querySelector('#explorerTab').click()");
 await waitFor(()=>evaluate("!!document.querySelector('#explorer').shadowRoot?.querySelector('#familyExploreCube canvas')"),'explorer startup');
 await evaluate("document.querySelector('#explorer').explorerReady");
 assert.deepEqual(await evaluate(`[...document.querySelector('#explorer').shadowRoot
   .querySelector('#familyExploreCube .packing-actions').children].slice(0,2).map(button => button.id)`),
   ['familyLockShapes','familyLockColors']);

 await waitFor(()=>evaluate("document.querySelector('#explorer').shadowRoot.querySelector('#familyExploreCube canvas')?.dataset.geometrySource==='worker' && document.querySelector('#explorer').shadowRoot.querySelector('#familyExploreCube canvas').getAttribute('aria-busy')==='false'"),'worker geometry ready');
 await checkPrintDownload('family-explorer');
 await evaluate("document.getElementById('solverTab').onclick()");
 await checkPrintDownload('solver-start');
 await evaluate("(()=>{const select=document.querySelector('#explorer').shadowRoot.getElementById('navigationTarget');select.value='target';return select.onchange();})()");
 await checkPrintDownload('solver-target');
 await evaluate("document.getElementById('explorerTab').onclick()");
 const familyRoot = "document.querySelector('#explorer').shadowRoot";
 assert(await evaluate(`(async()=>{
   const host=document.getElementById('explorer'),cube=host.physicalTurnTarget('explorer');
   const cells=cube.cells,mesh=cube.geometry.base;
   for(let i=0;i<3;i++){
     document.getElementById('settingsOpen').click();
     const search=document.querySelector('#settingsDialog .settings-search input');
     search.value='opacity';search.dispatchEvent(new Event('input'));
     document.getElementById('settingsClose').click();
   }
   await cube.geometry.ready();
   return !host.shadowRoot.getElementById('settingsPanel') && cells===cube.cells && mesh===cube.geometry.base;
 })()`),'search and repeated opening preserve Explorer cells and geometry');

 for(const [width,height] of [[320,640],[360,740],[390,844]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
   assert(await evaluate(`(()=>{
     const root=${familyRoot}, box=selector=>root.querySelector(selector).getBoundingClientRect();
     const picker=root.querySelector('#packingPicker > summary');
     const status=box('#familyExploreProgress'),canvas=box('#familyExploreCube > .packing-canvas');
     const tools=box('#familyViewportControls'),turns=box('#familyViewportControls .packing-move-status');
     return picker.scrollWidth<=picker.clientWidth+1 && picker.getBoundingClientRect().right<=status.left+1 &&
       status.right<=innerWidth && canvas.height>100 && canvas.bottom<=tools.top+1 &&
       turns.right<=box('.family-tools-toggle').left+1 && tools.bottom<=innerHeight+1;
   })()`),'Explorer picker text, cube and controls fit at '+width);
 }

 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:844,deviceScaleFactor:1,mobile:false});
 for(const width of [390,1280]){
   await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<600});
   assert(await evaluate(`(()=>{
     const root=${familyRoot},rect=id=>root.getElementById(id).getBoundingClientRect();
     const nav=rect('packingNavigation'),picker=rect('packingPicker'),info=rect('familyExploreProgress');
     const toggle=root.querySelector('.family-tools-toggle'),tools=root.querySelector('#familyViewportControls');
     toggle.click();const hidden=!tools.checkVisibility();toggle.click();
     return hidden && tools.checkVisibility() && nav.right<=picker.left+1 && picker.right<=info.left+1 &&
       Math.max(nav.top,picker.top,info.top)<Math.min(nav.bottom,picker.bottom,info.bottom) && info.right<=innerWidth;
   })()`),'Family Explorer HUD layout at '+width);
   await evaluate(`(async()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,view=host.physicalTurnTarget('explorer');
   document.getElementById('settingsOpen').click();
   const slider=document.getElementById('viewAppearancefamily-explodeSpacing');
   const settings=slider.getRootNode();
   const grids=settings.getElementById('viewAppearancefamilyOuter-explodeOuterGrids');
   const menus=settings.getElementById('viewAppearancefamilyOuter-explodeMenus');
   if(!grids||!menus||settings.getElementById('viewAppearancefamily-explodeMenus')||settings.getElementById('viewAppearancefamily-explodeOuterGrids'))
     throw Error('Only outer appearance should own the two outer switches');
   const hint=menus.labels[0].querySelector('.setting-hint'),checked=menus.checked;
   hint.click();
   const tip=settings.querySelector('.setting-tooltip');
   if(!tip?.textContent.includes('SID 1007')||!tip.textContent.includes('familyOuter.explodeMenus')||menus.checked!==checked)
     throw Error('Opening the setting ID must leave the switch unchanged');
   hint.click();
   if(tip.isConnected)throw Error('Second tap should dismiss the ID');
   document.getElementById('settingsClose').click();
   const initial=slider.value;
   root.getElementById('familyExplode').click();await view.geometry.ready();
   const wire=settings.getElementById('viewAppearancefamily-wireWhole');
   const pixels=()=>{
     view.draw();
     const gl=view.gl,data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
     gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);
     return data;
   };
   const selectShader=(key,value)=>{
     const control=settings.getElementById('viewAppearancefamily-'+key);
     control.value=value;control.dispatchEvent(new Event('change'));
   };
   const previousShader=settings.getElementById('viewAppearancefamily-effect').value;
   selectShader('effect','jelly');await view.geometry.ready();
   const normal=pixels();
   selectShader('surfaceShader','crystal');
   const crystal=pixels();
   selectShader('illustrationShader','hologram');
   const combinedShaders=pixels();
   selectShader('screenShader','ascii');
   const printed=pixels();
   const changedPixels=(a,b)=>a.some((channel,i)=>Math.abs(channel-b[i])>12);
   if(!changedPixels(normal,crystal)||!changedPixels(crystal,combinedShaders)||!changedPixels(combinedShaders,printed))
     throw Error('Crystal, Hologram and ASCII must each contribute to a layered Explorer view');
   if(settings.getElementById('viewAppearancefamily-effect').value!=='custom')throw Error('Missing custom shader selection');
   const gallery=settings.getElementById('viewAppearancefamily-gallery');
   const chooseTile=(category,value)=>{
     selectShader('galleryCategory',category);
     const tile=gallery.querySelector('.shader-choices button[value="'+value+'"]');
     if(!tile)throw Error('Missing Family Explorer gallery tile "'+value+'" in "'+category+'" at '+innerWidth+'px');
     tile.click();
   };
   chooseTile('effect','arcade');
   const arcadeFrame=pixels();
   chooseTile('surfaceShader','wood');
   if(settings.getElementById('viewAppearancefamily-screenShader').value!=='crt' ||
      settings.getElementById('viewAppearancefamily-colorProcessing').value!=='ega' ||
      !changedPixels(arcadeFrame,pixels()))throw Error('Gallery stage change lost the recipe or failed to draw');
   selectShader('effect',previousShader);
   const plain=pixels();
   wire.click();await view.geometry.ready();
   const lined=pixels();
   if(!lined.some((value,i)=>Math.abs(value-plain[i])>12))throw Error('Whole-piece wireframes did not change rendered pixels');
   const adjust=(name,value)=>{
     const control=settings.getElementById('viewAppearancefamily-'+name);
     control.value=value;control.dispatchEvent(new Event('input'));
   };
   adjust('opacityWhole',0);
   const edges=pixels();
   if(!edges.some((value,i)=>Math.abs(value-lined[i])>12))throw Error('Model opacity did not hide the fill');
   adjust('wireOpacityWhole',0);
   const invisible=pixels();
   if(!edges.some((value,i)=>Math.abs(value-invisible[i])>12))throw Error('Zero model opacity must preserve the wireframe');
   adjust('wireOpacityWhole',85);adjust('opacityWhole',100);
   const outline=settings.getElementById('viewAppearancefamily-outlineWhole');
   const whole=settings.getElementById('viewAppearancefamily-wireMergeWhole');
   const same=settings.getElementById('viewAppearancefamily-wireMergeSet');
   const across=settings.getElementById('viewAppearancefamily-wireMergeAcross');
   const layers=settings.getElementById('viewAppearancefamily-wireMergeLayers');
   const color=settings.getElementById('viewAppearancefamily-outlineColor'),oldColor=color.value;
   color.value='#ff00ff';color.dispatchEvent(new Event('change'));
   const ink=()=>{
     const data=pixels();let count=0;
     for(let i=0;i<data.length;i+=4)if(data[i]>180 && data[i+1]<65 && data[i+2]>180)count++;
     return count;
   };
   wire.click();outline.click();
   adjust('opacityWhole',0);
   if(whole.checked || same.checked || across.checked || !across.disabled || layers.checked || layers.disabled)throw Error('Outline merging must default to off');
   const shader=settings.getElementById('viewAppearancefamily-effect'),originalShader=shader.value;
   const setShader=value=>{shader.value=value;shader.dispatchEvent(new Event('change'));};
   setShader('matte');
   for(const layer of ['outline','wire']){
     if(layer==='wire'){outline.click();wire.click();}
     const follows=settings.getElementById('viewAppearancefamily-'+layer+'FollowShader');
     const flat=pixels();follows.click();
     const shaded=pixels();follows.click();
     if(!shaded.some((v,i)=>Math.abs(v-flat[i])>3))throw Error(layer+' must respond to the model shader');
   }
   wire.click();outline.click();setShader(originalShader);
   const individual=ink();
   const fragments=[];
   view.explode.draw(fragments,view.canvas.getBoundingClientRect());
   const satellites=fragments.filter(p=>p.offset && p.id==='packing');
   if(satellites.some(p=>p.appearanceId!=='familyOuter'))throw Error('Outer surfaces must always own their appearance');
   if(new Set(satellites.map(p=>p.outlineLayer)).size!==6)throw Error('Each outer cube needs its own outline layer');
   if(!satellites.length || !satellites.every(p=>fragments.some(c=>c.outlineOnly && c.wireCell===p.wireCell && !c.offset) || p.lightingClass==='Solids'))
     throw Error('Center outlines must use the cell-clipped satellite surfaces');
   whole.click();
   const wholeInk=ink();
   whole.click();
   same.click();
   const perSet=ink();
   across.click();
   const combined=ink();
   if(!(wholeInk===perSet && individual>perSet && perSet>combined && combined>0))throw Error('Each merge level must remove interior contours');
   same.click();
   if(across.checked || !across.disabled || ink()!==individual)throw Error('Disabling set merging must restore individual outlines');
   if(!ink())throw Error('Zero-opacity models need visible independent outlines');
   adjust('opacityWhole',45);
   const translucent=pixels();
   adjust('opacityWhole',100);
   const opaque=pixels();
   if(!ink() || !opaque.some((v,i)=>Math.abs(v-translucent[i])>12))throw Error('Outlined pieces must support partial and opaque surfaces');
   wire.click();
   const both=pixels();
   if(!both.some((v,i)=>Math.abs(v-opaque[i])>12))throw Error('Wireframes and silhouettes must coexist');
   wire.click();outline.click();color.value=oldColor;color.dispatchEvent(new Event('change'));
   await view.geometry.ready();
   for(const control of [grids,menus,grids,menus]){
     control.click();view.draw();
     const packets=[];
     view.explode.draw(packets,view.canvas.getBoundingClientRect());
     if(packets.filter(p=>p.id==='grid').length!==(grids.checked?6:0) ||
        [...root.querySelectorAll('.explode-menu')].some(panel=>panel.checkVisibility()!==menus.checked))
       throw Error('Exploded visibility controls must work independently');
   }
   for(const spacing of [3,8,Number(initial)]){
     slider.value=spacing;slider.dispatchEvent(new Event('input',{bubbles:true}));view.draw();
     const rect=view.canvas.getBoundingClientRect(),extents=[0,0];
     for(const normal of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
       for(const x of [-1.5,1.5])for(const y of [-1.5,1.5])for(const z of [-1.5,1.5]){
         const point=[x,y,z].map((v,i)=>(v+normal[i]*spacing)*view.dragScale);
         const projected=view.project(point);
         for(let i=0;i<2;i++)extents[i]=Math.max(extents[i],Math.abs(projected[i])*view.unit);
       }
     }
     const fill=Math.max(2*extents[0]/rect.width,2*extents[1]/rect.height)/view.zoomScale;
     if(fill<0.90||fill>1.001)throw Error('Exploded scene fit at spacing '+spacing+': '+fill);
   }
   root.getElementById('familyExplode').click();await view.geometry.ready();
   wire.click();outline.click();
   const regular=pixels();
   adjust('opacityWhole',0);
   const hiddenWhole=pixels();
   if(!regular.some((value,i)=>Math.abs(value-hiddenWhole[i])>12))throw Error('Assembled whole outlines must respond to whole-piece opacity');
   adjust('opacityWhole',100);outline.click();wire.click();
 })()`);
 }
 const ceilingPoint=await evaluate(`(async()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,cube=host.physicalTurnTarget('explorer');
   root.getElementById('familyExplode').click();
   await cube.geometry.ready();
   cube.draw();
   const layer=root.querySelector('.explode-layer'),menu=layer.querySelector('.explode-menu'),tab=menu.querySelector('button');
   // Exercise the upper edge of the viewport, below the packing navigation.
   const style=document.createElement('style');
   style.id='ceiling-test-position';
   style.textContent='.explode-menu:first-of-type {left:10px!important;top:0!important}';
   root.append(style);
   const rect=tab.getBoundingClientRect();
   const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
   const hit=root.elementFromPoint(x,y);
   if(hit!==tab)throw Error('Ceiling menu blocked by '+hit?.outerHTML.slice(0,90));
   return {x,y,expanded:tab.getAttribute('aria-expanded')};
 })()`);
 for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:ceilingPoint.x,y:ceilingPoint.y,button:'left',clickCount:1});
 assert.notEqual(await evaluate(`${familyRoot}.querySelector('.explode-menu button').getAttribute('aria-expanded')`),ceilingPoint.expanded);
 await evaluate(`(async()=>{
   const root=${familyRoot};
   root.getElementById('ceiling-test-position').remove();
   root.getElementById('familyExplode').click();
   await document.querySelector('#explorer').physicalTurnTarget('explorer').geometry.ready();
 })()`);
 await call('Emulation.clearDeviceMetricsOverride');
 await evaluate(`document.querySelector('#explorer').shadowRoot.getElementById('familyFacemaps').click()`);
 await evaluate(`(()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,cube=host.physicalTurnTarget('explorer');
   root.getElementById('familyExplode').click();
   document.getElementById('settingsOpen').click();
   const settings=document;
   const speed=settings.getElementById('familyDemoSpeed'),spin=settings.getElementById('familyDemoSpin');
   if(Number(speed.min)>100||Number(speed.max)<2000||spin.min!=='0')throw Error('Demo slider range');
   speed.value='100';speed.dispatchEvent(new Event('input'));
   spin.value='12';spin.dispatchEvent(new Event('input'));
   document.getElementById('settingsClose').click();
   window.demoStartCamera=cube.orientation.slice();
   root.getElementById('familyDemo').click();
   if(!cube.demoPlaying || !cube.explode.enabled || root.getElementById('familyMapPanel').hidden)
     throw Error('Demo must run on the live cube with both overlays');
 })()`);
 await waitFor(()=>evaluate("document.querySelector('#explorer').physicalTurnTarget('explorer').history.length>0"),'demo commits a live turn');
 await evaluate(`(async()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,cube=host.physicalTurnTarget('explorer');
   if(cube.orientation.every((v,i)=>v===window.demoStartCamera[i]))throw Error('Demo camera did not rotate');
   if([1,4,7].some(i=>Math.abs(cube.orientation[i]-window.demoStartCamera[i])>1e-6))throw Error('Demo camera tilted during vertical spin');
   root.getElementById('familyDemo').click();
   const stopped=cube.cells;
   await new Promise(resolve=>setTimeout(resolve,650));
   if(cube.demoPlaying || cube.orbitOnly || cube.cells!==stopped)throw Error('Demo continued after Stop');
   await cube.geometry.ready();
   root.getElementById('familyDemo').click();
   if(!cube.demoPlaying)throw Error('Demo did not restart before pause');
   window.dispatchEvent(new Event('stack-it-up:pause'));
   const held=cube.cells;
   if(cube.isVisible()||cube.demoPlaying||host.physicalTurnTarget('explorer'))
     throw Error('Background Explorer still active');
   window.dispatchEvent(new Event('stack-it-up:resume'));
   await new Promise(resolve=>setTimeout(resolve,280));
   if(!cube.isVisible()||cube.demoPlaying||cube.cells!==held||host.physicalTurnTarget('explorer')!==cube)
     throw Error('Resuming should preserve the stopped cube and physical input target');
   root.getElementById('packingPicker').open=true;
   if(window.dispatchEvent(new Event('stack-it-up:back',{cancelable:true}))||root.getElementById('packingPicker').open)
     throw Error('Back should dismiss the embedded packing picker');
   cube.reset();
   root.getElementById('familyExplode').click();
   await cube.geometry.ready();
 })()`);
 assert(await evaluate(`(async()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,cube=host.physicalTurnTarget('explorer');
   const toggle=root.getElementById('familyExplode'), before=cube.cells;
   toggle.click();
   await new Promise(requestAnimationFrame);
   await cube.geometry.ready();
   cube.draw();
   if(!cube.grid.count)return false;
   const menus=root.querySelectorAll('.explode-menu'), commands=menus[0].querySelector('select');
   if(menus.length!==6||!commands.querySelector('option[value="finish"]')||cube.cells!==before)return false;
   commands.value='lock';commands.dispatchEvent(new Event('change'));
   if(!commands.textContent.includes('Unlock shape'))return false;
   commands.value='undo';commands.dispatchEvent(new Event('change'));
   const hit=cube.pickHit({clientX:cube.canvas.getBoundingClientRect().left+cube.canvas.clientWidth/2,
     clientY:cube.canvas.getBoundingClientRect().top+cube.canvas.clientHeight/2});
   if(!hit||!await cube.play(6)||cube.cells===before)return false;
   cube.undo();
   toggle.click();
   return cube.cells===before&&toggle.getAttribute('aria-pressed')==='false'&&root.getElementById('familyMapPanel').checkVisibility();
 })()`),'Explode shares turns and undo with the family cube and Facemaps');
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert(await evaluate(`(async()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,cube=host.physicalTurnTarget('explorer');
   await cube.geometry.ready();
   root.getElementById('familyExplode').click();
   await cube.geometry.ready();
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const canvas=cube.canvas.getBoundingClientRect(), maps=root.getElementById('familyMapPanel').getBoundingClientRect();
   const tab=root.querySelector('.explode-menu button');
   tab.click();
   const bounds=tab.getBoundingClientRect(), dialog=root.getElementById('explodeSets');
   const choices=[...dialog.querySelectorAll('.set-list button')];
   const ok=dialog.open && tab.nextElementSibling.hidden && choices.length===6 &&
     choices.every((button,i)=>{
       button.click();
       return button.textContent.startsWith('Set '+(i+1)) && button.getAttribute('aria-pressed')==='true' &&
         dialog.querySelector('.set-actions').textContent.includes('Play complete packing');
     }) && bounds.left>=canvas.left-1 && bounds.right<=canvas.right+1 && canvas.bottom<=maps.top+1;
   dialog.close();
   root.getElementById('familyExplode').click();
   return ok;
 })()`),'Explode menus stay inside the mobile cube viewport alongside Facemaps');
 await call('Emulation.setDeviceMetricsOverride',{width:640,height:320,deviceScaleFactor:1,mobile:true});
 assert(await evaluate(`(async()=>{
   const root=${familyRoot},toggle=root.getElementById('familyExplode');
   toggle.click();
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const dialog=root.getElementById('explodeSets');
   root.querySelector('[aria-controls="explodeSets"]').click();
   const box=selector=>dialog.querySelector(selector).getBoundingClientRect();
   const list=box('.set-list'), actions=box('.set-actions');
   const ok=dialog.open && list.right<=actions.left && list.bottom<=innerHeight &&
     actions.height>150 && actions.bottom<=innerHeight && dialog.scrollWidth<=dialog.clientWidth+1;
   dialog.close();
   toggle.click();
   return ok;
 })()`),'Landscape Explode keeps the six selectors beside a scrollable action list');
 for (const width of [320, 390, 1280]) {
   await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<600});
   assert(await evaluate(`(async()=>{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const root=${familyRoot}, panel=root.getElementById('familyMapPanel'), net=root.getElementById('familyNet');
     const rect=panel.getBoundingClientRect(), toolbar=root.querySelector('#familyExploreCube .packing-actions').getBoundingClientRect();
     const canvas=root.querySelector('#familyExploreCube > .packing-canvas').getBoundingClientRect();
     return getComputedStyle(net.querySelector('.face-grid')).outlineStyle==='solid' && net.querySelectorAll('.face-grid').length===9 && net.querySelectorAll('i').length===81 &&
       panel.checkVisibility() && panel.clientHeight>0 && panel.scrollWidth<=panel.clientWidth+1 &&
       (innerWidth>600 || (canvas.bottom<=rect.top+1 && rect.top-canvas.bottom<=8)) && rect.bottom<=toolbar.top+1;
   })()`), 'Family maps must wrap above controls at '+width);
 }
 await call('Emulation.clearDeviceMetricsOverride');
 assert(await evaluate(`(async()=>{
   const host=document.querySelector('#explorer'),root=host.shadowRoot,cube=host.physicalTurnTarget('explorer');
   const m=await import(new URL('ui/view-appearance.js', document.querySelector('script[type=module][src]').src));
   m.setViewAppearance('family','whole','solids');
   m.setViewAppearance('family','fragments','solids');
   m.setViewAppearance('family','extras','cubies');
   const net=root.getElementById('familyNet');
   const numbers = new Set([...net.querySelectorAll('.map-number')].map(layer=>layer.textContent));
   if(!['4','6','8','12','20'].every(n=>numbers.has(n)) || !net.querySelector('.map-extra') || !net.querySelector('.map-ball'))return false;
   cube.setState(cube.cells,{kind:'turn',move:0,t:.4});
   const partial=getComputedStyle(net.querySelector('i').lastElementChild).clipPath.includes('60%');
   cube.setState(cube.cells);
   m.setViewAppearance('family','extras','solids');
   return partial && !net.querySelector('.map-extra') && !!net.querySelector('.map-ball');
 })()`), 'Family maps follow actual solid identities, extras, and turn progress');
 await evaluate(`${familyRoot}.getElementById('familyFacemaps').click()`);

 await evaluate(`(async () => {
   const module = await import(new URL('ui/view-appearance.js', document.querySelector('script[type=module][src]').src));
   module.setViewAppearance('family','whole','cubies');
 })()`);
 for (const [id, assembly] of [['familyLockShapes','retained'],['familyLockColors','retained'],['familyLockShapes','whole'],['familyLockColors','cubies']]) {
   const button = `${familyRoot}.getElementById('${id}')`;
   await waitFor(()=>evaluate(`!${button}.disabled`), id+' available');
   const point = await evaluate(`(() => {
     const el = ${button}, bounds = el.getBoundingClientRect();
     const x = bounds.left + bounds.width / 2, y = bounds.top + bounds.height / 2;
     if (${familyRoot}.elementFromPoint(x,y) !== el) throw Error('Obstructed '+el.id);
     return {x,y};
   })()`);
   await call('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
   await call('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
   const view = "document.querySelector('#explorer').physicalTurnTarget('explorer')";
   await waitFor(()=>evaluate(`(${view}?.lockedAssembly || 'cubies') === '${assembly}' && !${view}?.geometry.pending`), id+' toggled');
   assert(await evaluate(`(() => {const a=${view}.geometry.base.assembly;return (a?.whole || a) === '${assembly}';})()`), 'Family worker geometry must honor '+assembly);
 }

 await evaluate("document.querySelector('#settingsOpen').click()");
 assert(await evaluate(`(() => {
   const dialog=document.getElementById('settingsDialog');
   const root=document.getElementById('explorer').shadowRoot;
   if(!dialog.open || dialog.querySelectorAll('.settings-search').length!==1 || root.querySelector('.settings-sidebar'))return false;
   const input=dialog.querySelector('.settings-search input');input.value='demo turn duration';
   input.dispatchEvent(new Event('input'));
   return dialog.querySelector('#familyDemoSpeed').checkVisibility() && !root.getElementById('familyDemoSpeed');
 })()`),'Explorer demo is searchable in the shared navigator');
 await evaluate("document.querySelector('#settingsClose').click();document.querySelector('#settingsOpen').click()");
 await checkPaletteNavigation("document.querySelector('#settingsDialog')");
 await evaluate("document.querySelector('#settingsClose').click()");
 console.log('PASS: one settings dialog, live explorer controls and retained choices on reopen');
 assert(await evaluate("document.querySelector('#gamePage').hidden && !document.querySelector('#explorerPage').hidden"));
 await evaluate(`(async()=>{
   const host=document.getElementById('explorer'),view=host.physicalTurnTarget('explorer');
   if(!view.explode.enabled)host.shadowRoot.getElementById('familyExplode').click();
   const select=document.getElementById('viewAppearancefamilyOuter-whole');
   select.value='solids';select.dispatchEvent(new Event('change'));
   if(!await view.geometry.ready())throw view.geometry.error;
   view.draw();
   const packets=[];
   view.explode.draw(packets,view.canvas.getBoundingClientRect());
   const outer=packets.filter(p=>p.appearanceId==='familyOuter');
   if(!outer.length || !outer.some(p=>p.lightingClass==='Solids') || outer.some(p=>!p.offset))
     throw Error('Outer appearance must produce independent satellite geometry');
   const entry=document.querySelector('script[type="module"][src]').src;
   const {renderPackets}=await import(new URL('./render/pipeline.js',entry));
   const gl=view.gl;
   gl.useProgram(view.program);
   gl.uniformMatrix3fv(view.uniforms.orientation,false,[1,0,0,0,1,0,0,0,1]);
   gl.uniform2f(view.uniforms.scale,1,1);gl.uniform1f(view.uniforms.cameraDistance,0);
   function rectangle(left,right,bottom,top,z,outlined){
     const target=view.buffer(),vertices=[];
     for(const [x,y] of [[left,bottom],[right,bottom],[right,top],[left,bottom],[right,top],[left,top]])
       vertices.push(x,y,z,0,0,1,0,1,0);
     view.upload(target,new Float32Array(vertices));
     return {id:'fixture',type:gl.TRIANGLES,target,breathe:1,opacity:1,unlit:true,
       wire:outlined?{outline:true,merge:true,color:[1,0,1],alpha:1,width:3,modelAlpha:0}:null};
   }
   const shapes=[rectangle(-.7,0,-.6,.6,.7,true),rectangle(-.25,.65,-.6,.6,-.7,true)];
   const blocker=rectangle(-.4,.45,-.5,0,0,false);
   function edge(items){
     gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     renderPackets.call(view,items,{customLayers:false,layerOrder:[]});
     const pixel=new Uint8Array(4);
     gl.readPixels(Math.floor(gl.drawingBufferWidth/2)-1,Math.floor(gl.drawingBufferHeight*.4),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     return pixel[0]>200 && pixel[2]>200;
   }
   if(edge(shapes) || !edge([...shapes,blocker]))throw Error('A solid between merged shapes must reveal the front border only where occluded');
   const separate=shapes.map((p,i)=>({...p,shape:1<<i,outlineLayer:'family',wire:{...p.wire,merge:false}}));
   if(!edge(separate))throw Error('Separate sets must keep their common edge');
   separate[0].wire.mergeLayers=separate[1].wire.mergeLayers=true;
   if(!edge(separate))throw Error('Across views must not merge two sets in one cube');
   separate[1].outlineLayer='outer:0';
   if(edge(separate))throw Error('Opted-in views must suppress the common edge');
   separate[1].wire.mergeLayers=false;
   separate[0].wire.merge=separate[1].wire.merge=true;
   if(!edge(separate))throw Error('Across sets must not merge different views');
   // Read the actual silhouette. Checking only its total brightness misses
   // glyphs and dither blocks that get clipped to the original thin line.
   const {visualSettings}=await import(new URL('./render/visual-settings.js',entry));
   const original=view.appearance,oldSize=[visualSettings.asciiSize,visualSettings.ditherSize];
   visualSettings.asciiSize=2;visualSettings.ditherSize=6;
   const sample=shapes[0],width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
   const ratio=Math.min(devicePixelRatio,2);
   const readPixels=()=>{
     const pixels=new Uint8Array(width*height*4);
     gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     return pixels;
   };
   function checkGrain(pixels,size,label){
     for(let y=0;y<height;y++)for(let x=0;x<width;x++){
       const i=(y*width+x)*4,corner=((y-y%size)*width+x-x%size)*4;
       for(let c=0;c<3;c++)if(Math.abs(pixels[i+c]-pixels[corner+c])>1)
         throw Error(label+' clipped a grain at '+[x,y]);
     }
   }
   sample.wire.width=5;
   for(const shader of ['ascii','dither']){
     view.appearance=shader;
     const grain=Math.round(ratio*(shader==='ascii'?2:6));
     for(const outline of [true,false]){
       sample.wire.outline=outline;sample.wire.alpha=outline ? 0.75 : 1;
       const read=follow=>{
         sample.wire.followShader=follow;
         renderPackets.call(view,[sample],{customLayers:false,layerOrder:[]});
         return readPixels();
       };
       const flat=read(false),matched=read(true);
       checkGrain(matched,grain,shader+' '+(outline?'outline':'wireframe'));
       let extended=0;
       for(let i=0;i<matched.length;i+=4)if(matched[i]>8 && !flat[i])extended++;
       if(!flat.some((value,i)=>i%4===0 && value>8))throw Error('Missing opt-out line');
       if(!extended)throw Error(shader+' matching lines must occupy complete grains beyond the native stroke');
     }
   }
   // Two visible shader profiles can share a grain across their common edge.
   // Feed a known ownership boundary into the same post-processing framebuffer.
   const pass=view.viewEffectsPass,coarse={...visualSettings,effect:'dither'};
   const size=Math.round(ratio*coarse.ditherSize);
   const seam=Math.floor(width/(2*size))*size+Math.floor(size/2);
   pass.profiles=[coarse,coarse];pass.begin(width,height);
   gl.clearBufferfv(gl.COLOR,0,[0,1,0,1]);gl.clearBufferfv(gl.COLOR,1,[0,1,0,1]);
   gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,seam,height);
   gl.clearBufferfv(gl.COLOR,0,[1,0,0,1]);gl.clearBufferfv(gl.COLOR,1,[1,0,0,1]);
   gl.disable(gl.SCISSOR_TEST);pass.finish(ratio);
   const seamPixels=readPixels();
   checkGrain(seamPixels,size,'Two dither profiles');
   if(seamPixels[0]!==255 || seamPixels[(width-1)*4+1]!==255)throw Error('Lost a profile at the seam');
   [visualSettings.asciiSize,visualSettings.ditherSize]=oldSize;
   view.appearance=original;
   view.draw();
 })()`);
 console.log('PASS: independent outer geometry and occlusion-aware merged outlines');
 assert(await evaluate(`(()=>{
   const root=document.querySelector('#explorer').shadowRoot;
   root.getElementById('packingPicker').open=true;
   const input=root.getElementById('countMinInventory1core3centersBranchT');
   input.closest('details').open=true;
   input.value='2';input.dispatchEvent(new Event('change',{bubbles:true}));
   return input.checkVisibility();
 })()`));
 await waitFor(()=>evaluate("document.querySelector('#explorer').shadowRoot.getElementById('status').textContent.startsWith('0 matching packings')"),'transition branch range filters the packing picker');
 await evaluate("document.querySelector('#gameTab').click()");
 assert(await evaluate("!document.querySelector('#gamePage').hidden && document.querySelector('#control')===window.__canvas"));
 await call('Page.navigate',{url:base+'/explorer/index.html'});
 await waitFor(()=>evaluate("!!document.querySelector('#settingsPanel .settings-search input')"),'standalone Explorer settings ready');
 await checkSettingsDrag(true);
 await checkPrintDownload('family-explorer',true);
 await evaluate(`(()=>{
   document.getElementById('settingsPanel').open=true;
   const spin=document.getElementById('familyDemoSpin');
   spin.value='0';spin.dispatchEvent(new Event('input'));
   document.getElementById('resetFamilyDemo').click();
   if(spin.value!=='6'||localStorage.getItem('stack-it-up.family-demo.spin-degrees')!=='6')throw Error('Demo reset did not restore the authored spin');
 })()`);
 assert.deepEqual(errors,[]);
 console.log('PASS: real '+await evaluate('navigator.userAgent')+'; game/settings/explorer loading, tab reuse and WebGL context loss/recovery.');
}finally{browser.stdio[3].end();server.closeAllConnections();browser.kill();await new Promise(r=>!browser.pid||browser.exitCode!==null||browser.signalCode!==null?r():browser.once('exit',r));await new Promise(r=>server.close(r));if(path.dirname(path.resolve(profile))!==path.resolve(tmpdir())||!path.basename(profile).startsWith('stack-browser-'))throw Error('Unsafe test profile path');await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
