import {appStorage} from './storage.js';
// URL routes are shared with the browser. Only installed editions remember a screen.
const screens = new Map([
  ['#explorer', 'explorer'], ['#solver', 'solver'],
  ['#game', 'game'], ['#free-placement', 'free'],
]);
const valid = new Set(screens.values());
const key = 'stack-it-up.last-screen.v1';

export function createLaunchPreference({
  installed = globalThis.isTauri === true,
  location = globalThis.location,
  storage = () => appStorage(),
} = {}) {
  function initial() {
    const route = screens.get(location?.hash);
    if (route) return route;
    if (!installed || new URLSearchParams(location?.search).has('packings')) return 'explorer';
    try {
      const screen = storage().getItem(key);
      if (valid.has(screen)) return screen;
    } catch { /* Private or unavailable storage still permits a fresh launch. */ }
    return 'explorer';
  }

  function remember(screen) {
    if (!installed || !valid.has(screen)) return;
    try { storage().setItem(key, screen); }
    catch { /* The launch preference is optional. */ }
  }
  return {initial, remember};
}
