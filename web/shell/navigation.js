import {createLaunchPreference} from '../platform/launch.js';
import {bindApplicationTabs} from '../ui/view-switching.js';

// A failed catalog load belongs to Explorer and Solver. Neither game depends on it.
function recoveryMessage(error) {
  const message = error?.message || String(error);
  if (/checksum|size mismatch/i.test(message)) return 'A packing file is damaged or incomplete.';
  if (/failed to fetch|cannot load local packing asset/i.test(message)) return 'A local packing file could not be read.';
  return message;
}

export function bindNavigation(options, launch = createLaunchPreference()) {
  const {$, startupCheck} = options;
  const picker = $('catalogRecovery');
  const host = $('explorer');
  let failedScreen, pending, ready = false;
  function clearFailure() {
    picker.hidden = true;
    host.hidden = false;
    $('catalogError').textContent = '';
  }
  const select = bindApplicationTabs({
    ...options,
    catalogFailed(screen, error) {
      failedScreen = screen;
      $('catalogError').textContent = recoveryMessage(error);
      host.hidden = true;
      picker.hidden = false;
      startupCheck('explorer', 'Packing data unavailable. Both games are available.', true);
      if (!$('startupScreen').hidden) return;
      $('retryCatalog').focus();
    },
    selected(screen) {
      options.selected?.(screen);
      // A delayed or failed selection must never replace a working launch target.
      if (ready) launch.remember(screen);
      else pending = screen;
    },
    selecting(screen) {
      pending = undefined;
      clearFailure();
      if (screen === 'game' || screen === 'free') {
        startupCheck('explorer', 'Packing data loads when Explorer or Solver opens', true);
      } else if (!host.explorerReady) {
        startupCheck('explorer', 'Loading packing data, controls and cube views');
      }
      options.selecting?.(screen);
    },
  });
  $('retryCatalog').onclick = () => select(failedScreen);
  $('catalogPlayGame').onclick = () => select('game');
  $('catalogPlayFree').onclick = () => select('free');
  return {
    select,
    start: () => select(launch.initial()),
    ready() {
      ready = true;
      if (pending) launch.remember(pending);
      pending = undefined;
    },
  };
}
