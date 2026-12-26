import {startupDefaults} from './startup-defaults.js';
import {createCubeProvider} from '../platform/smartcube.js';
import {bindBluetoothMonitor} from './bluetooth-monitor.js';
import {setSolverTurnTarget} from './solver-turn-target.js';
import {createBluetoothCube} from '../input/bluetooth-cube.js';
import {controlSettings} from '../input/control-settings.js';
import {axisAngle, multiply, quaternion, matrix} from '../input/orbit-math.js';

export function formatMacInput(input) {
  const raw = input.value;
  const hex = value => value.replace(/[^0-9a-f]/gi, '').toUpperCase().slice(0, 12);
  const digits = hex(raw);
  const caretDigits = hex(raw.slice(0, input.selectionStart ?? raw.length)).length;
  input.value = digits.match(/.{1,2}/g)?.join(':') || '';
  const caret = caretDigits + Math.floor(Math.max(0, caretDigits - 1) / 2);
  input.setSelectionRange(caret, caret);
}

const macPattern = /^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/i;

function bindMacHistory($) {
  const field = $('bluetoothMacField'), input = $('bluetoothMac'), menu = $('bluetoothMacHistory');
  const key = 'stack-it-up.bluetooth.macHistory';
  let addresses = [];
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(key) || '[]');
    if (Array.isArray(saved)) addresses = [...new Set(saved.filter(a => typeof a === 'string' && macPattern.test(a)).map(a => a.toUpperCase()))];
  } catch { /* Storage may be unavailable. */ }

  function save() {
    try { globalThis.localStorage?.setItem(key, JSON.stringify(addresses)); } catch { /* Keep this session's history. */ }
  }
  function open() {
    menu.replaceChildren();
    for (const address of addresses) {
      const row = document.createElement('div');
      const select = document.createElement('button'), remove = document.createElement('button');
      select.type = remove.type = 'button';
      select.textContent = address;
      select.onclick = () => {
        input.value = address;
        input.focus();
        menu.hidden = true;
      };
      remove.textContent = '\u00d7';
      remove.setAttribute('aria-label', 'Delete ' + address + ' from history');
      remove.onclick = () => {
        addresses = addresses.filter(a => a !== address);
        save();
        input.focus();
        open();
      };
      row.append(select, remove);
      menu.append(row);
    }
    menu.hidden = addresses.length === 0;
  }
  input.addEventListener('focus', open);
  input.addEventListener('click', open);
  input.addEventListener('input', () => { formatMacInput(input); menu.hidden = true; });
  field.addEventListener('focusout', event => {
    if (!field.contains(event.relatedTarget)) menu.hidden = true;
  });
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      input.focus();
      menu.hidden = true;
    }
    if (event.key === 'ArrowDown' && event.target === input) {
      open();
      if (!menu.hidden) { event.preventDefault(); menu.querySelector('button').focus(); }
    }
  });
  return address => {
    if (!macPattern.test(address)) return;
    address = address.toUpperCase();
    addresses = [address, ...addresses.filter(a => a !== address)];
    save();
  };
}

