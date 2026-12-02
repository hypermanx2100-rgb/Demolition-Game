import { WORLD, socketsFor, PROPS, prepBodies as intactBodies, createWorld, advance } from './physics.js';
import { renderScene, scenePoint } from './art.js';
import { cloneSetup, createRecording, recordFrame, sampleRecording, scoreRun } from './run.js';
import { labelBeat, boomTiming, MAX_BOOM_MS } from './burst.js';
import { contactCues } from './foley.js';
import { createBench } from './bench.js';
import { boardLimit, boardSockets, freshBoard, planBoard, TOOLS, inletPath, tracePath, pinPoint } from './patchboard.js';
import { createSound } from './sound.js';

const find = (id) => document.getElementById(id);
const canvas = find('yard');
const stage = find('stage');
const sound = createSound();
const yards={
  barn:{pips:2,drop:'Barn drop',objective:"Bring down the barn inside the drop zone. Mind the neighbor's fence."},
  tower:{pips:2,drop:'Tower drop',objective:'Pile eight floors into the drop zone. Watch the lower windows break into rubble.'},
  arcade:{pips:3,drop:'Arcade drop',objective:'Bring down four floors. Play three separate beats for the Encore.'},
};
const patched=s=>s.layout==='board';
const capacity=s=>patched(s)?boardLimit(s.building):yards[s.building].pips;
const fitted=s=>patched(s)?s.board.pieces.map(p=>p.id):s.tokens;
const STEP = 1 / 60;
const FUSE_TIME = 1.8;
const freshSetup = (building='barn') => ({
  building,layout:building==='tower'?'board':'classic',board:freshBoard(),tokens:[],cleared:PROPS.map(p=>p.id),opened:[],closeUp:false,
  jumbo:false,flipped:false,rhythm:'quick',
});
const usedPips = s => patched(s) ? s.board.pieces.length : s.tokens.length * (s.jumbo ? capacity(s) : 1);
const yardParam=new URL(location.href).searchParams.get('yard');
const initialBuilding = Object.hasOwn(yards,yardParam) ? yardParam : 'barn';
const benches = new Map();
const phases = ['prep', 'countdown', 'run', 'results', 'replay'];
const phaseLabels = {
  prep: 'Prep mode', countdown: 'Fuse lit', run: 'Live tumble',
  results: 'Job complete', replay: 'Recorded replay',
};
const readPref = (key, fallback) => {
  try {
    const saved = localStorage.getItem('plunger-yard.' + key);
    return saved === null ? fallback : saved === 'true';
  } catch { return fallback; }
};
const writePref = (key, value) => {
  try { localStorage.setItem('plunger-yard.' + key, String(value)); } catch {}
};

let phase = 'prep';
let setup = freshSetup(initialBuilding);
let preparation = null;
let prepEditor=null;
let chosen = null;
let removing = false;
let world = null;
let recording = null;
let score = null;
let effects = [];
let prepBodies = [];
let pose = null;
let countdown = 0;
let accumulator = 0;
let playhead = 0;
let displayTime = 0;
let lastBeatTime = 0;
let speed = 1;
let tallyTime = 0;
let shown = 0;
let lastTick = null;
let muted = readPref('muted', false);
let reduced = readPref('reduced', matchMedia('(prefers-reduced-motion: reduce)').matches);
let contactCursor=0;
const contactClock=new Map();
const isStack = () => setup.building!=='barn';
const sockets = () => patched(setup)?boardSockets(setup.building):socketsFor(setup.building);
const bench=createBench(()=>setup,message=>refreshPrep(message),cue=>{sound.unlock();sound.play(cue);});
let sequence=[];
const socketName = (id) => sockets().find((socket) => socket.id === id)?.label || id;

function announce(message) {
  find('status').textContent = message;
}

function preferences() {
  sound.setMuted(muted);
  find('mute').setAttribute('aria-pressed', String(muted));
  find('shake').setAttribute('aria-pressed', String(reduced));
  (find('mute-label') || find('mute')).textContent = muted ? 'Sound off' : 'Sound on';
  (find('shake-label') || find('shake')).textContent = reduced ? 'Shake reduced' : 'Reduce shake';
}

