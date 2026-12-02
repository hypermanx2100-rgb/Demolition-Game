import { panelScale } from './fracture.js';
import { waferScale } from './tower.js';
import { BARN, WORLD } from './physics.js';

// The setup contains only game data. Each retry gets an independent working copy.
export function cloneSetup(setup) {
  return structuredClone(setup);
}

function freezeTree(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

function snapshot(value) {
  return freezeTree(structuredClone(value));
}

const motionFields = ['x', 'y', 'a', 'vx', 'vy', 'va', 'wear', 'pitch'];

function readMotion(body) {
  return Object.freeze(motionFields.map(field => body[field] ?? 0));
}

function descriptorFor(body) {
  const shape = { ...body };
  for (const field of [...motionFields,'verts','bounds','restPose']) delete shape[field];
  return snapshot(shape);
}

function captureFrame(recording, time, frame) {
  const motions = new Array(recording.bodies.length);
  const order = [];
  for (const body of frame.bodies) {
    let slot = recording.slots.get(body.id);
    if (slot === undefined) {
      slot = recording.bodies.length;
      recording.slots.set(body.id,slot);
      recording.bodies.push(descriptorFor(body));
    }
    if (motions[slot]) throw new Error('Duplicate body in a replay frame: '+body.id);
    motions[slot] = readMotion(body);
    order.push(slot);
  }
  const { bodies, ...presentation } = frame;
  return Object.freeze({
    time,
    motions: Object.freeze(motions), order:Object.freeze(order),
    presentation: snapshot(presentation),
  });
}

// Share geometry between frames, recording only body transforms and stage effects.
export function createRecording(initialFrame) {
  const recording = {
    bodies: [], slots: new Map(),
    frames: [],
    duration: 0,
  };
  recordFrame(recording, 0, initialFrame);
  return recording;
}

export function recordFrame(recording, timeSeconds, frame) {
  if (!Number.isFinite(timeSeconds) || timeSeconds < recording.duration) {
    throw new RangeError('Recording times must be finite and nondecreasing.');
  }
  const captured = captureFrame(recording, timeSeconds, frame);
  if (recording.frames.length && timeSeconds === recording.duration) {
    recording.frames[recording.frames.length - 1] = captured;
  } else {
    recording.frames.push(captured);
  }
  recording.duration = timeSeconds;
}

function lerp(start, end, fraction) {
  return start + (end - start) * fraction;
}

// Rates belong to the playback clock. A given recording time always yields the
// same pose, whether the player is watching the original fall, 1x or 0.5x.
export function sampleRecording(recording, timeSeconds) {
  const frames = recording.frames;
  const time = Math.min(recording.duration, Math.max(0, timeSeconds));
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (frames[mid].time <= time) lo = mid;
    else hi = mid - 1;
  }

  const before = frames[lo];
  const after = frames[Math.min(lo + 1, frames.length - 1)];
  const fraction = after.time === before.time ? 0 : (time - before.time) / (after.time - before.time);
  // Membership and draw order change exactly on the recorded break frame.
  const bodies = before.order.map(i => {
    const body = { ...recording.bodies[i] };
    const start=before.motions[i], end=after.motions[i] || start;
    for (let k=0;k<motionFields.length;k++) body[motionFields[k]]=lerp(start[k],end[k],fraction);
    return Object.freeze(body);
  });
  const result = { ...before.presentation, bodies: Object.freeze(bodies), time };
  for (const field of ['zoom', 'shake', 'rumble']) {
    const from = before.presentation[field];
    const to = after.presentation[field];
    if (typeof from === 'number' && typeof to === 'number') result[field] = lerp(from, to, fraction);
  }
  return Object.freeze(result);
}

function cameDown(initial, final) {
  const drop = final[1] - initial[1];
  const standingHeight = WORLD.groundY - initial[1];
  const dropTarget = Math.min(48, Math.max(12, standingHeight * 0.30));
  const toppled = Math.abs(Math.cos(final[2] - initial[2])) < Math.SQRT1_2;
  return drop >= dropTarget || (toppled && final[1] >= WORLD.groundY - 100);
}

function wentOutside(piece, motion) {
  const [x, , angle] = motion;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  // A tiny contact tolerance keeps a piece resting on a painted line in bounds.
  return (piece.face || piece.points).some(([px, py]) => {
    const scaleY=piece.parentId ? panelScale(motion[7]) : 1;
    const worldX = x + px * cosine - py * scaleY * sine;
    return worldX < WORLD.zoneLeft - 2 || worldX > WORLD.zoneRight + 2;
  });
}

function pileHeight(recording, frame) {
  let height = (frame.presentation.rubble || []).reduce((h,p)=>Math.max(h,p.bedHeight || 8),0);
  for (const slot of frame.order) {
    const shape=recording.bodies[slot];
    if (shape.kind==='prop') continue;
    const [,y,angle,,,,wear,pitch]=frame.motions[slot];
    const scale=shape.kind==='wafer' ? waferScale(wear) : shape.parentId ? panelScale(pitch) : 1;
    for (const [dx,dy] of shape.face || shape.points) {
      height=Math.max(height,WORLD.groundY-y-dx*Math.sin(angle)-dy*scale*Math.cos(angle));
    }
  }
  return height;
}

function bonus(id, label, earned, value, reason) {
  return { id, label, earned, points: earned ? value : 0, reason };
}