export function bindBluetoothControls({root = document, provider = createCubeProvider(), ...options}) {
  const $ = id => root.getElementById(id);
  const rememberMac = bindMacHistory($);
  const motionControls=root.querySelectorAll('[data-cube-motion]');
  let current;
  const refresh = () => {
    const {mode, connecting, connected, message} = current;
    $('bluetoothActions').hidden = mode !== 'bluetooth';
    $('bluetoothOptions').hidden = mode !== 'bluetooth';
    $('bluetoothConnect').disabled = mode !== 'bluetooth' || !provider.ready || connecting || connected;
    $('bluetoothDisconnect').disabled = !connecting && !connected;
    $('packingBluetoothControls').hidden = !connected;
    for(const id of ['packingUfrReset','packingGyroReset','bluetoothUfrReset','bluetoothGyroReset'])$(id).disabled=!connected||current.calibration!=='ready';
    for(const element of motionControls)element.hidden=!connected||!current.motion;
    if(!current.motion){
      $('bluetoothGyroReset').disabled=$('packingGyroReset').disabled=true;
      if(!$('bluetoothMonitor').hidden)$('bluetoothMonitor').querySelector('[data-close]').click();
    }
    if(mode!=='bluetooth'||connected)$('bluetoothAddress').hidden=true;
    $('bluetoothCalibrate').disabled = !connected;
    $('bluetoothStatus').textContent = message;
    $('cubeCalibration').hidden = current.calibration !== 'calibrating';
    $('cubeCalibrationStatus').textContent = message;
    $('calibrationSteps').textContent = current.calibrationKind==='gyro' ? 'Gyro Reset: adjust neutral angle'
      : current.calibrationKind==='ufr' ? 'UFR Reset: U / U′, F / F′, R / R′'
      : !current.motion ? '1. U / U′   2. F / F′   3. R / R′'
      : '1. U / U′   2. F / F′   3. R / R′   4. Neutral angle';
    $('calibrationRoll').disabled=current.calibrationStep!==3;
    $('calibrationConfirm').hidden=current.calibrationStep!==3;
    $('calibrationConfirm').disabled = !current.dragged || current.calibrationStep!==3;

  };
  const controller = createBluetoothCube({...options,
    sliceWindow: () => controlSettings.bluetoothSliceWindow,
    packingNeutral: () => controlSettings.bluetoothPackingNeutral,
    smoothing: () => controlSettings.bluetoothGyroSmoothing,
    gestureTightness: () => controlSettings.bluetoothGestureTightness,
    smoothingTightness: () => controlSettings.bluetoothGyroTightness,
    smoothingResponse: () => controlSettings.bluetoothGyroResponse,
    smoothingSpeed: () => controlSettings.bluetoothGyroSpeed,
    smoothingAcceleration: () => controlSettings.bluetoothGyroAcceleration,
    neutralCutoff: () => controlSettings.bluetoothNeutralCutoff,
    neutralDelay: () => controlSettings.bluetoothNeutralDelay,
    neutralSpeed: () => controlSettings.bluetoothNeutralSpeed,
    neutralTolerance: () => controlSettings.bluetoothNeutralTolerance,
    wideSensitivity: () => controlSettings.bluetoothWideSensitivity,
    gestureTolerance: () => controlSettings.bluetoothGestureTolerance,
    wideWindow: () => controlSettings.bluetoothWideWindow,
    availability:provider.availability,
    cancelConnect:provider.cancel,
    connect: async onStatus => {
      const manualMac=$('bluetoothAddress').hidden?'':$('bluetoothMac').value.trim();
      if(manualMac&&!macPattern.test(manualMac)){
        $('bluetoothMac').focus();
        throw Error('Enter all 12 digits of the cube MAC address or clear the field to retry automatically.');
      }
      $('bluetoothAddress').hidden=true;
      const onMacRequired=()=>{$('bluetoothAddress').hidden=false;};
      const connection=await provider.connect({onStatus,manualMac,onMacRequired,all:$('bluetoothShowAll').checked,root});
      if(manualMac&&connection.deviceMAC===manualMac)rememberMac(manualMac);
      $('bluetoothMac').value='';
      return connection;
    },
    status: state => {
      current = state; refresh();
      if (state.calibration === 'pending') queueMicrotask(() => controller.beginCalibration());
    },
  });
  const monitor = bindBluetoothMonitor(root,controller);
  $('calibrationConfirm').addEventListener('click', () => controller.confirmCalibration());
  $('calibrationCancel').addEventListener('click', () => {
    $('gameInputSource').value = 'manual'; controller.setMode('manual');
  });
  // Capture calibration drags before normal turn/orbit handlers. No snapping or
  // inertia is applied, and both game views receive exactly the same pose.
  const boardActive = () => options.active() || !!options.explorerTurnTarget();
  let drag;
  const consume = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  root.addEventListener('pointerdown', e => {
    if (!controller.calibrating || !boardActive()) return;
    const canvas = e.composedPath().find(node => node.matches?.('#gamePage canvas, canvas.packing-canvas'));
    if (!canvas) return;
    consume(e);
    if(!controller.adjustingNeutral)return; drag = {id:e.pointerId,x:e.clientX,y:e.clientY,target:canvas};
    canvas.setPointerCapture?.(e.pointerId);
  }, true);
  root.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    consume(e);
    if (!controller.calibrating || !boardActive()) { drag = null; return; }
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
    drag.x=e.clientX; drag.y=e.clientY;
    if (!dx && !dy) return;
    const rotation = e.shiftKey || $('calibrationRoll').checked ? axisAngle([0,0,1],-dx*.01) : axisAngle([dy,dx,0],Math.hypot(dx,dy)*.01);
    options.rotate(matrix(multiply(rotation,quaternion(options.orientation()))));
    controller.markDragged();
  }, true);
  for (const name of ['pointerup','pointercancel']) root.addEventListener(name, e => {
    if (!drag || drag.id !== e.pointerId) return;
    consume(e); drag.target.releasePointerCapture?.(e.pointerId); drag = null;
  }, true);
  const resume = () => { controller.suspend(); controller.beginCalibration(); };
  // Dialog close events and page switches reveal the board after connection.
  for (const id of ['settingsDialog','setupDialog','qrDialog']) $(id).addEventListener('close', resume);
  if (globalThis.MutationObserver) {
    const observer = new MutationObserver(resume);
    observer.observe($('gamePage'), {attributes:true,attributeFilter:['hidden']});
  }
  $('gameInputSource').addEventListener('change', async () => {
    controller.setMode($('gameInputSource').value);
    if (controller.mode !== 'bluetooth') return;
    try {
      await provider.load();
      refresh();
      if(provider.native&&controller.mode==='bluetooth'&&!current.connecting&&!current.connected)
        $('bluetoothStatus').textContent='Select Connect to look for a smartcube.';
    } catch(error) {
      if(controller.mode==='bluetooth')$('bluetoothStatus').textContent=error.message||'Could not load Bluetooth support.';
    }
  });
  $('bluetoothConnect').addEventListener('click', () => void controller.connect());
  $('bluetoothDisconnect').addEventListener('click', () => void controller.disconnect());
  $('bluetoothCalibrate').addEventListener('click', () => controller.recalibrate());
  $('solverTurnTarget').addEventListener('click', () => {
    controller.suspend();
    const button = $('solverTurnTarget');
    const target = button.getAttribute('aria-pressed') !== 'true';
    setSolverTurnTarget(button,target);
  });
  $('packingUfrReset').addEventListener('click', () => controller.resetUfr());
  $('packingGyroReset').addEventListener('click', () => controller.resetGyro());
  $('bluetoothUfrReset').addEventListener('click', () => controller.resetUfr());
  $('bluetoothGyroReset').addEventListener('click', () => controller.resetGyro());
  for (const id of ['settingsDialog','setupDialog','qrDialog']) $(id).addEventListener('toggle', resume);
  $('bluetoothShowAll').checked=startupDefaults.app.bluetoothShowAll;
  controller.setMode('manual');
  if(startupDefaults.app.gameInputSource==='bluetooth'){
    $('gameInputSource').value='bluetooth';
    $('gameInputSource').dispatchEvent(new Event('change'));
  }
  return {
    get calibrating() { return controller.calibrating; },
    get animationBacklog() { return controller.animationBacklog; },
    disconnect: () => controller.disconnect(),
    suspend() { drag = null; controller.suspend(); },
    setPaused(value) {
      if (value) drag = null;
      controller.setPaused(value);
      // The system permission prompt can pause Android during Connect.
      if(value&&provider.native&&(current.connected||root.getElementById('cubePicker')?.open))
        void controller.disconnect('Cube paused. Select Connect to reconnect.');
      monitor.setPaused(value);
    },
  };
}