function setPhase(next) {
  if (!phases.includes(next)) return;
  sound.stopFoley();
  phase = next;
  document.body.dataset.phase = next;
  stage.dataset.phase = next;
  find('building').disabled = next!=='prep' && next!=='results';
  find('stage-phase').textContent = phaseLabels[next];
  find('prep-panel').hidden = next !== 'prep';
  find('run-panel').hidden = next !== 'countdown' && next !== 'run';
  find('results-panel').hidden = next !== 'results';
  find('replay-panel').hidden = next !== 'replay';
  find('inspect').hidden = next !== 'prep';
  find('tune-boom').disabled = next!=='prep' && next!=='results';
  find('skip').hidden = next !== 'countdown';
}

function refreshPrep(message) {
  const patch=patched(setup);
  message ||= patch?'Choose a token, then tap a snap point.':'Lift a panel to uncover its arrow socket.';
  document.body.dataset.yard=setup.building;
  document.body.dataset.layout=setup.layout;
  find('layout-choice').value=setup.layout;
  find('patch-bench').hidden=!patch;find('classic-bench').hidden=patch;
  find('patch-help').hidden=!patch;find('patch-feedback').hidden=!patch;
  if (patch) {
    sequence=planBoard(setup.board,setup.building);
    bench.sync();find('patch-feedback').textContent=message;
  }
  prepBodies = intactBodies(setup);
  find('building').value=setup.building;
  find('objective').textContent=yards[setup.building].objective;
  for (const id of Object.keys(yards)) find(id+'-scoring').hidden=setup.building!==id;
  find('run-heading').textContent=yards[setup.building].drop;
  find('size').options[1].textContent='Jumbo · '+capacity(setup)+' pips';
  find('token-count').textContent=(capacity(setup)-usedPips(setup))+' pips free';
  if (patch) find('token-count').textContent=(capacity(setup)-usedPips(setup))+' tokens free';
  find('prep-message').textContent = message;
  find('stage-hint').textContent = removing ? 'Tap a fitted token to remove it.'
    : chosen ? 'Choose an empty socket to move this token.' : setup.closeUp ? 'Tap a panel to lift it, then fit its token.' : 'Inspect the lower panels.';
  if (patch) {
    const active=setup.board.pieces.find(p=>p.id===bench.selected());
    find('stage-hint').textContent=active ? active.id+' · '+TOOLS[active.type]+(active.type==='pop'?' '+active.level:'')+' · '+(active.lane==='lead'?'Lead':'Echo')
      : setup.closeUp?'Tap a snap point to fit or edit.':'Tap a point or zoom in to place tokens.';
  }
  find('inspect').textContent=setup.closeUp ? 'Wide view' : patch?'Zoom in':'Inspect';
  find('inspect').setAttribute('aria-pressed',String(setup.closeUp));
  find('size').value=setup.jumbo ? 'jumbo' : 'small';
  find('rhythm').value=setup.rhythm;
  find('rhythm').disabled=setup.jumbo;
  find('flip').setAttribute('aria-pressed',String(setup.flipped));
  find('flip').textContent=setup.flipped ? 'Mirrored' : 'Flip arrows';
  find('prep-panel').classList.toggle('mirrored',setup.flipped);
  find('remove').setAttribute('aria-pressed', String(removing));
  for (const button of document.querySelectorAll('[data-action="socket"]')) {
    const id = button.dataset.socket;
    const installed = setup.tokens.includes(id);
    button.setAttribute('aria-pressed', String(installed));
    const open=setup.opened.includes(id);
    const state=!open ? 'Lift panel' : !installed ? 'Fit token' : setup.jumbo ? 'Jumbo' : setup.rhythm==='duet' ? 'Fitted' : 'Beat '+(setup.tokens.indexOf(id)+1);
    button.querySelector('small').textContent=state;
    button.setAttribute('aria-label',socketName(id)+', '+state);
    button.dataset.selected = String(chosen === id);
    button.classList.toggle('selected', chosen === id);
  }
  announce(message);
  draw();
}

