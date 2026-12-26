import {assetDigest} from '../../tools/version-build.mjs';
import {frontendNotices} from '../../tools/app-notices.mjs';
// Run after the web build. Check the exact directory the native host embeds.
import assert from 'node:assert/strict';
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));
const native = join(root, 'src-tauri');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const config = json(join(native, 'tauri.conf.json'));
assert.equal(config.version, read(join(native, 'Cargo.toml')).match(/^version = "([^"]+)"/m)?.[1]);
const dist = resolve(native, config.build.frontendDist);
assert.equal(dist, join(root, 'dist'));
assert.equal(config.build.devUrl, undefined, 'Do not depend on a dev server');
assert.equal(config.app.windows.length, 1);
const [window] = config.app.windows;
assert.equal(window.url ?? 'index.html', 'index.html');
assert.equal(window.useHttpsScheme, true, 'Use a secure origin for SHA-256');
const { csp, capabilities } = config.app.security;
assert.deepEqual(capabilities, ['main']);
const grants = json(join(native, 'capabilities/main.json'));
assert.deepEqual(grants.windows, [window.label]);
assert.equal(config.app.withGlobalTauri,true);
assert.deepEqual(grants.permissions, ['profile','performance','devices']);
assert.match(read(join(native,'permissions/devices.toml')), /commands\.allow = \["device_features", "begin_file", "append_file", "finish_file", "cancel_file", "open_backup", "open_link", "share_text", "cube_scan", "cube_connect", "cube_write", "cube_close"\]/);
assert.match(read(join(native,'permissions/performance.toml')), /commands\.allow = \["device_sample"\]/);
assert.match(read(join(native,'permissions/profile.toml')), /commands\.allow = \["load_profile", "save_profile", "previous_profile", "check_profile_storage"\]/);
assert.equal(csp['script-src'], "'self' 'wasm-unsafe-eval'");
assert.equal(csp['worker-src'], "'self'");
assert.equal(csp['connect-src'], "'self' ipc: https://ipc.localhost");

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    assert(entry.isFile(), 'Non-file in app bundle: ' + path);
    return [path];
  });
}

