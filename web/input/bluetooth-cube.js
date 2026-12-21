import {moveLabels,explorerMoveLabels} from '../engine/coordinates.js';
import {multiply, quaternion, matrix, distance, identity} from './orbit-math.js';
import {cubeQuaternion} from './cube-reports.js';
import {calibrationFrame} from './cube-calibration.js';
import {createSlicePairing, pairedSlice, correctedFace} from './slice-pairing.js';
import {createGyroNeutral} from './gyro-neutral.js';
import {createGyroSmoothing} from './gyro-smoothing.js';
import {wideFromFace,sliceReturnAligned,gestureEndpoint} from './wide-turns.js';

export function faceMoves(notation, labels = moveLabels) {
  const match = /^([URFDLB])(['2]?)$/.exec(notation);
  if (!match) return [];
  const move = labels.indexOf(match[1]);
  return match[2] === '2' ? [move, move] : [move + (match[2] === "'" ? 15 : 0)];
}

const inverse = q => [-q[0],-q[1],-q[2],q[3]];

/** Device/session ownership; all game mutations go through the supplied command. */
export function createBluetoothCube({connect, cancelConnect, availability, play, active, explorerTurnTarget = () => null, packingNeutral = () => false, orientation, rotate, status, now = () => performance.now(), sliceWindow = () => 0, wideWindow = () => 0, wideSensitivity, gestureTolerance, neutralTolerance = () => 10, neutralDelay = () => 125, neutralSpeed = () => 2.5, neutralCutoff = () => 6, smoothing = () => true, gestureTightness = () => 2, smoothingTightness, smoothingResponse, smoothingSpeed, smoothingAcceleration, requestFrame = globalThis.requestAnimationFrame?.bind(globalThis), cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis), setTimer, cancelTimer}) {
  let mode = 'manual', connection, subscription, generation = 0, connecting = false;
  let queue = [], draining = false, reference, base;
  let paused = false, acceptFrom=-Infinity;
  const hasBoard = () => !paused && (active() || !!explorerTurnTarget());
  let playing = false;
  let correction = [0,0,0,1];
  let calibration = 'disconnected', faces = {}, capture = null, dragged = false, latestGyro, frame;
  let calibrationKind = 'full', calibrationStep = 0, awaitingUndo = false, savedNeutral;
  let sensorPacket, sampleTime, lastTurn;
  // Some decoders discover motion only after the first orientation report.
  // Freeze that decision when U/F/R completes so play never changes mode mid-turn.
  let motion = false;
  const report = message => status({mode, motion, connecting, connected:!!connection, message,
    calibration, calibrationKind, calibrationStep, awaitingUndo, faces:{...faces}, capture, dragged});
  const neutralOptions = {tolerance:neutralTolerance, delay:neutralDelay, speed:neutralSpeed, cutoff:neutralCutoff};
  const neutral = createGyroNeutral(neutralOptions);
  const smooth = createGyroSmoothing({tightness:smoothingTightness,response:smoothingResponse,speed:smoothingSpeed,acceleration:smoothingAcceleration});
  let animationFrame=null, lastFrame=null, smoothStarted=false, smoothTarget, settleUntil=0;
  const stopSmoothing = () => {
    if(animationFrame!==null)cancelFrame?.(animationFrame);
    animationFrame=lastFrame=null; smoothStarted=false; settleUntil=0;
  };
  function animateGyro(time){
    animationFrame=null;
    if(!active()||calibration!=='ready'||!connection){stopSmoothing();return;}
    if(!smoothing()){rotate(matrix(smoothTarget));stopSmoothing();return;}
    const dt=lastFrame===null?0:(time-lastFrame)/1000;lastFrame=time;
    const result=now()<settleUntil ? smooth.settle(dt,gestureTightness()) : smooth.step(dt);rotate(matrix(result.pose));
    if(!result.done)animationFrame=requestFrame(animateGyro);
    else lastFrame=null;
  }
  function presentGyro(target){
    smoothTarget=target;
    if(!smoothing()||!requestFrame){stopSmoothing();rotate(matrix(target));return;}
    if(!smoothStarted){smooth.reset(quaternion(orientation()));smoothStarted=true;}
    smooth.target(target);
    if(animationFrame===null)animationFrame=requestFrame(animateGyro);
  }
  const recenter = () => { reference = base = smoothTarget = null; neutral.reset(); stopSmoothing(); };
  // Presentation follows recognition immediately, even while the engine is
  // animating. Logical mapping advances only after the engine accepts a move.
  let visualCorrection=correction, inFlightCorrection, landing;
  const clear = () => {
    queue=[]; pairing.clear(); landing=null;
    visualCorrection=inFlightCorrection ?? correction;
  };
  function enqueue(command) {
    if (queue.length >= 64) { clear(); report('Too many pending turns. Queue cleared; turn more slowly.'); return; }
    lastTurn={face:command.moves[0],received:command.received,kind:command.wide?'Wide':
      command.moves.length===2 && !command.target?'Slice':'Face',start:command.start ?? (latestGyro && frame ? calibratedSample(latestGyro) : null),
      correction:visualCorrection,mapped:null};
    command.diagnosticTurn=lastTurn;
    if(motion && latestGyro && reference && (command.wide || (!command.target && command.moves.length===2))){
      const face=command.moves[0];
      const start=command.start ?? calibratedSample(latestGyro);
      lastTurn.start=start;
      const startDelta=multiply(inverse(calibratedSample(reference)),start);
      landing={face,start,wide:command.wide,waiting:command.confirmed===false,until:now()+command.window,
        pose:multiply(multiply(base,startDelta),visualCorrection)};
      visualCorrection=multiply(wideFromFace(face).rotation,visualCorrection);
      stopSmoothing(); settleUntil=landing.until+600/gestureTightness();
      neutral.pause(); updateGyro();
    }
    queue.push(command);
    void drain(generation);
  }
  const pairing = createSlicePairing({windowMs:sliceWindow,wideWindowMs:()=>motion?wideWindow():0,wideSensitivity,gestureTolerance,now,setTimer,cancelTimer,emit:command=>{
    if (!active() || calibration !== 'ready' || !connection) { clear(); return; }
    enqueue(command);
  }});
  const calibratedSample = q => multiply(inverse(frame.rotation),multiply(q,frame.rotation));
  function gyroDelta() {
    return multiply(inverse(frame.rotation), multiply(multiply(inverse(reference), latestGyro), frame.rotation));
  }
  function calibratedPose(faceCorrection) {
    return multiply(multiply(base,gyroDelta()),faceCorrection);
  }
  function updateGyro(sample = false) {
    if (!latestGyro || !frame) return;
    if (!reference) { reference = latestGyro; base = multiply(quaternion(orientation()),inverse(correction)); neutral.reset(quaternion(orientation())); }
    let pose = calibratedPose(visualCorrection);
    if(landing){
      const arrived=landing.wide || sliceReturnAligned(landing.face,landing.start,calibratedSample(latestGyro),gestureTolerance?.());
      if(arrived)landing.waiting=false;
      if(now()<=landing.until && (landing.waiting || arrived))pose=landing.pose;
      else landing=null;
    }
    presentGyro(sample ? neutral.apply(pose,latestGyro,now()) : neutral.orient(pose));
  }
  async function disconnect(message = 'Disconnected. Select Connect to pair again.') {
    if(connecting)cancelConnect?.();
    generation++; inFlightCorrection=null; connecting = false;
    subscription?.unsubscribe(); subscription = null;
    const old = connection; connection = null; motion=false; clear(); recenter();
    lastTurn=sensorPacket=sampleTime=null;
    calibrationKind='full';calibrationStep=0;awaitingUndo=false;savedNeutral=null;calibration = 'disconnected'; faces = {}; capture = null; latestGyro = frame = null; report(message);
    try { await old?.disconnect(); } catch { report('Connection closed.'); }
  }
  async function drain(token) {
    if (draining) return;
    draining = true;
    try {
      while (queue.length && token === generation) {
        const {moves,wide,target,diagnosticTurn} = queue.shift();
        if (target) {
          if (target !== explorerTurnTarget()) continue;
          playing = true;
          try {
            const logical=correctedFace(moves[0],correction);
            diagnosticTurn.mapped=logical;
            const packingMove=explorerMoveLabels.indexOf(moveLabels[logical%15])+(logical>=15?15:0);
            if (!await target.performTurn(packingMove) && target === explorerTurnTarget()) {
              clear();
              report('Explorer turn unavailable. Pending turns cleared.');
            }
          } finally { playing = false; }
          continue;
        }
        if (!active()) { clear(); break; }
        const mapped = moves.map(move=>correctedFace(move,correction));
        const pair = mapped.length===2 ? pairedSlice(...mapped) : wide ? wideFromFace(mapped[0]) : null;
        const move = pair ? pair.move : mapped[0];
        diagnosticTurn.mapped=move;
        const commandFrame = frame;
        inFlightCorrection=pair ? multiply(correction,pair.rotation) : correction;
        let accepted;
        playing = true;
        try { accepted = await play(move); } finally { playing = false; }
        if (token !== generation) break;
        if (!accepted) { inFlightCorrection=null; clear(); stopSmoothing(); if(active())updateGyro(); report('Turn unavailable under the current game rules. Pending turns cleared.'); break; }
        if (pair && frame === commandFrame && calibration === 'ready') {
          correction = inFlightCorrection;
        }
        inFlightCorrection=null;
      }
    } catch (error) {
      if (token === generation) { inFlightCorrection=null; clear(); stopSmoothing(); if(active())updateGyro(); report(`Turn failed: ${error.message}`); }
    } finally {
      inFlightCorrection=null; draining = false;
      if (token !== generation && queue.length) void drain(generation);
      else if (!active()) clear();
    }
  }
  function promptCalibration() {
    const face=['U','F','R'][calibrationStep];
    const total=motion && calibrationKind==='full'?4:3;
    report(awaitingUndo ? `Step ${calibrationStep+1}/${total}: undo that ${face} turn (${face}').`
      : `Step ${calibrationStep+1}/${total}: turn your ${face==='U'?'top':face==='F'?'front':'right'} face clockwise (${face}), then undo it. Keep the same grip.`);
  }
  function neutralStep() {
    calibrationStep=3; capture=null; dragged=false; latestGyro=null;
    // Camera lies on +Z. F is -Z, so half a turn about Y faces F toward
    // the camera with U (+Y) toward the ceiling.
    rotate(matrix([0,1,0,0]));
    report('Step 4/4: hold the calibrated U face up, F forward and R right. Drag either cube to edit your natural angle, then confirm. Use Roll to adjust tilt.');
  }
  function finishFaces() {
    const selected=calibrationFrame(faces);
    if(!selected){faces={};calibrationStep=0;awaitingUndo=false;promptCalibration();return;}
    // Some models share an adapter that initially advertises motion for
    // the whole family. Six calibration turns without a pose still allow play.
    if(connection.capabilities && (!latestGyro||connection.capabilities.gyroscope===false))motion=false;
    if(!motion) {
      frame=selected; correction=[0,0,0,1]; clear(); recenter();
      calibration='ready'; capture=null;
      report('Face mapping ready. Drag the view to adjust the camera.');
      return;
    }
    if(calibrationKind==='ufr') {
      // Rebase at the visible pose when the face basis changes. Retain the
      // previously saved neutral angle; no gyro pose-edit step is required.
      frame=selected;reference=latestGyro;base=quaternion(orientation());
      correction=[0,0,0,1];neutral.reset(savedNeutral);stopSmoothing();clear();
      calibration='ready';capture=null;
      report('UFR mapping reset. Your saved neutral angle is unchanged.');
    } else { frame=selected;neutralStep(); }
  }
  function calibrationMove(move) {
    if(calibrationStep>=3)return;
    const logical=['U','F','R'][calibrationStep];
    if(awaitingUndo){
      if(move!==faces[logical]+"'"){report(`Undo the recorded ${logical} turn on the same face before continuing. Restore any accidental turns first.`);return;}
      awaitingUndo=false;calibrationStep++;
      if(calibrationStep===3)finishFaces();else promptCalibration();
      return;
    }
    if(!/^[URFDLB]$/.test(move)){report(`Start with one clockwise ${logical} quarter-turn. Restore any accidental turns first.`);return;}
    const proposed={...faces,[logical]:move};
    // Reject repeated/opposite/mirrored face assignments before accepting them.
    const candidates='UDFBRL';
    const valid=[...candidates].some(U=>[...candidates].some(F=>[...candidates].some(R=>
      Object.entries(proposed).every(([k,v])=>({U,F,R})[k]===v)&&calibrationFrame({U,F,R}))));
    if(!valid){report('That face is inconsistent with the previous faces. Undo that turn, keep the same grip, and try the requested face again.');return;}
    faces=proposed;awaitingUndo=true;promptCalibration();
  }
  function startCalibration(kind) {
    if(!connection)return false;
    if(playing){report('Wait for the current turn to finish, then select reset again.');return false;}
    if(kind==='gyro'&&!motion)return false;
    if(kind!=='full'&&(!frame||(motion&&!savedNeutral)))return false;
    lastTurn=smoothTarget=null;clear();stopSmoothing();neutral.pause();calibrationKind=kind;
    calibration='pending';calibrationStep=0;awaitingUndo=false;capture=null;dragged=false;
    if(kind!=='gyro')faces={};
    report('Close the connection panel to continue cube calibration.');
    return true;
  }
  function beginCalibration() {
    if (!connection || calibration !== 'pending' || !hasBoard() || playing) return;
    clear(); stopSmoothing(); calibration = 'calibrating';
    if (calibrationKind === 'gyro') neutralStep();
    else promptCalibration();
  }
  function event(e, token) {
    if (token !== generation || mode !== 'bluetooth') return;
    if (e.type === 'DISCONNECT') { void disconnect('Cube disconnected. Select Connect to reconnect.'); return; }
    if (paused || e.capturedAt<acceptFrom) return;
    if (e.type === 'GYRO') {
      if(!motion && (calibration==='ready'||connection?.capabilities?.gyroscope===false))return;
      const sample=e.pose??cubeQuaternion(e.quaternion);
      if(sample){
        motion=true;
        latestGyro=sample;sensorPacket=e.quaternion;sampleTime=e.capturedAt??now();
      }
      else {
        if(calibration==='ready' && active() && latestGyro && e.velocity)
          pairing.gyro(calibratedSample(latestGyro),e.velocity,false,e.capturedAt);
        return;
      }}
    if (calibration !== 'ready') {
      if (calibration === 'pending') { beginCalibration(); return; }
      if (calibration === 'calibrating' && hasBoard() && e.type === 'MOVE') calibrationMove(e.move);
      return;
    }
    if (!active()) {
      const target = explorerTurnTarget();
      if (!target) clear();
      else if (e.type === 'MOVE') {
        const moves = faceMoves((frame.mapping[e.move?.[0]] || '') + (e.move?.slice(1) || ''));
        for (const move of moves) enqueue({target, moves:[move], received:now()});
      }
      if (target && e.type === 'GYRO' && reference) {
        const pose = calibratedPose(correction);
        // Keep the learned camera alignment across views. This preference
        // controls whether resting in a packing view can refine it further.
        if(packingNeutral())rotate(matrix(neutral.apply(pose,latestGyro,now())));
        else { neutral.pause(); rotate(matrix(neutral.orient(pose))); }
      } else if(!target)neutral.pause();
      stopSmoothing();
      return;
    }
    if (e.type === 'MOVE') {
      const moves = faceMoves((frame.mapping[e.move?.[0]] || '') + (e.move?.slice(1) || ''));
      pairing.push(moves,e);
    } else if (e.type === 'GYRO') {
      pairing.gyro(calibratedSample(latestGyro),e.velocity,true,e.capturedAt);
      updateGyro(true);
    }
  }
  // Read-only projection of the same frames used by recognition and presentation.
  // The UI requests this only while its monitor is visible.
  function diagnostics(previewFace=0){
    const tracking=calibration==='ready' && latestGyro && reference && base && frame;
    const game=!!connection && active();
    const board=game || (!!connection && !!explorerTurnTarget());
    const gesture=pairing.diagnostics(),alignment=neutral.diagnostics();
    const recent=lastTurn && now()-lastTurn.received<=2000 ? lastTurn : null;
    const turn=gesture.pending || recent;
    const sample=tracking ? calibratedSample(latestGyro) : null;
    const start=turn?.start ?? (tracking?calibratedSample(reference):identity);
    const face=turn?.face ?? previewFace;
    const origin=tracking ? multiply(base,inverse(calibratedSample(reference))) : identity;
    const faceCorrection=!tracking ? identity : gesture.pending ? visualCorrection : recent?.correction ?? visualCorrection;
    const toField=q=>multiply(multiply(origin,q),faceCorrection);
    const endpoint=gestureEndpoint(face,start);
    const pose=tracking ? calibratedPose(visualCorrection) : null;
    const aligned=pose && neutral.orient(pose);
    const target=game ? smoothTarget : aligned;
    return {mode,connected:!!connection,calibration,faces:{...faces},
      board:!board?'Paused':game?'Game':'Packing',raw:latestGyro??null,
      packet:latestGyro && sensorPacket,sampleAge:latestGyro ? now()-sampleTime : null,
      calibrated:pose,neutral:alignment,aligned,
      target:tracking && board ? target : null,
      displayed:board ? quaternion(orientation()) : null,
      gesture:{...gesture,face,source:gesture.pending?'Pending face':recent?'Last '+recent.kind.toLowerCase():'Grip preview',
        endpoint:toField(endpoint),cursor:sample && toField(sample),
        error:sample ? distance(sample,endpoint)*180/Math.PI : null,
        landing:!!landing,settling:smoothStarted && now()<settleUntil},
      lastTurn:lastTurn && {kind:lastTurn.kind,face:lastTurn.face,mapped:lastTurn.mapped,age:now()-lastTurn.received}};
  }
  return {
    diagnostics,
    get mode() { return mode; },
    get animationBacklog() { return {playing, pending:queue.length, oldestAge:queue.length ? Math.max(0,now()-queue[0].received) : 0}; },
    get calibrating() { return calibration === 'calibrating'; },
    get adjustingNeutral() { return calibration === 'calibrating' && calibrationStep === 3; },
    beginCalibration,
    markDragged() { if (calibration === 'calibrating' && calibrationStep === 3 && !dragged) { dragged = true; report('Angle adjusted. Hold your physical cube in the matching natural pose and confirm.'); } },
    confirmCalibration() {
      if (calibration !== 'calibrating' || calibrationStep !== 3 || !hasBoard()) return false;
      if (!dragged) { report('Drag the displayed cube to edit your natural grip before confirming.'); return false; }
      if (!latestGyro) { report('Waiting for fresh orientation data. Gently move the physical cube, then confirm.'); return false; }
      reference = latestGyro; savedNeutral=quaternion(orientation());
      if(calibrationKind==='full')correction=[0,0,0,1];
      base=multiply(savedNeutral,inverse(correction)); neutral.reset(savedNeutral); stopSmoothing(); clear(); pairing.gyro(calibratedSample(latestGyro));
      capture = null; calibration = 'ready'; report('Cube calibrated. Ready to play.'); return true;
    },
    resetUfr() { const started=startCalibration('ufr');if(started)this.beginCalibration();return started; },
    resetGyro() { const started=startCalibration('gyro');if(started)this.beginCalibration();return started; },
    suspend() { acceptFrom=now(); clear(); neutral.pause(); stopSmoothing(); },
    setPaused(value) {
      if (paused === value) return;
      paused = value;
      if (paused) this.suspend();
      else {acceptFrom=now();beginCalibration();}
    },
    recalibrate() { return startCalibration('full'); },
    disconnect,
    setMode(value) {
      mode = value === 'bluetooth' ? value : 'manual';
      void disconnect(mode === 'manual' ? 'Manual controls active.' : 'Select Connect to pair your cube.');
    },
    async connect() {
      if (mode !== 'bluetooth' || connecting || connection) return;
      const token = ++generation;
      let stage = 'Opening Bluetooth picker';
      connecting = true; report('Choose your cube in the Bluetooth picker.');
      try {
        const next = await connect(message => {
          if (token !== generation) return;
          stage = message;
          report(message);
        });
        if (token !== generation) { await next.disconnect(); return; }
        connection = next; connecting = false; clear();
        motion=next.capabilities?.gyroscope!==false;
        calibrationKind='full';calibrationStep=0;awaitingUndo=false;calibration = 'pending'; latestGyro = null;
        subscription = next.events$.subscribe({next:e=>event(e,token), error:()=>{if(token===generation)void disconnect('Bluetooth stream failed. Reconnect your cube.');}, complete:()=>{if(token===generation)void disconnect('Cube disconnected.');}});
        report('Smartcube connected. Close the connection panel to calibrate.');
      } catch (error) {
        if (token !== generation) return;
        connecting = false;
        if(error?.name==='AbortError'){report('Pairing cancelled. Select Connect to try again.');return;}
        // NotFoundError also covers unavailable adapters and missing GATT services.
        // Preserve the browser's actual error instead of assuming the user cancelled.
        const detail = `${error?.name || 'Error'}: ${error?.message || String(error)}`;
        const hint = error?.name === 'NotFoundError'
          ? ' If no picker appeared, open the app directly in Chrome or Edge and check site Bluetooth permissions and Windows Bluetooth.'
          : '';
        const message = error?.name==='Error' && error.message
          ? error.message : `Connection failed during ${stage}: ${detail}.${hint}`;
        report(message);
        // Diagnose after requestDevice so the picker keeps the click's user activation.
        try {
          if (await availability?.() === false && token === generation) {
            report(`${message} This browser reports Bluetooth unavailable; check the adapter and browser access.`);
          }
        } catch { /* Availability is optional; keep the original connection error. */ }
      }
    },
  };
}