function editSocket(id) {
  if (phase !== 'prep' || !sockets().some((socket) => socket.id === id)) return;
  const occupied = setup.tokens.includes(id);
  const name = socketName(id);
  if (removing) {
    if (!occupied) return refreshPrep('That socket is empty. Tap a fitted token to remove it.');
    setup.tokens = setup.tokens.filter((socket) => socket !== id);
    removing = false;
    chosen = null;
    sound.play('remove');
    return refreshPrep(name + ' token returned to your tray.');
  }
  if (!setup.opened.includes(id)) {
    setup.opened.push(id);
    setup.closeUp=true;
    sound.play('clear');
    return refreshPrep(name+' panel open. Tap again to fit, or pick another panel.');
  }
  if (occupied) {
    chosen = chosen === id ? null : id;
    sound.play('place', 0.45);
    return refreshPrep(chosen ? name + ' selected. Tap an empty socket to move it.' : 'Token left in place.');
  }
  if (chosen) {
    const from = socketName(chosen);
    setup.tokens = setup.tokens.map((socket) => socket === chosen ? id : socket);
    chosen = null;
    sound.play('place');
    return refreshPrep('Moved ' + from + ' token to ' + name + '.');
  }
  if (usedPips(setup) >= capacity(setup)) {
    return refreshPrep('The tray is full. Move or remove a fitted token.');
  }
  setup.tokens.push(id);
  sound.play('place');
  refreshPrep(name + ' token fitted. Push the plunger when ready.');
}

