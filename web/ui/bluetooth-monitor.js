import {controlSettings} from '../input/control-settings.js';
import {distance} from '../input/orbit-math.js';
import {formatMove} from '../engine/coordinates.js';
import {drawSpheres,layerColors} from './bluetooth-spheres.js';

const value=(x,digits=1)=>Number.isFinite(x)?x.toFixed(digits):'—';
const degrees=(a,b)=>a && b ? distance(a,b)*180/Math.PI : null;
const defaultView=[-.46,.28];
const readings=['Device quaternion','Face mapping','Neutral alignment','Steady hold','Quarter-turn endpoint','Wide burst','Pairing windows','Last classification','Displayed pose'];

export function bindBluetoothMonitor(root,controller){
  const panel=root.getElementById('bluetoothMonitor'),open=root.getElementById('bluetoothMonitorOpen');
  const canvas=panel.querySelector('canvas'),face=panel.querySelector('[data-face]');
  const zones=panel.querySelector('[data-zones]'),status=panel.querySelector('[data-status]'),close=panel.querySelector('[data-close]');
  const dwell=panel.querySelector('[data-dwell]'),rise=panel.querySelector('[data-rise]');
  const hold=panel.querySelector('[data-hold]'),burst=panel.querySelector('[data-burst]');
  const visible=new Set(Object.keys(layerColors));
  let yaw,pitch,drag,timer,fields,paused=false;
  function reset(){[yaw,pitch]=defaultView;}
  reset();
  function initialize(){
    const doc=panel.ownerDocument,dl=panel.querySelector('dl');
    fields=readings.map(label=>{
      const term=doc.createElement('dt'),description=doc.createElement('dd');
      term.textContent=label;dl.append(term,description);return description;
    });
    for(const index of [0,15,1,16,2,17,3,18,4,19,5,20]){
      const option=doc.createElement('option');option.value=index;option.textContent=formatMove(index);face.append(option);
    }
    for(const box of panel.querySelectorAll('.gyro-layers input')){
      box.parentElement.style.setProperty('--layer',layerColors[box.value]);
      box.onchange=()=>{if(box.checked)visible.add(box.value);else visible.delete(box.value);refresh();};
    }
    face.onchange=refresh;
    panel.querySelector('[data-reset]').onclick=()=>{reset();refresh();};
    canvas.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary)return;
      drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(drag?.[0]!==e.pointerId)return;
      orbit((e.clientX-drag[1])*.012,(e.clientY-drag[2])*.012);
      drag=[e.pointerId,e.clientX,e.clientY];
    };
    canvas.onlostpointercapture=()=>{drag=null;};
    canvas.onkeydown=e=>{
      const delta={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key];
      if(delta){e.preventDefault();e.stopPropagation();orbit(...delta);}
    };
  }
  function orbit(dx,dy){yaw+=dx;pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,pitch+dy));refresh();}
  function refresh(){
    clearTimeout(timer);
    if(paused || panel.hidden || root.hidden)return;
    const s=controller.diagnostics(Number(face.value)),c=controlSettings,n=s.neutral,g=s.gesture;
    const statusText=!s.connected?'Reference zones · waiting for a Bluetooth cube':
      (s.calibration==='ready'?s.board+' · calibrated':s.calibration+' · '+(['U','F','R'].filter(f=>s.faces[f]).length)+'/3 faces')+
      (s.sampleAge==null?' · waiting for gyro':s.sampleAge>1000?' · last sample '+value(s.sampleAge/1000,1)+' s ago':' · receiving gyro');
    if(status.textContent!==statusText)status.textContent=statusText;
    const limits='Neutral ±'+c.bluetoothNeutralTolerance+'° · '+g.source+' '+formatMove(g.face)+' ±'+c.bluetoothGestureTolerance+'°';
    if(zones.textContent!==limits)zones.textContent=limits;
    dwell.value=n.correcting?1:Math.min(1,n.dwell/Math.max(1,c.bluetoothNeutralDelay));
    hold.textContent=n.correcting?'Correcting':n.pose?n.dwell+' ms':'—';
    const recentBurst=g.burstAge!=null && g.burstAge<=c.bluetoothWideWindow;
    rise.value=recentBurst?1:Math.max(0,g.rawRise/g.levelThreshold||0,g.rateRise/g.rateThreshold||0);
    burst.textContent=!c.bluetoothWideWindow?'Off':recentBurst?'In window':g.rate!=null||g.velocityLevel!=null?'Listening':'—';
    drawSpheres(canvas,s,c,visible,yaw,pitch);
    if(panel.querySelector('details').open){
      const threshold=g.levelThreshold;
      const state=n.correcting?'Correcting':!n.pose?'Paused':!c.bluetoothNeutralTolerance?'Disabled':
        n.error>c.bluetoothNeutralTolerance?'Outside zone':n.speed>c.bluetoothNeutralCutoff?'Moving':'Within zone';
      const text=[
        s.packet?['x','y','z','w'].map(k=>k+' '+value(s.packet[k],3)).join('  '):'Waiting for gyro',
        ['U','F','R'].map(f=>(s.faces[f]??'—')+' → '+f).join('   '),
        state+' · '+value(n.error)+'° / '+c.bluetoothNeutralTolerance+'° · gain '+c.bluetoothNeutralSpeed+'×',
        value(n.speed)+'°/s / '+c.bluetoothNeutralCutoff+'°/s cutoff · '+n.dwell+' / '+c.bluetoothNeutralDelay+' ms',
        g.source+' '+formatMove(g.face)+' · '+value(g.error)+'° from endpoint / ±'+c.bluetoothGestureTolerance+'°'+(g.landing?' · visual return':''),
        'Device level '+value(g.velocityLevel)+' (rise '+value(g.rawRise)+' / '+threshold+'); pose '+value(g.rate)+'°/s (rise '+value(g.rateRise)+' / '+g.rateThreshold+'°/s)'+(g.burstAge!=null?' · last burst '+value(g.burstAge/1000)+' s ago':''),
        'Wide '+(g.pending?.wideWindow??c.bluetoothWideWindow)+' ms · slice '+(g.pending?.sliceWindow??c.bluetoothSliceWindow)+' ms'+(g.pending?' · '+formatMove(g.pending.face)+' pending '+Math.round(g.pending.age)+' ms'+(g.pending.burst?' · burst matched':'')+(g.pending.aligned?' · endpoint matched':''):''),
        s.lastTurn?s.lastTurn.kind+' · '+formatMove(s.lastTurn.face)+' → '+(s.lastTurn.mapped==null?'queued':formatMove(s.lastTurn.mapped))+' · '+value(s.lastTurn.age/1000)+' s ago':'Waiting for a face turn',
        'Raw → calibrated '+value(degrees(s.raw,s.calibrated))+'° · calibrated → aligned '+value(degrees(s.calibrated,s.aligned))+'° · target → gamefield '+value(degrees(s.target,s.displayed))+'°'+(s.board==='Game' && c.bluetoothGyroSmoothing?' · '+(g.settling?'return '+c.bluetoothGestureTightness+'×':'smoothing '+c.bluetoothGyroTightness+'×')+', '+c.bluetoothGyroResponse+' ms, '+c.bluetoothGyroSpeed+'°/s, '+c.bluetoothGyroAcceleration+'°/s²':''),
      ];
      text.forEach((v,i)=>{if(fields[i].textContent!==v)fields[i].textContent=v;});
    }
    timer=setTimeout(refresh,s.connected?60:350);
  }
  open.onclick=()=>{
    if(!fields)initialize();
    root.getElementById('settingsDialog').close();
    panel.hidden=false;close.focus();refresh();
  };
  close.onclick=()=>{panel.hidden=true;clearTimeout(timer);root.getElementById('bluetoothOpen').focus();};
  panel.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close.onclick();}
  });
  return {
    setPaused(value) {
      paused = value;
      if (paused) { drag = null; clearTimeout(timer); }
      else if (!panel.hidden) refresh();
    },
  };
}

