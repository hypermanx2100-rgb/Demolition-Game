import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld,advance } from '../physics.js';
import { createRecording,recordFrame,scoreRun } from '../run.js';
import { contactCues } from '../foley.js';

function drop(building,tokens,rhythm) {
  const world=createWorld({building,tokens,rhythm,cleared:['crate','bale']});
  const frame=events=>({bodies:world.bodies,rubble:world.rubble,events});
  const tape=createRecording(frame(world.opening.map(socket=>({type:'beat',socket,time:0}))));
  const cues=[],beats=[],clock=new Map();
  while (!world.settled) {
    advance(world);
    const events=world.impacts.filter(e=>e.type==='beat').map(e=>({...e,time:world.time}));
    beats.push(...events);
    cues.push(...contactCues(world.impacts,world.time,clock));
    recordFrame(tape,world.time,frame(events));
  }
  return {cues,beats,tape};
}

test('a Tuck run plays the surfaces that actually collide in each yard',()=>{
  for (const [yard,expected] of [['barn',['glass','hay','wood']],['tower',['concrete','glass','steel']]]) {
    const {cues}=drop(yard,['tuck'],'quick');
    assert.deepEqual([...new Set(cues.map(c=>c.material))].sort(),expected);
    assert.ok(cues.some(c=>c.ground) && cues.some(c=>!c.ground));
  }
});

test('the arcade supports three moves and awards Encore only for distinct beats',()=>{
  for (const [rhythm,ticks] of [['duet',[]],['quick',[27,54]],['late',[54,108]]]) {
    const {beats,tape}=drop('arcade',['tuck','sweep','pop'],rhythm);
    assert.deepEqual(beats.map(e=>Math.round(e.time*60)),ticks);
    assert.deepEqual(beats.map(e=>e.socket),rhythm==='duet'?[]:['sweep','pop']);
    const score=scoreRun(tape,{usedTokens:3,tokenLimit:3});
    assert.equal(score.totalPieces,5);
    assert.equal(score.bonuses.find(b=>b.id==='encore').points,rhythm!=='duet'&&score.clean ? 200 : 0);
    if (rhythm==='quick') { assert.equal(score.down,5); assert.equal(score.total,1350); }
  }
});