function showStage() {
  const box = stage.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) {
    stage.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

function startCountdown() {
  if (phase !== 'prep') return;
  if (!fitted(setup).length) return refreshPrep('Fit a token to arm the plunger.');
  if (patched(setup) && !sequence.length) return refreshPrep('Echo is muted at the × peg. Lift that peg or assign a token to Lead.');
  preparation = cloneSetup(setup);
  prepEditor=patched(setup)?bench.snapshot():null;
  chosen = null;
  removing = false;
  countdown = FUSE_TIME;
  setPhase('countdown');
  find('stage-hint').textContent = 'Follow the spark.';
  find('run-message').textContent = 'The spark is on its way to the toy console.';
  announce('Fuse lit. Follow the spark or choose Skip fuse.');
  sound.play('place',.5);
  draw();
  showStage();
}

function liveFrame() {
  const t = world.time;
  const shake = effects.reduce((v, event) => {
    const age = t - event.time;
    return Math.max(v, Math.min(1, event.power) * Math.max(0, 1 - age / 0.25));
  }, 0);
  const ease = Math.min(1, t / 0.85);
  return {
    bodies: world.bodies, rubble:world.rubble, events: effects, crushed:world.crushed,
    rumble: world.settled ? 0 : Math.min(1,world.bodies.reduce((sum,b)=>
      sum+Math.min(240,Math.max(0,b.vy)+.24*Math.abs(b.vx)+Math.abs(b.va)*9),0)/
      (110*Math.max(8,prepBodies.length))),
    zoom: 1 - 0.055 * ease * (2 - ease),
    shake: Math.max(shake * 0.32, Math.pow(Math.max(0, 1 - t / 0.46), 1.6)),
  };
}

function recordedBeat(id,time) {
  const socket=sockets().find(s=>s.id===id);
  if (patched(preparation)) {
    const p=sequence.find(q=>q.id===id);
    return labelBeat({type:'beat',socket:id,x:socket.x,y:socket.y,time,power:1,compact:true,
      word:{arrow:'ZAP!',pop:'POW!',pixel:'BAM!'}[p.type]},p.type==='pop' && p.level===3);
  }
  const other=sockets().find(s=>s.id!==id && preparation.tokens.includes(s.id));
  const side=other ? Math.sign(socket.x-other.x) : 0;
  return labelBeat({type:'beat',socket:id,x:socket.x,y:socket.y,time,power:1},preparation.jumbo,side);
}

function displayEnd() {
  return Math.max(recording.duration,lastBeatTime+timing.durationMs/1000);
}

function launch() {
  if (phase !== 'countdown') return;
  world = createWorld(preparation);
  displayTime=0;
  lastBeatTime=0;
  effects=world.opening.map(id=>recordedBeat(id,0));
  accumulator = 0;
  playhead = 0;
  score = null;
  pose = liveFrame();
  recording = createRecording(pose);
  recording.contacts=[];
  contactClock.clear();
  setPhase('run');
  find('stage-hint').textContent = isStack() ? 'Watch the lower floors crumble.' : 'Keep the roof inside the fence!';
  const moves = world.opening.map(socketName).join(' + ');
  find('run-message').textContent = world.echo
    ? moves + ' plays first. ' + socketName(world.echo.id) + ' is up next.'
    : moves + ' fired. Watch where the pieces land.';
  if (patched(setup)) find('run-message').textContent=world.opening.length?'Lead is playing. Watch the signal box.':'The box is holding the Echo beat.';
  announce(yards[setup.building].drop+' launched.');
  if (world.opening.length) playBeatSound(world.opening);
  draw();
}

function playBeatSound(ids) {
  const big=patched(preparation) ? sequence.some(p=>ids.includes(p.id) && p.type==='pop' && p.level===3) : preparation.jumbo;
  sound.play(big?'jumbo':'launch');
}

function stepWorld() {
  // A long test hold can outlast the fall. Keep displaying the last pose.
  if (world.settled) {
    displayTime+=STEP;
    if (displayTime>=displayEnd()) finishRun();
    return;
  }
  advance(world);
  displayTime=world.time;
  const t = world.time;
  effects = effects.filter(event=>t-event.time < (event.type==='beat' ? MAX_BOOM_MS/1000 : 1.15));
  const cues=contactCues(world.impacts,t,contactClock);
  recording.contacts.push(...cues);
  sound.contacts(cues);
  const played=[];
  for (const hit of world.impacts) {
    const event={...hit,time:t};
    if (hit.type==='beat') {
      lastBeatTime=t;
      effects.push(recordedBeat(hit.socket,t));
      played.push(hit.socket);
      if (patched(setup)) {
        const p=sequence.find(q=>q.id===hit.socket);
        find('run-message').textContent=p.lane.toUpperCase()+' · '+TOOLS[p.type]+' at '+p.id;
      } else {
        find('run-message').textContent='Beat '+(preparation.tokens.indexOf(hit.socket)+1)+'! '+socketName(hit.socket)+' joined the tumble.';
      }
    } else {
      if (hit.type==='crush' || hit.type==='bed' || effects.length < 30) effects.push(event);
    }
  }
  if (played.length) playBeatSound(played);
  pose = liveFrame();
  recordFrame(recording, t, pose);
  if (world.settled && displayTime>=displayEnd()) finishRun();
}

function addLine(label, reason, amount, earned) {
  const row = document.createElement('div');
  row.className = 'score-row ' + (earned ? 'earned' : 'missed');
  const details = document.createElement('div');
  const name = document.createElement('strong');
  name.className = 'score-label';
  name.textContent = label;
  const note = document.createElement('small');
  note.className = 'score-reason';
  note.textContent = reason;
  details.append(name, note);
  const value = document.createElement('b');
  value.className = 'score-amount';
  value.textContent = amount ? '+' + amount : '0';
  row.append(details, value);
  find('score-lines').append(row);
}

function fillBonuses(count, audible) {
  while (shown < Math.min(count, score.bonuses.length)) {
    const bonus = score.bonuses[shown++];
    addLine(bonus.label, bonus.reason, bonus.points, bonus.points > 0);
    if (audible && bonus.points) sound.play('bonus', 0.6 + shown * 0.1);
  }
  const total = score.bonuses.slice(0, shown).reduce((sum, item) => sum + item.points, score.base);
  find('score-total').textContent = String(total);
  if (audible && shown === score.bonuses.length) announce('Job total ' + total + ' points.');
}

function showScore(animate) {
  setPhase('results');
  find('score-lines').replaceChildren();
  addLine(isStack()?'Floors down':'Barn down',score.down+' of '+score.totalPieces+(isStack()?' floors down.':' sections down.'),score.base,score.base>0);
  shown = 0;
  tallyTime = 0;
  find('result-title').textContent = score.spill ? 'Fence inspector incoming!' : score.clean ? 'That’ll stack.' : 'A little more tumble?';
  find('result-note').textContent = score.summary + (score.bedded ? ' Rubble in zone: '+score.beddedInZone+'/'+score.bedded+'.' : '');
  find('stage-hint').textContent = score.lucky ? '✦ Lucky Landing · roof flip in bounds'
    : score.spill ? 'Spill beyond the drop zone' : 'Debris at rest';
  fillBonuses(animate ? 0 : score.bonuses.length, false);
}

function finishRun() {
  score = scoreRun(recording, { usedTokens: usedPips(preparation), tokenLimit: capacity(preparation) });
  sound.play('finish');
  showScore(true);
  announce(find('result-title').textContent + ' ' + score.summary);
}

function replay() {
  if ((phase !== 'results' && phase !== 'replay') || !recording) return;
  setPhase('replay');
  contactCursor=0;
  playhead = 0;
  pose = sampleRecording(recording, 0);
  find('stage-hint').textContent = 'Watching the recorded tumble';
  syncSpeed();
  if (world.opening.length) playBeatSound(world.opening);
  announce('Replaying recorded body motion.');
  showStage();
  draw();
}

function syncSpeed() {
  const label = speed === 1 ? 'Speed 1×' : 'Speed ½×';
  (find('speed-label') || find('speed')).textContent = label;
  find('speed').setAttribute('aria-pressed', String(speed !== 1));
  find('speed').setAttribute('aria-label', label + '. Switch playback speed.');
}

function loadBench(next, message, bringIntoView=true,editor) {
  setup = cloneSetup(next);
  bench.reset(editor);
  prepEditor=null;
  preparation = null;
  world = null;
  pose = null;
  recording = null;
  score = null;
  effects = [];
  chosen = null;
  removing = false;
  speed = 1;
  setPhase('prep');
  refreshPrep(message);
  if (bringIntoView) showStage();
}

function rewind(full) {
  if (!full && !preparation) return;
  const next=full ? {...freshSetup(setup.building),layout:setup.layout} : preparation;
  loadBench(next, full ? 'Fresh setup. '+capacity(next)+(patched(next)?' tokens ready.':' pips ready.') : 'Setup restored. Change a single thing and try it.',true,full?null:prepEditor);
}

function draw() {
  if (!prepBodies.length) return;
  const editing = phase === 'prep' || phase === 'countdown';
  const frame = editing ? { bodies: prepBodies, events: [], zoom: 1, shake: 0 } : pose;
  if (!frame) return;
  const time = editing ? 0 : phase === 'replay' ? playhead : displayTime;
  if (isStack() && (phase==='run'||phase==='replay')) {
    const hint=(phase==='replay'?'Replay · ':'')+(frame.crushed||0)+(setup.building==='arcade'?' arcade bays crumbled':' wafer blocks crushed');
    if (find('stage-hint').textContent!==hint) find('stage-hint').textContent=hint;
  }
  renderScene(canvas, {
    ...frame, yard:setup.building,board:patched(setup)?setup.board:null,sequence,
    bodies:patched(setup) && !editing && time<(sequence[0]?.at || 0) ? prepBodies : frame.bodies,
    sockets:sockets().map(s=>setup.flipped ? {...s,dx:-s.dx} : s),
    opened:setup.opened, closeUp:phase==='prep' && setup.closeUp, jumbo:setup.jumbo,
    fuse:phase==='countdown' ? 1-countdown/FUSE_TIME : 0,
    placed: fitted(setup), phase, time, boomTiming:timing, reducedMotion:reduced, shake: reduced ? 0 : frame.shake,
    selectedSocket: patched(setup)?bench.selected():chosen, removing,
  });
}

function tick(timestamp) {
  const dt = lastTick === null ? 0 : Math.min((timestamp - lastTick) / 1000, 0.1);
  lastTick = timestamp;
  if (phase === 'countdown') {
    countdown -= dt;
    const progress=Math.min(1,1-countdown/FUSE_TIME);
    if (patched(setup)) {
      const point=tracePath(inletPath(setup.board),progress/.72).at(-1);
      const opening=sequence.find(p=>p.at===0);
      const u=Math.max(0,(progress-.72)/.28);
      sound.fuse(progress,point[0]+((opening?.x ?? point[0])-point[0])*u);
    } else {
      const target=sockets().find(s=>s.id===setup.tokens[0]);
      sound.fuse(progress,181+(target.x-181)*progress);
    }
    draw();
    if (countdown <= 0) launch();
  } else if (phase === 'run') {
    accumulator += dt;
    while (accumulator >= STEP && phase === 'run') {
      accumulator -= STEP;
      stepWorld();
    }
    if (phase==='run') sound.rumble(pose.rumble,isStack());
    draw();
  } else if (phase === 'replay') {
    const previousTime = playhead;
    const end=displayEnd();
    playhead = Math.min(end, playhead + dt * speed);
    pose = sampleRecording(recording, playhead);
    const beats=new Map();
    for (const hit of pose.events) if (hit.type==='beat' && hit.time>previousTime && hit.time<=playhead) {
      if (!beats.has(hit.time)) beats.set(hit.time,[]);
      beats.get(hit.time).push(hit.socket);
    }
    for (const ids of beats.values()) playBeatSound(ids);
    const start=contactCursor;
    while (contactCursor<recording.contacts.length && recording.contacts[contactCursor].time<=playhead) contactCursor++;
    if (start!==contactCursor) sound.contacts(recording.contacts.slice(start,contactCursor));
    sound.rumble(pose.rumble,isStack());
    const progress = find('replay-progress');
    if (progress) progress.value = playhead/end;
    draw();
    if (playhead >= end) {
      showScore(false);
      announce('Replay complete. ' + score.total + ' points.');
    }
  } else if (phase === 'results' && shown < score.bonuses.length) {
    tallyTime += dt;
    const due = Math.min(score.bonuses.length, Math.floor(tallyTime / 0.52));
    if (due > shown) fillBonuses(due, true);
  }
  if (previewStart!==null) drawBoomPreview(timestamp);
  requestAnimationFrame(tick);
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  sound.unlock();
  switch (button.dataset.action) {
    case 'socket': editSocket(button.dataset.socket); break;
    case 'inspect':
      if (phase==='prep') { setup.closeUp=!setup.closeUp; refreshPrep(patched(setup)?undefined:setup.closeUp?'Lift a panel to inspect its socket.':'Wide view. Tap Inspect to look closer.'); }
      break;
    case 'flip':
      if (phase==='prep') { setup.flipped=!setup.flipped; refreshPrep(setup.flipped?'Sideways arrows mirrored.':'Original arrow directions.'); }
      break;
    case 'remove':
      if (phase !== 'prep') break;
      chosen = null;
      removing = !removing;
      refreshPrep(removing ? 'Tap the fitted token you want to remove.' : 'Choose a socket.');
      break;
    case 'fire': startCountdown(); break;
    case 'skip': launch(); break;
    case 'replay': replay(); break;
    case 'speed':
      if (phase === 'replay') { speed = speed === 1 ? 0.5 : 1; syncSpeed(); }
      break;
    case 'again': rewind(false); break;
    case 'reset': rewind(true); break;
    case 'mute': muted = !muted; writePref('muted', muted); preferences(); break;
    case 'shake': reduced = !reduced; writePref('reduced', reduced); preferences(); draw(); break;
  }
});

