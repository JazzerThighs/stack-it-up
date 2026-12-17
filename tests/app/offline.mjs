// Run the versioned modules from disk. The WebView, its URL scheme and GPU
// still need the separate device checks.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isMainThread, parentPort, Worker} from 'node:worker_threads';

const dist = new URL('../../dist/', import.meta.url);
const {assets} = JSON.parse(await readFile(new URL('build-info.json', dist), 'utf8'));
const release = new URL(assets + '/', dist);

if (!isMainThread) {
  const data = new URL('explorer/data/', release);
  globalThis.self = {postMessage: value => parentPort.postMessage(value)};
  globalThis.fetch = async url => {
    assert(url.href.startsWith(data.href), 'Unexpected fetch ' + url);
    const bytes = await readFile(url);
    // Simulate a damaged chunk in memory. The release on disk stays intact.
    if (url.pathname.endsWith('/family-310.bin.gz')) bytes[0] ^= 1;
    return new Response(bytes);
  };
  await import(new URL('explorer/data-worker.js', release));
  parentPort.on('message', data => self.onmessage({data}));
} else {
  // A data URL has no relative app.js. The failed import must still expose both actions.
  const html = await readFile(new URL('index.html', dist), 'utf8');
  const buttons = {};
  const elements = {};
  let reloaded = false;
  for (const id of ['retryStartup', 'dismissStartup', 'startupScreen', 'startupActions', 'startupError']) {
    assert(html.includes('id="' + id + '"'), 'Missing startup element ' + id);
    elements[id] = {hidden: true, addEventListener: (type, action) => { buttons[id] = action; }};
  }
  globalThis.document = {getElementById: id => elements[id]};
  globalThis.location = {reload: () => { reloaded = true; }};
  const boot = await readFile(new URL('boot.js', release));
  await import('data:text/javascript;base64,' + boot.toString('base64'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements.startupScreen.hidden, false);
  assert.equal(elements.startupActions.hidden, false);
  assert.match(elements.startupError.textContent, /Unable to load/);
  buttons.dismissStartup();
  assert.equal(elements.startupScreen.hidden, true);
  buttons.retryStartup();
  assert(reloaded);
  delete globalThis.document;
  delete globalThis.location;
  console.log('PASS: startup retry and dismiss work when the application import fails.');

  const {createWorkerRpc} = await import(new URL('workers/rpc.js', release));
  const thread = new Worker(new URL(import.meta.url));
  const worker = {
    postMessage: data => thread.postMessage(data),
    terminate: () => thread.terminate(),
  };
  thread.on('message', data => worker.onmessage?.({data}));
  thread.on('error', error => worker.onerror?.(error));
  const client = createWorkerRpc(worker);
  const timer = setTimeout(() => client.dispose(Error('Offline worker timed out')), 60000);
  try {
    const info = await client.call('init');
    const manifest = JSON.parse(await readFile(new URL('explorer/data/manifest.json', release), 'utf8'));
    assert.match(info.sourceSha256,/^[0-9a-f]{64}$/);
    assert.equal(info.sourceSha256,manifest.sourceSha256);
    assert.equal(info.dataset,manifest.dataset);
    assert.equal(info.count, 1871891);
    assert.equal(info.officialFamily, 562);
    const row = await client.call('record', 50152);
    assert.equal(row.familyId, 562);
    assert.equal(row.lineNumber, 50152);
    await assert.rejects(client.call('query', {filters: {family: 310}}), /checksum/);
    assert.equal((await client.call('record', 50152)).familyId, 562);
    console.log('PASS: packaged worker loads the official packing, rejects corrupt data and remains usable.');
  } finally {
    clearTimeout(timer);
    client.dispose();
  }
}