// Grade the original tape once. Camera, animation clock and UI never enter the
// calculation. No Spill considers the whole flight, using the actual outlines.
export function scoreRun(recording, { usedTokens, tokenLimit = 2 } = {}) {
  const tower = recording.bodies.some(b=>b.kind==='tile');
  const pieces = new Map(BARN.map(piece => [piece.id, piece]));
  const frames = recording.frames;
  const first = frames[0];
  const last = frames[frames.length - 1];
  let down = 0;
  let totalPieces = 0;
  let roofTurnedOver = false;
  const spillIds = [];
  const rubble = last.presentation.rubble || [];
  const deposits = new Map(rubble.map(p => [p.id,p]));
  // A broken door still counts as one door. Weight each part by its area
  // so a tiny fallen corner cannot earn the whole section's base points.
  const groups = new Map();
  recording.bodies.forEach((descriptor, index) => {
    const id = tower ? 'floor-'+descriptor.floor : descriptor.parentId || descriptor.id;
    if (tower && descriptor.skin==='slate') {
      const group=groups.get(id);
      if (group) group.outside ||= frames.some(f=>f.motions[index] && wentOutside(descriptor,f.motions[index]))
        || deposits.get(descriptor.id)?.inZone===false;
      return;
    }
    if (tower ? descriptor.kind!=='tile' : !pieces.has(id)) return;
    const group = groups.get(id) || { area: 0, downArea: 0, outside: false };
    const weight = descriptor.area || 1;
    group.area += weight;
    const deposit = deposits.get(descriptor.id);
    const fell = deposit ? true : tower ? last.motions[index][1]-first.motions[index][1] >= Math.min(22,(WORLD.groundY-first.motions[index][1])*.33)
      : cameDown(first.motions[index], last.motions[index]);
    if (fell) group.downArea += weight;
    if (tower || descriptor.kind === 'wall' || descriptor.kind === 'roof') {
      group.outside ||= (deposit && !deposit.inZone) || frames.some(frame => frame.motions[index] && wentOutside(descriptor, frame.motions[index]));
    }
    if (descriptor.kind === 'roof') {
      roofTurnedOver ||= frames.some(frame => Math.abs(frame.motions[index][2] - first.motions[index][2]) >= Math.PI);
    }
    groups.set(id, group);
  });
  for (const [id, group] of groups) {
    totalPieces++;
    if (group.downArea >= group.area * 0.5) down++;
    if (group.outside) spillIds.push(id);
  }

  const threshold = Math.ceil(totalPieces * 0.70);
  const clean = down > 0 && down >= threshold;
  const spill = spillIds.length > 0;
  const noSpill = down > 0 && !spill;
  const spare = clean && noSpill && Number.isInteger(usedTokens) && usedTokens < tokenLimit;
  const roofSpill = !tower && spillIds.some(id => pieces.get(id).kind === 'roof');
  const spillReason = tower ? 'A floor tile crossed the drop line.' : roofSpill ? 'Roof crossed the drop line.' : 'Wall crossed the drop line.';
  const base = 100 * down;
  const bonuses = [
    bonus('clean', 'Clean Drop', clean, 300, `${down}/${totalPieces} down · ${threshold} needed.`),
    bonus('noSpill', 'No Spill', noSpill, 200, spill ? spillReason : down ? (tower ? 'Floor tiles stayed inside.' : 'Roof and walls stayed inside.') : 'Bring a piece down first.'),
    bonus('spare', 'Spare Token', spare, 100, spare ? `${tokenLimit - usedTokens} token saved.` : clean && noSpill ? 'All tokens used.' : 'Needs Clean Drop + No Spill.'),
  ];
  const pilePercent=Math.round(100*pileHeight(recording,last)/Math.max(1,pileHeight(recording,first)));
  const lowPile=clean && noSpill && pilePercent<=55;
  bonuses.push(bonus('lowPile','Low Pile',lowPile,150,`${pilePercent}% of starting height. Aim for 55% or less on a clean, in-zone drop.`));
  const arcade=recording.bodies.some(b=>b.venue==='arcade');
  if (arcade) {
    const beats=new Map();
    for (const f of frames) {
      for (const hit of f.presentation.events || []) if (hit.type==='beat') beats.set(hit.socket,hit.time);
      if (new Set(beats.values()).size>=3) break;
    }
    const count=new Set(beats.values()).size;
    bonuses.push(bonus('encore','Three-beat Encore',clean && count>=3,200,
      `${Math.min(3,count)}/3 separate beats. Bring down four floors for the encore.`));
  }
  const total = base + bonuses.reduce((sum, item) => sum + item.points, 0);
  const crushed=last.presentation.crushed ?? recording.bodies.filter((b,i)=>b.kind==='wafer' && !last.motions[i]).length;
  const summary = arcade ? crushed+' arcade bays crumbled.' : tower ? crushed+' wafer blocks crushed under the stack.' : spill ? (roofSpill ? 'The roof went visiting.' : 'A wall wandered off.') :
    clean ? 'Right on the mat.' : 'That barn is hanging on.';
  return {
    bedded:rubble.length, beddedInZone:rubble.filter(p=>p.inZone).length,
    base, down, totalPieces, clean, noSpill, spare, total, bonuses, summary, spill, spillIds, crushed,
    lucky: roofTurnedOver && clean && noSpill,
  };
}
