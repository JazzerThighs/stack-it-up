import { release, engines, packingCount, workerURL, createWorkerRpc } from './assets.js';

const status = document.getElementById('status');
const list = document.getElementById('checks');
document.getElementById('info').textContent = [release, location.origin, navigator.userAgent].join(' · ');
let failures = 0;

async function check(label, task) {
  status.textContent = 'Checking ' + label + '…';
  const row = document.createElement('li');
  const result = document.createElement('strong');
  const start = performance.now();
  let detail;
  try {
    detail = await task();
    result.textContent = 'Pass';
  } catch (error) {
    failures++;
    row.className = 'error';
    result.textContent = 'Fail';
    detail = error.message || String(error);
  }
  row.append(result, label + ' · ' + detail + ' · ' + Math.round(performance.now() - start) + ' ms');
  list.append(row);
  console.info('Stack It Up device check', result.textContent, label, detail);
}

async function checkCatalog() {
  // Run the same worker, stream decoder, hash checks and lookup as the installed Explorer.
  const worker = new Worker(workerURL, {type: 'module'});
  const rpc = createWorkerRpc(worker, {errorMessage: 'Catalog worker failed'});
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error('Catalog check exceeded 60 seconds')), 60000);
  });
  try {
    const info = await Promise.race([rpc.call('init'), timeout]);
    if (info.count !== packingCount || info.officialFamily !== 562) throw Error('Unexpected catalog');
    const row = await Promise.race([rpc.call('record', 50152), timeout]);
    if (row.lineNumber !== 50152 || row.familyId !== 562) throw Error('Unexpected reference packing');
    return info.count.toLocaleString() + ' packings, family 562, line 50152';
  } finally {
    clearTimeout(timer);
    rpc.dispose();
  }
}

async function request(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error(path + ' returned ' + response.status);
  return response;
}

if (globalThis.__TAURI__?.core?.invoke) {
  await check('Save storage', async () => {
    const previous = await globalThis.__TAURI__.core.invoke('check_profile_storage');
    return previous
      ? 'Read the previous test save and verified a new one'
      : 'Wrote and reopened a test save. Close and reopen to check persistence.';
  });
}
await check('WebGL 2', () => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) throw Error('Context unavailable');
  const renderer = gl.getParameter(gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return renderer;
});
for (const path of engines) {
  await check('WebAssembly', async () => {
    const response = await request(path);
    const type = response.headers.get('Content-Type') || '';
    if (type.split(';')[0] !== 'application/wasm') throw Error('Unexpected MIME type ' + type);
    await WebAssembly.compileStreaming(response);
    return path.split('/').pop();
  });
}
await check('Catalog worker', checkCatalog);
status.textContent = failures ? failures + ' failed. Review the results below.' : 'All checks passed. Try the four modes offline.';
