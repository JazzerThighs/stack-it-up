import {dismissSettingHint} from '../ui/setting-hints.js';
import {backInSettings} from '../ui/settings-pages.js';

// Consume a single layer. With nothing to dismiss, let Android handle Back.
export function handleBack($, settingsBack = backInSettings) {
  if (dismissSettingHint()) return true;
  for (const id of ['cubePicker', 'performanceDialog', 'backupDialog', 'stateDialog', 'qrDialog']) {
    const dialog = $(id);
    if (dialog?.open) { if(!dialog.dataset?.restoring)dialog.close(); return true; }
  }
  if ($('setupDialog').open) {
    if (settingsBack(true)) return true;
    // The first setup has no previous game to return to.
    if ($('setupCancel').hidden) return false;
    $('setupCancel').click();
    return true;
  }
  if ($('settingsDialog').open) {
    if (!settingsBack(false)) $('settingsDialog').close();
    return true;
  }
  const monitor = $('bluetoothMonitor');
  if (!monitor.hidden) {
    monitor.querySelector('[data-close]').click();
    return true;
  }
  if (!$('screenMenu').hidden) {
    $('screenMenu').hidden = true;
    $('screenSelect').setAttribute('aria-expanded', 'false');
    $('screenSelect').focus();
    return true;
  }
  const root = $('explorer').shadowRoot;
  const sets = root?.getElementById('explodeSets');
  if (sets?.open) { sets.close(); return true; }
  if (!$('explorerPage').hidden && root?.getElementById('packingPicker')?.open) {
    root.getElementById('closePackingPicker').click();
    return true;
  }
  return false;
}