canvas.addEventListener('click', (event) => {
  if (phase !== 'prep') return;
  sound.unlock();
  const p = scenePoint(canvas, event.clientX, event.clientY);
  if (!p) return;
  if (patched(setup)) {
    if (Math.abs(p.x-296)<=26 && p.y>=431 && p.y<=482) return startCountdown();
    if (find('patch-router').open) {
      for (let n=1;n<=4;n++) {const [x,y]=pinPoint(n);if(Math.hypot(p.x-x,p.y-y)<15) return bench.pin(n);}
    }
    const nearby=sockets().map(s=>({s,d:Math.hypot(s.x-p.x,s.y-p.y)})).sort((a,b)=>a.d-b.d)[0];
    if (nearby.d<=24) bench.pick(nearby.s.id);
    return;
  }
  const radius = Math.max(26, Math.min(60, 21 * WORLD.width / canvas.getBoundingClientRect().width));
  const targets = [];
  for (const socket of sockets()) {
    const distance = Math.hypot(p.x - socket.x, p.y - socket.y);
    if (distance <= radius) targets.push({ distance, socket });
  }
  const nearest = targets.sort((a, b) => a.distance - b.distance)[0];
  if (nearest?.socket) editSocket(nearest.socket.id);
});

find('layout-choice').addEventListener('change',event=>{
  if (phase!=='prep') return;
  setup.layout=event.target.value;setup.closeUp=false;chosen=null;removing=false;
  bench.reset();refreshPrep();
});
find('size').addEventListener('change',event=>{
  if (phase!=='prep') return;
  if (event.target.value==='jumbo' && setup.tokens.length>1) return refreshPrep('Leave one token fitted first. Jumbo uses the whole tray.');
  setup.jumbo=event.target.value==='jumbo';
  refreshPrep(setup.jumbo?'Jumbo uses the whole tray for one bigger arcade move.':'Small tokens use one pip each.');
});
find('rhythm').addEventListener('change',event=>{
  if (phase!=='prep') return;
  setup.rhythm=event.target.value;
  refreshPrep(setup.rhythm==='duet'?'Fitted tokens play together.':'Fit tokens in the order you want to hear each beat.');
});
find('building').addEventListener('change',event=>{
  if (phase!=='prep' && phase!=='results') return;
  benches.set(setup.building,cloneSetup(setup));
  const building=event.target.value;
  const saved=benches.get(building) || freshSetup(building);
  loadBench(saved,undefined,false);
  const url=new URL(location.href);
  if (isStack()) url.searchParams.set('yard',building); else url.searchParams.delete('yard');
  history.replaceState(null,'',url);
});