function checkHtml(file) {
  const html = read(file);
  assert.doesNotMatch(html, /<[^>]*\son[a-z]+\s*=/i, 'Inline event handler in ' + file);
  for (const match of html.matchAll(/<(?:script|img|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)) {
    const ref = match[1];
    if (ref.startsWith('data:')) continue;
    const base = new URL(relative(dist, file).replaceAll('\\', '/'), 'https://tauri.localhost/');
    const url = new URL(ref, base);
    assert.equal(url.origin, base.origin, 'External dependency: ' + ref);
    const target = join(dist, decodeURIComponent(url.pathname));
    assert(statSync(target).isFile(), 'Missing resource: ' + target);
  }
}

checkHtml(join(dist, 'index.html'));
checkHtml(join(dist, 'explorer', 'index.html'));
const releases = readdirSync(join(dist, 'assets')).filter(name => /^[a-f0-9]{16}$/.test(name));
assert.equal(releases.length, 1, 'Expected one versioned frontend release');
const [version] = releases;
assert(read(join(dist, 'index.html')).includes(version), 'Missing release reference');
assert.deepEqual(json(join(dist, 'build-info.json')), {version, assets: 'assets/' + version});
const release = join(dist, 'assets', version);
assert.deepEqual(readFileSync(join(release,'images/app-icon.svg')), readFileSync(join(native,'app-icon.svg')),
  'The app and launcher must share one cube design');
checkHtml(join(release, 'index.html'));
const assets = files(release);
const digest=await assetDigest(release,assets.map(file=>relative(release,file).replaceAll('\\','/')));
assert.equal(digest.slice(0,16),version,'The frontend changed since the build');
assert.equal(read(join(release,'vendor/NOTICES.txt')),await frontendNotices(root),'Dependency notices changed');
assert.equal(read(join(dist,'vendor/NOTICES.txt')),read(join(release,'vendor/NOTICES.txt')));
for(const dir of [dist,release])assert(read(join(dir,'index.html')).includes('<strong id="appVersion">Stack It Up '+config.version+'</strong>'),'App version mismatch');
assert.match(read(join(native,'Cargo.lock')),new RegExp('name = "stack-it-up-app"\\s+version = "'+config.version.replaceAll('.','\\.')+'"'));
for (const file of assets) {
  if (/\.(?:js|mjs|css|html|json|svg)$/i.test(file)) {
    assert(isUtf8(readFileSync(file)), 'Invalid UTF-8 in ' + relative(release, file));
  }
}
const wasm = assets.filter(file => file.endsWith('.wasm'));
assert(wasm.includes(join(release, 'cube_stack.wasm')), 'No WebAssembly engine');
for (const file of wasm) assert(WebAssembly.validate(readFileSync(file)), 'Invalid Wasm: ' + file);
checkHtml(join(release, 'explorer', 'index.html'));
checkHtml(join(release,'performance','index.html'));
for (const name of ['boot.js', 'app.js', 'shell/navigation.js', 'shell/screens.js', 'shell/back.js',
  'performance/probe.js','performance/benchmark.js','performance/metrics.js','performance/runtime.js',
  'ui/performance.js','platform/quality.js','platform/documents.js','platform/smartcube.js','platform/native-smartcube.js','input/cube-reports.js',
  'ui/game-hud.js', 'platform/launch.js', 'platform/lifecycle.js', 'workers/rpc.js', 'workers/geometry-worker.js',
  'platform/session-store.js', 'free-placement/session.js', 'free-placement/checkpoint.js',
  'platform/storage.js', 'platform/profile.js', 'platform/backup.js', 'ui/backup.js', 'game/checkpoint.js',
  'explorer/sessions.js', 'explorer/checkpoint.js', 'ui/solver-turn-target.js',
  'engine/forecast-worker.js', 'explorer/data-worker.js', 'explorer/asset-loader.js',
  'explorer/practice-worker.js', 'explorer/print-kit/worker.js', 'vendor/smartcube.js']) {
  assert(assets.includes(join(release, name)), 'Missing module: ' + name);
}

const data = join(release, 'explorer', 'data');
const manifest = json(join(data, 'manifest.json'));
const source = json(join(root, 'data', 'source.json'));
assert.equal(manifest.dataset, source.dataset);
assert.equal(manifest.sourceSha256, source.sha256);
assert.equal(manifest.count, source.packingCount);
assert.equal(manifest.families.length, source.familyCount);
assert.equal(manifest.format, 2);
assert.equal(manifest.indexStride, 24);
assert.equal(manifest.recordStride, 16);
const expected = new Map([['index.bin.gz', source.packingCount * manifest.indexStride]]);
for (const family of manifest.families) {
  assert(Number.isSafeInteger(family.id) && family.id > 0 && family.count > 0);
  expected.set('family-' + family.id + '.bin.gz', family.count * manifest.recordStride);
}
assert.equal(expected.size, source.familyCount + 1, 'Duplicate family ID');
assert.deepEqual(Object.keys(manifest.assets).sort(), [...expected.keys()].sort());
assert.deepEqual(readdirSync(data).sort(), [...expected.keys(), 'manifest.json'].sort());

let bytes = 0;
for (const [name, size] of expected) {
  const record = manifest.assets[name];
  const buffer = readFileSync(join(data, name));
  assert.equal(buffer.length, record.compressedBytes, 'Compressed length mismatch in ' + name);
  assert.equal(createHash('sha256').update(buffer).digest('hex'), record.sha256, 'SHA-256 mismatch in ' + name);
  assert.equal(record.bytes, size, 'Unexpected row count in ' + name);
  assert.equal(gunzipSync(buffer, {maxOutputLength: size}).length, size, 'Decoded length mismatch in ' + name);
  bytes += buffer.length;
}
console.log('Verified frontend', version, '-', wasm.length, 'Wasm module(s),',
  expected.size, 'gzip files,', bytes, 'compressed bytes.');

// Only diagnostic builds stage this page. No changes to the hashed frontend.
if (process.argv.includes('--probe')) {
  const probeDir = join(dist, 'app-check');
  const probePath = file => relative(probeDir, file).replaceAll('\\', '/');
  cpSync(join(root, 'tests/app/probe'), probeDir, { recursive: true });
  copyFileSync(join(native, 'app-icon.svg'), join(probeDir, 'app-icon.svg'));
  writeFileSync(join(probeDir, 'assets.js'), [
    'export const release = ' + JSON.stringify(version) + ';',
    'export const engines = ' + JSON.stringify(wasm.map(probePath)) + ';',
    'export const packingCount = ' + source.packingCount + ';',
    'export const workerURL = new URL(' + JSON.stringify(probePath(join(release, 'explorer/data-worker.js'))) + ', import.meta.url);',
    'export {createWorkerRpc} from ' + JSON.stringify(probePath(join(release, 'workers/rpc.js'))) + ';',
    ''
  ].join('\n'));
  checkHtml(join(probeDir, 'index.html'));
}
