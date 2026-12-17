import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBrowserFixture} from '../fixtures/browser.mjs';
import {configureBuiltDefaults} from '../fixtures/behavior-defaults.mjs';
import {bindLifecycle} from '../../web/platform/lifecycle.js';
import {createScreenHost} from '../../web/shell/screens.js';
import {createForecast} from '../../web/ui/forecast.js';

const fire = (target, name, fields = {}) =>
  target.dispatchEvent(Object.assign(new Event(name, {cancelable:true}), fields));
const pause = 'stack-it-up:pause', resume = 'stack-it-up:resume', back = 'stack-it-up:back';

// Native and browser notifications can be delayed or reordered, including a
// page restored from the browser's back/forward cache.
for (const nativeFirst of [true, false]) {
  const page = new EventTarget(), host = new EventTarget(), log = [];
  const visibility = value => { page.hidden = value; fire(page, 'visibilitychange'); };
  bindLifecycle({
    pause: () => log.push('pause'), resume: () => log.push('resume'),
    blur: () => log.push('blur'), dispose: () => log.push('dispose'), back: () => true,
  }, {page, host});
  fire(host, 'blur');
  if (nativeFirst) fire(host, pause);
  visibility(true);
  fire(host, pause);
  fire(host, 'pagehide', {persisted:true});
  assert(fire(host, back));
  fire(host, 'pageshow');
  if (nativeFirst) fire(host, resume);
  else visibility(false);
  assert.deepEqual(log, ['blur', 'pause']);
  fire(host, resume);
  visibility(false);
  assert(!fire(host, back));
  assert.deepEqual(log, ['blur', 'pause', 'resume']);
  fire(host, 'pagehide', {persisted:false});
  fire(host, 'pageshow');
  assert.deepEqual(log, ['blur', 'pause', 'resume', 'pause', 'dispose']);
}

{
  const log = [], frames = new Map();
  let id = 0;
  const boards = {open:()=>log.push('open'), pause:()=>log.push('pause'), dispose:()=>log.push('dispose')};
  const screens = createScreenHost({
    explorer:boards, solver:boards,
    game:{open(){},pause(){},draw(){throw Error('Inactive board drew a frame');}},
  }, {request(fn){frames.set(++id, fn);return id;}, cancel:key=>frames.delete(key)});
  screens.selected('game');
  screens.invalidate();
  assert.equal(frames.size, 1);
  screens.selecting('solver');
  assert.equal(frames.size, 0);
  screens.pause();
  screens.selected('solver');
  assert.deepEqual(log, []);
  screens.resume();
  screens.resume();
  assert(screens.isActive('solver'));
  screens.dispose();
  screens.selected('explorer');
  assert.deepEqual(log, ['open','pause','dispose']);
}

// Stop/start races must not let a terminated worker overwrite a fresh forecast.
{
  const workers = [], status = {}, engine = {exportState:()=>[1,2]};
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  globalThis.Worker = class {
    constructor() { workers.push(this); }
    postMessage() {}
    terminate() { this.terminated = true; }
  };
  try {
    const forecast = createForecast({enabled:{checked:true}, status, targets:[]});
    for (let i = 0; i < 2; i++) {
      forecast.stop();
      forecast.update(engine);
      await new Promise(resolve=>setTimeout(resolve,220));
    }
    assert(workers[0].terminated);
    workers[0].onmessage({data:{status:'safe',steps:[]}});
    workers[0].onerror();
    assert(!workers[1].terminated);
    assert.match(status.textContent,/Checking/);
    forecast.stop();
  } finally {
    if (original) Object.defineProperty(globalThis,'Worker',original);
    else delete globalThis.Worker;
  }
}

