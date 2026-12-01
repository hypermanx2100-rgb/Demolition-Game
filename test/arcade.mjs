import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, createWorld } from '../physics.js';
import { createRecording, recordFrame, sampleRecording, scoreRun } from '../run.js';

const prep = (tokens, settings = {}) => ({ tokens, cleared: ['crate', 'bale'], ...settings });
const poses = world => world.bodies.map(b => [b.x, b.y, b.a, b.vx, b.vy, b.va]);
const frame = world => ({ bodies: world.bodies, events: world.impacts, rubble: world.rubble });

for (const [rhythm, echoTick] of [['quick', 27], ['late', 54]]) {
  test(rhythm + ' echo changes the live fall exactly on its recorded beat', () => {
    const world = createWorld(prep(['sweep', 'pop'], { rhythm }));
    const solo = createWorld(prep(['sweep']));
    assert.deepEqual(world.opening, ['sweep']);
    const recording = createRecording(frame(world));
    let echoes = 0;
    for (let tick = 1; tick <= echoTick + 30; tick++) {
      advance(world);
      advance(solo);
      if (tick < echoTick) assert.deepEqual(poses(world), poses(solo));
      const hits = world.impacts.filter(hit => hit.type === 'beat');
      echoes += hits.length;
      if (tick === echoTick) {
        assert.deepEqual(hits.map(hit => hit.socket), ['pop']);
        assert.notDeepEqual(poses(world), poses(solo));
      }
      recordFrame(recording, world.time, frame(world));
      const playback = sampleRecording(recording, world.time);
      assert.deepEqual(poses(playback), poses(world));
      assert.deepEqual(playback.events, world.impacts);
    }
    assert.equal(echoes, 1);
    const time = recording.frames[echoTick].time;
    assert.ok(!sampleRecording(recording, time - .001).events.some(e => e.type === 'beat'));
    assert.ok(sampleRecording(recording, time + .001).events.some(e => e.type === 'beat'));
  });
}

test('Together and the single jumbo move do not enqueue an echo', () => {
  const duet = createWorld(prep(['tuck', 'pop'], { rhythm: 'duet' }));
  assert.deepEqual(new Set(duet.opening), new Set(['tuck', 'pop']));
  assert.equal(duet.echo, null);
  const small = createWorld(prep(['pop']));
  const big = createWorld(prep(['pop'], { jumbo: true, flipped: true, rhythm: 'late' }));
  assert.equal(big.echo, null);
  assert.ok(small.bodies.some(b => Math.abs(b.vx) > 1));
  for (const [i, b] of big.bodies.entries()) {
    const source = small.bodies[i];
    assert.equal(b.id, source.id);
    assert.ok(Math.abs(b.vx + 1.45 * source.vx) < 1e-8);
    assert.ok(Math.abs(b.vy - 1.45 * source.vy) < 1e-8);
  }
});

test('Low Pile awards a low, in-zone tower finish and withholds the bonus on a spill', () => {
  for (const [token, inZone] of [['tuck', true], ['pop', false]]) {
    const world = createWorld(prep([token], { building: 'tower' }));
    const recording = createRecording(frame(world));
    while (!world.settled) {
      assert.ok(world.time < 40);
      advance(world);
      recordFrame(recording, world.time, frame(world));
    }
    const score = scoreRun(recording, { usedTokens: 1 });
    const bonus = score.bonuses.find(b => b.id === 'lowPile');
    assert.ok(parseInt(bonus.reason, 10) <= 55);
    assert.equal(score.noSpill, inZone);
    assert.equal(bonus.points, inZone ? 150 : 0);
    assert.equal(score.total, inZone ? 1550 : 1100);
  }
});