const boomDialog=find('boom-dialog');
const previewCanvas=find('boom-preview');
let timing=boomTiming();
try { timing=boomTiming(JSON.parse(localStorage.getItem('plunger-yard.boom-timing'))); } catch {}
let previewStart=null;

function syncBoomControls() {
  const {durationMs,speed,animationMs,minDurationMs}=timing;
  const duration=find('boom-duration'), rate=find('boom-speed');
  const durationText=durationMs.toLocaleString('en-US')+' ms';
  const rateText=speed+'×';
  duration.min=minDurationMs;
  duration.max=MAX_BOOM_MS;
  duration.value=durationMs;
  rate.value=speed;
  find('duration-value').textContent=durationText;
  find('rate-value').textContent=rateText;
  duration.setAttribute('aria-valuetext',durationText);
  rate.setAttribute('aria-valuetext',rateText+' normal speed');
  const motion=Math.round(animationMs);
  find('timing-split').textContent=motion+' ms animation + '+(durationMs-motion)+' ms hold';
}

function drawBoomPreview(now) {
  if (!boomDialog.open) return;
  const patch=patched(setup);
  const socket=patch ? sequence.find(p=>p.id===bench.selected()) || sequence[0] || boardSockets(setup.building)[5] : sockets().find(s=>s.id===setup.tokens[0]) || sockets()[0];
  const jumbo=patch ? socket.type==='pop' && socket.level===3 : setup.jumbo || !setup.tokens.length;
  const time=previewStart===null ? 0 : Math.max(0,(now-previewStart)/1000);
  if (time>=timing.durationMs/1000) previewStart=null;
  const beat=labelBeat({type:'beat',socket:socket.id,x:socket.x,y:socket.y,time:0,power:1,word:patch?({arrow:'ZAP!',pop:'POW!',pixel:'BAM!'}[socket.type] || 'BAM!'):undefined,compact:patch},jumbo);
  renderScene(previewCanvas,{
    yard:setup.building,board:patch?setup.board:null,sequence,phase:'prep',bodies:prepBodies,opened:[socket.id],placed:[socket.id],closeUp:true,
    sockets:patch?sockets():[setup.flipped ? {...socket,dx:-socket.dx} : socket],
    events:previewStart===null ? [] : [beat],time,shake:0,reducedMotion:reduced,boomTiming:timing,
  });
}

