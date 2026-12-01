import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, advance, prepBodies, WORLD } from '../physics.js';
import { buildTower } from '../tower.js';
import { createRecording, recordFrame, sampleRecording, scoreRun } from '../run.js';

const setup = {building:'tower',tokens:['tuck'],cleared:['crate','bale']};
const frame = world => ({bodies:world.bodies,rubble:world.rubble,events:world.impacts,crushed:world.crushed});
const pose = b => [b.id,b.x,b.y,b.a,b.vx,b.vy,b.va,b.wear||0];

test('An unloaded wafer survives, while additional resting tiles can crush it under gravity alone', () => {
  const noToken = {...setup,tokens:[]};
  for (const [rows,expected] of [[[1],false],[[1,1,1,1,1],true]]) {
    const world=createWorld(noToken,buildTower(rows));
    let folded=false;
    while (!world.settled) {
      advance(world);
      folded ||= world.bodies.some(b=>b.kind==='wafer' && b.wear>.05 && b.wear<1);
    }
    assert.equal(world.crushed>0,expected);
    assert.equal(folded,expected);
    assert.equal(world.bodies.filter(b=>b.kind==='tile').length,rows.length);
    assert.equal(world.bodies.filter(b=>b.kind==='crumb').length+world.rubble.length,2*world.crushed);
  }
});

test('Tuck compacts the tower in its footprint and replay restores every topology transition', () => {
  const world=createWorld(setup);
  const intact=prepBodies(setup);
  const tiles=world.bodies.filter(b=>b.kind==='tile');
  const crown=tiles.find(b=>b.crown);
  const startY=crown.y;
  const recording=createRecording(frame(world));
  const observed=[];
  const breaks=[];
  let previous=world.crushed;
  while (!world.settled) {
    advance(world);
    recordFrame(recording,world.time,frame(world));
    observed.push({t:world.time,poses:world.bodies.map(pose)});
    if (world.crushed>previous) {
      breaks.push(world.time);
      previous=world.crushed;
    }
  }
  assert.ok(world.time<15,'Pile reached natural rest');
  assert.ok(breaks.length>2 && breaks.at(-1)-breaks[0]>.2,'Material failed progressively');
  assert.ok(crown.y-startY>140,'Roof dropped into the pile');
  assert.ok(Math.abs(crown.x-473)<100,'Roof landed near its starting column');
  assert.ok(tiles.every(b=>b.bounds[0]>=WORLD.zoneLeft-2 && b.bounds[2]<=WORLD.zoneRight+2));
  assert.equal(world.bodies.filter(b=>b.kind==='crumb').length+world.rubble.length,world.crushed*2);
  for (const step of observed) {
    assert.deepEqual(sampleRecording(recording,step.t).bodies.map(pose),step.poses);
  }
  for (const t of breaks) {
    const justBefore=sampleRecording(recording,t-1e-7);
    const after=sampleRecording(recording,t);
    assert.ok(after.bodies.length+after.rubble.length>justBefore.bodies.length+justBefore.rubble.length);
    assert.ok(after.crushed>justBefore.crushed);
    assert.ok(after.events.some(e=>e.type==='crush'));
  }
  const outcome=scoreRun(recording,{usedTokens:1});
  assert.equal(outcome.totalPieces,8);
  assert.equal(outcome.crushed,world.crushed);
  assert.ok(outcome.clean && outcome.noSpill);
  assert.deepEqual(prepBodies(setup),intact);
});
