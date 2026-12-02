import assert from 'node:assert/strict';
import test from 'node:test';
import { boardSockets, boardLimit, freshBoard, pieceBand, pieceAccent, planBoard, restPin, tracePath, inletPath, dockPoint } from '../patchboard.js';
import { createWorld,advance } from '../physics.js';
import { createRecording,recordFrame,sampleRecording } from '../run.js';

const token=(id,changes={})=>({id,type:'arrow',dir:0,level:1,lane:'lead',...changes});
const setup=(pieces,settings={})=>({building:'tower',layout:'board',cleared:['crate','bale'],board:{...freshBoard(),pieces,...settings}});
const frame=w=>({bodies:w.bodies,rubble:w.rubble,events:w.impacts.map(e=>({...e,time:w.time})),crushed:w.crushed});

test('all eight arrows and all three bounce levels change matching symbol velocities',()=>{
  for (const yard of ['barn','tower','arcade']) assert.equal(new Set(boardSockets(yard).map(s=>s.id)).size,12);
  assert.equal(boardLimit('tower'),6);
  const [s,t]=boardSockets('tower');
  for (let dir=0;dir<8;dir++) {
    const world=createWorld(setup([token(s.id,{dir})]));
    const b=world.bodies.find(b=>pieceBand(b)===s.band);
    const speed=pieceAccent(b)===s.accent ? 170*1.42 : 170;
    assert.ok(Math.abs(b.vx-speed*Math.sin(dir*Math.PI/4))<1e-8);
    assert.ok(Math.abs(b.vy+speed*Math.cos(dir*Math.PI/4))<1e-8);
    assert.ok(world.bodies.filter(b=>pieceBand(b)===t.band).every(b=>b.vx===0 && b.vy===0));
  }
  const sameBand=boardSockets('tower').find(p=>p.band===s.band && p.accent!==s.accent);
  const launch=id=>createWorld(setup([token(id)])).bodies.map(b=>b.vy);
  assert.notDeepEqual(launch(s.id),launch(sameBand.id));
  const jump=[1,2,3].map(level=>-createWorld(setup([token(t.id,{type:'pop',level})])).bodies.find(b=>pieceBand(b)===t.band).vy);
  assert.ok(jump[0]>0 && jump[0]<jump[1] && jump[1]<jump[2]);
});

test('two lanes follow the programmed clock, including simultaneous openings and echoes',()=>{
  const pieces=['A1','B2','C3','C2','D2','D1'].map((id,i)=>token(id,{lane:i<3?'lead':'echo'}));
  for (const gap of [.5,.75,1]) for (const pattern of ['chord','roll']) {
    const s=setup(pieces,{gap,pattern});
    const w=createWorld(s),seen=w.opening.map(id=>[id,0]);
    for (let tick=1;tick<=120;tick++) {
      advance(w);
      for(const e of w.impacts.filter(e=>e.type==='beat')) seen.push([e.socket,tick]);
    }
    const stride=pattern==='chord'?0:9;
    const ticks=[0,stride,stride*2,...[0,1,2].map(i=>stride*(2+i)+gap*60)];
    assert.deepEqual(seen,pieces.map((p,i)=>[p.id,ticks[i]]));
  }
});

test('the muted peg depends on the box dock, and the spark follows the ordered route',()=>{
  const s=setup([token('A2'),token('B3',{lane:'echo'})],{pins:[3,2]});
  const path=inletPath(s.board);
  assert.equal(restPin(s.board.dock),2);
  assert.deepEqual(tracePath(path,1).at(-1),dockPoint(s.board.dock));
  assert.deepEqual(planBoard(s.board,'tower').map(p=>p.id),['A2']);
  s.board.dock='right';
  assert.deepEqual(planBoard(s.board,'tower').map(p=>p.id),['A2','B3']);
});

test('an echo-only Pixel Split waits, then records the switch to independent chips',()=>{
  const w=createWorld(setup([token('C1',{lane:'echo',type:'pixel'})],{gap:.5}));
  const snapshot=()=>w.bodies.map(b=>[b.id,b.x,b.y,b.a]);
  const still=snapshot(),tape=createRecording(frame(w));
  for(let i=1;i<=30;i++){
    advance(w);recordFrame(tape,w.time,frame(w));
    if(i<30)assert.deepEqual(snapshot(),still);
  }
  assert.ok(w.crushed>0);
  assert.equal(sampleRecording(tape,.47).bodies.some(b=>b.kind==='crumb'),false);
  const final=sampleRecording(tape,tape.duration);
  assert.deepEqual(final.bodies.map(b=>[b.id,b.x,b.y,b.a]),snapshot());
  assert.equal(final.events.filter(e=>e.type==='beat')[0].socket,'C1');
});