function applyBoomTiming(values) {
  timing=boomTiming(values);
  syncBoomControls();
  writePref('boom-timing',JSON.stringify({speed:timing.speed,durationMs:timing.durationMs}));
  previewStart=null;
  drawBoomPreview(performance.now());
}

find('tune-boom').addEventListener('click',()=>{
  syncBoomControls();
  boomDialog.showModal();
  drawBoomPreview(performance.now());
});
boomDialog.addEventListener('close',()=>{ previewStart=null; });
for (const input of [find('boom-duration'),find('boom-speed')]) {
  input.addEventListener('input',()=>applyBoomTiming({
    durationMs:find('boom-duration').valueAsNumber,speed:find('boom-speed').valueAsNumber,
  }));
  input.addEventListener('change',()=>{ previewStart=performance.now(); });
}
find('timing-defaults').addEventListener('click',()=>{
  applyBoomTiming();
  previewStart=performance.now();
});
find('preview-boom').addEventListener('click',()=>{
  sound.unlock();
  const candidate=sequence.find(p=>p.id===bench.selected()) || sequence[0];
  const jumbo=patched(setup)?candidate?.type==='pop' && candidate.level===3:setup.jumbo || !setup.tokens.length;
  sound.play(jumbo?'jumbo':'launch');
  previewStart=performance.now();
  drawBoomPreview(previewStart);
});
new ResizeObserver(()=>drawBoomPreview(performance.now())).observe(previewCanvas);

document.addEventListener('visibilitychange', () => { lastTick = null; if (document.hidden) sound.stopFoley(); });
new ResizeObserver(draw).observe(canvas);
setPhase('prep');
preferences();
refreshPrep();
requestAnimationFrame(tick);
