import assert from 'node:assert/strict';
import test from 'node:test';
import { BARN, WORLD, advance, createWorld, prepBodies } from '../physics.js';
import { cloneSetup, createRecording, recordFrame, sampleRecording, scoreRun } from '../run.js';

import { panelScale } from '../fracture.js';
const transform = ({ x, y, a, vx, vy, va, pitch=0 }) => [x, y, a, vx, vy, va, pitch];
const prepare = token => ({ tokens: [token], cleared: ['crate', 'bale'] });

function capture(world) {
  return { bodies: world.bodies, rubble:world.rubble, events: world.impacts };
}

function rememberLivePose(world) {
  return {
    time: world.time,
    poses: world.bodies.map(transform),
    impacts: structuredClone(world.impacts),
    rubble: structuredClone(world.rubble),
  };
}

function play(setup) {
  const world = createWorld(setup);
  assert.equal(world.bodies.length, 17);
  assert.deepEqual(new Set(world.bodies.map(b => b.parentId || b.id)), new Set(BARN.map(b => b.id)));
  const recording = createRecording(capture(world));
  const observed = [rememberLivePose(world)];
  while (!world.settled) {
    assert.ok(world.time < 20, 'Run should finish within twenty seconds of simulation');
    advance(world);
    recordFrame(recording, world.time, capture(world));
    observed.push(rememberLivePose(world));
  }
  // Check the complete tape after the last tick. This also catches aliasing
  // bugs where the live solver mutates a previously captured body or event.
  for (const frame of observed) {
    const replay = sampleRecording(recording, frame.time);
    assert.deepEqual(replay.bodies.map(transform), frame.poses);
    assert.deepEqual(replay.events, frame.impacts);
    assert.deepEqual(replay.rubble,frame.rubble);
  }
  return { recording, score: scoreRun(recording, { usedTokens: setup.tokens.length }) };
}

test('Fractures appear on launch and carry independent poses from the intact mural', () => {
  const setup = prepare('pop');
  assert.deepEqual(prepBodies(setup), BARN);
  const world = createWorld(setup);
  const broken = world.bodies.filter(b => b.parentId);
  assert.equal(broken.filter(b=>b.kind==='wall').length,8);
  assert.equal(broken.filter(b=>b.kind==='roof').length,5);
  const area = polygon => Math.abs(polygon.reduce((sum,[x,y],i) => {
    const [u,v] = polygon[(i+1)%polygon.length];
    return sum+x*v-y*u;
  },0))/2;
  for (const parent of BARN.filter(b => b.kind === 'roof' || b.kind === 'wall')) {
    const parts = broken.filter(b => b.parentId === parent.id);
    const actualArea = parts.reduce((sum,b) => sum+area(b.face),0);
    assert.ok(Math.abs(actualArea-area(parent.points)) < .001);
    for (const b of parts) {
      assert.equal(b.x, parent.x+b.offsetX);
      assert.equal(b.y, parent.y+b.offsetY);
      assert.ok(b.area > 0 && b.face.length >= b.points.length);
    }
    assert.ok(new Set(parts.map(b => b.va)).size > 1);
  }
  for (let i=0;i<42;i++) advance(world);
  const roofs = broken.filter(b => b.kind === 'roof');
  assert.ok(Math.abs(roofs[0].a - roofs[2].a) > .15);
  assert.deepEqual(prepBodies(setup), BARN);
});

test('Try Again restores independent copies of the last fitted tokens and cleared props', () => {
  const liveSetup = prepare('tuck');
  const beforeFire = cloneSetup(liveSetup);
  liveSetup.tokens[0] = 'pop';
  liveSetup.cleared.length = 0;
  const retry = cloneSetup(beforeFire);
  assert.deepEqual(retry, prepare('tuck'));
  retry.tokens.splice(0, 1, 'sweep');
  retry.cleared.pop();
  assert.deepEqual(beforeFire, prepare('tuck'));
});

test('The Tuck and Pop jobs replay their actual poses and produce reproducible, distinct scores', () => {
  const runs = {};
  for (const token of ['tuck', 'pop']) {
    const setup = prepare(token);
    const first = play(setup);
    const again = play(cloneSetup(setup));
    assert.deepEqual(again.score, first.score, token + ' final score');
    assert.deepEqual(again.recording.frames, first.recording.frames, token + ' recorded trajectory');
    // On a 0.5x playback clock one tick of elapsed time samples the midpoint
    // between two recorded simulation ticks. Later samples must leave the tape intact.
    const tape = first.recording;
    const timeA = tape.frames[2].time;
    const timeB = tape.frames[3].time;
    const midpoint = sampleRecording(tape, (timeA + timeB) / 2);
    const a = sampleRecording(tape, timeA);
    const b = sampleRecording(tape, timeB);
    for (let i = 0; i < midpoint.bodies.length; i++) {
      const start = transform(a.bodies[i]), end = transform(b.bodies[i]);
      transform(midpoint.bodies[i]).forEach((v, k) => {
        assert.ok(Math.abs(v - (start[k] + end[k]) / 2) < 1e-9);
      });
    }
    assert.deepEqual(sampleRecording(tape, timeA), a);
    runs[token] = first;
  }

  const clean = runs.tuck.score;
  assert.ok(clean.clean && clean.noSpill && clean.spare);
  assert.deepEqual(clean.spillIds, []);
  assert.ok(clean.beddedInZone>0);
  const landingTape=runs.tuck.recording;
  const last=sampleRecording(landingTape,landingTape.duration);
  assert.equal(new Set(last.rubble.map(p=>p.id)).size,last.rubble.length);
  for (const deposit of last.rubble) {
    const landed=landingTape.frames.find(f=>f.presentation.rubble.some(p=>p.id===deposit.id));
    const before=sampleRecording(landingTape,landed.time-1e-8);
    assert.ok(before.bodies.some(b=>b.id===deposit.id));
    const after=sampleRecording(landingTape,landed.time);
    assert.ok(!after.bodies.some(b=>b.id===deposit.id));
    assert.deepEqual(after.rubble.find(p=>p.id===deposit.id),deposit);
    assert.ok(after.events.some(e=>e.type==='bed' && e.id===deposit.id));
  }
  assert.deepEqual(clean.bonuses.slice(0,3).map(b => b.points), [300, 200, 100]);

  assert.equal(clean.totalPieces,7);
  assert.equal(runs.pop.score.totalPieces,7);
  const spill = runs.pop.score;
  assert.ok(spill.spillIds.includes('roof'));
  assert.equal(spill.noSpill, false);
  assert.equal(spill.spare, false);
  const tape = runs.pop.recording;
  const roofs = sampleRecording(tape, tape.duration).bodies.filter(b => b.kind === 'roof');
  // The final gable and surviving panels rest edge-on, with recorded pitch.
  for (const panel of last.bodies.filter(b=>b.parentId)) assert.ok(panelScale(panel.pitch)<.16);
  const roofXs = roofs.flatMap(roof => roof.face.map(([x,y]) => roof.x + x*Math.cos(roof.a) - y*panelScale(roof.pitch)*Math.sin(roof.a)));
  assert.ok(Math.max(...roofXs) > WORLD.fenceX + 32, 'A visible portion of the settled roof must protrude past the fence');
  assert.ok(clean.total > spill.total);
  for (const {score} of Object.values(runs)) {
    assert.equal(score.base, score.down * 100);
    assert.equal(score.total, score.base + score.bonuses.reduce((sum, b) => sum + b.points, 0));
  }
});
