import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {run} from '@tauri-apps/cli';

// Android masks the foreground independently. Keep the cube inside the center
// of the adaptive layer, while desktop and legacy launchers use the full mark.
const mark = await readFile(new URL('../src-tauri/app-icon.svg', import.meta.url), 'utf8');
const foreground = mark.replace('viewBox="0 0 1280 1280"', 'viewBox="-384 -384 2048 2048"');
if (foreground === mark) throw Error('Check the adaptive icon inset against the new SVG viewBox');

const dir = await mkdtemp(join(tmpdir(), 'stack-it-up-icons-'));
try {
  await writeFile(join(dir, 'cube.svg'), mark);
  await writeFile(join(dir, 'foreground.svg'), foreground);
  const manifest = join(dir, 'icons.json');
  await writeFile(manifest, JSON.stringify({
    default: 'cube.svg',
    android_fg: 'foreground.svg',
    bg_color: '#111519',
  }));
  await run(['icon', manifest], 'tauri');
} finally {
  await rm(dir, {recursive:true, force:true});
}