// Exercise the actual built shell and Wasm engine with a simulated WebView.
const host = new EventTarget(), page = new EventTarget(), saved = new Map();
const fixture = createBrowserFixture(readFileSync(new URL('../../dist/index.html', import.meta.url),'utf8'), {
  globals:{
    addEventListener:host.addEventListener.bind(host),
    removeEventListener:host.removeEventListener.bind(host),
    cancelAnimationFrame(){},
    localStorage:{getItem:key=>saved.get(key)??null, setItem:(key,value)=>saved.set(key,value)},
  },
});
const {$, flush} = fixture;
fixture.document.addEventListener = page.addEventListener.bind(page);
fixture.document.removeEventListener = page.removeEventListener.bind(page);
fixture.install();
try {
  const owner = [];
  $('explorer').explorerReady = Promise.resolve();
  $('explorer').views = {setActive:active=>owner.push(active)};
  await configureBuiltDefaults(new URL('../../dist/',import.meta.url));
  const {context} = await import('../../dist/app.js');
  for (let i=0;i<100 && $('engineStatus').textContent!=='Ready';i++) {
    flush();
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.equal($('engineStatus').textContent,'Ready');
  assert.deepEqual(owner,[true]);
  await $('gameTab').onclick();
  assert.deepEqual(owner,[true,false]);
  assert(fire(host,back), 'Back must not accept the initial setup');
  assert($('setupDialog').open);
  await $('setupStart').onclick();
  await $('holdPiece').onclick();
  flush();
  const before = context.engine.exportState();
  const appearances=saved.get('stack-it-up.view-appearance');
  $('performanceSettings').onclick();
  assert($('performanceDialog').open);
  $('cubePicker').showModal();
  assert(!fire(host,back),'Back dismisses cube selection first');
  assert(!$('cubePicker').open && $('performanceDialog').open);
  $('deviceQuality').value='saver';$('deviceQuality').onchange();flush();
  assert.equal(saved.get('stack-it-up.device-quality.v1'),'saver');
  assert.match($('qualityStatus').textContent,/Battery saver/);
  assert(!fire(host,back));
  assert(!$('performanceDialog').open);
  $('performanceSettings').onclick();
  $('fullQuality').onclick();flush();
  assert.equal(saved.get('stack-it-up.device-quality.v1'),'full');
  assert.equal(saved.get('stack-it-up.view-appearance'),appearances);
  await $('recordSession').onclick();
  assert(!$('performanceDialog').open);assert(!$('settingsDialog').open);
  context.invalidate();flush();
  $('performanceSettings').onclick();
  await $('recordSession').onclick();
  assert(!$('copySession').hidden);
  assert.match($('recordResult').textContent,/foreground/);
  $('performanceClose').onclick();
  assert.deepEqual(context.engine.exportState(),before);
  const renderers = context.renderers;
  const draws = [];
  for (const view of renderers) view.draw = () => draws.push(view);
  context.invalidate();
  fire(host,pause);
  context.invalidate();
  flush();
  assert.equal(draws.length,0);
  const latest=[0,1].map(i=>saved.get('stack-it-up.session.game.'+i)).filter(Boolean)
    .map(text=>JSON.parse(text)).sort((a,b)=>b.revision-a.revision)[0];
  assert.deepEqual(latest.payload.words,before);
  fire(host,resume);
  fire(host,resume);
  flush();
  assert.deepEqual(draws,renderers);
  assert.equal(renderers,context.renderers);
  assert.deepEqual(context.engine.exportState(),before);
  renderers[0].preview = 1;
  assert(!fire(host,back));
  assert.equal(renderers[0].preview,0);
  assert.deepEqual(context.engine.exportState(),before);
  $('settingsDialog').showModal();
  $('stateDialog').showModal();
  assert(!fire(host,back));
  assert(!$('stateDialog').open && $('settingsDialog').open);
  assert(!fire(host,'keydown',{key:'Escape'}));
  assert(!$('settingsDialog').open);
  $('screenSelect').onclick();
  assert(!fire(host,back));
  assert($('screenMenu').hidden);
  assert(fire(host,back),'Android owns Back at the top level');
  assert(fire(host,'keydown',{key:'Escape'}));
  await $('freeTab').onclick();
  flush();
  assert(context.freeVisible);
  const freeControls = $('freeTurns').children.length;
  assert.equal(freeControls,6);
  fire(host,pause);
  fire(host,resume);
  assert.equal($('freeTurns').children.length,freeControls);
  await $('solverTab').onclick();
  fire(host,pause);
  fire(host,resume);
  assert.deepEqual(owner,[true,false,true,false,true]);
  await $('gameTab').onclick();
  assert.deepEqual(context.engine.exportState(),before);
  fire(host,'pagehide',{persisted:false});
} finally { fixture.restore(); }
console.log('PASS: paused boards, cached pages, duplicate events, stale forecasts, Back and live Wasm recovery.');
