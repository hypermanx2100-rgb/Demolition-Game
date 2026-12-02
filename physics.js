import { planBoard, pieceBand, pieceAccent } from './patchboard.js';
import { box } from './shapes.js';
import { TOWER, ARCADE, MATERIALS, floorSnaps, prepareSnaps, solveSnap, waferScale, windTower, loadedWafers, shatterTowerPiece } from './tower.js';
import { fracture, panelScale } from './fracture.js';

// All distances are board units. Nothing in this toy simulation represents a physical scale.
export const WORLD = Object.freeze({
  width: 1000, height: 600, groundY: 465, zoneLeft: 225, zoneRight: 733, fenceX: 755
});

export const SOCKETS = Object.freeze([
  { id:'tuck', label:'Tuck', x:473, y:432, dx:0, dy:1, tagX:473, tagY:374 },
  { id:'sweep', label:'Sweep', x:413, y:432, dx:-.72, dy:.70, tagX:349, tagY:405 },
  { id:'pop', label:'Pop', x:533, y:432, dx:.72, dy:-.70, tagX:597, tagY:405 },
]);

const arcadeSockets=SOCKETS.map(s=>({...s,x:473+(s.x-473)*2,tagX:473+(s.tagX-473)*1.55}));
export const socketsFor=building=>building==='arcade' ? arcadeSockets : SOCKETS;

export const PROPS = Object.freeze([
  { id: 'crate', label: 'Crate', x: 296, y: 445, w: 43, h: 40 },
  { id: 'bale', label: 'Hay bale', x: 665, y: 445, w: 58, h: 40 }
]);

// Every contact uses a convex outline, shared with the renderer and scorekeeper.
export const BARN = Object.freeze([
  box('post-left', 'frame', 347, 393, 14, 144),
  box('wall-left', 'wall', 410, 393, 112, 144),
  box('post-mid', 'frame', 473, 393, 14, 144),
  box('wall-right', 'wall', 536, 393, 112, 144),
  box('post-right', 'frame', 599, 393, 14, 144),
  box('beam', 'frame', 473, 312, 274, 18),
  { id: 'roof', kind: 'roof', x: 473, y: 259, w: 306, h: 129, a: 0,
    points: [[-153,44],[-119,-39],[0,-85],[119,-39],[153,44]] }
]);

function rigid(shape, density = 1) {
  const { w, h } = shape;
  const mass = Math.max(0.3, (shape.area || w * h) * density / 5400);
  return {
    ...shape, vx: 0, vy: 0, va: 0, im: 1 / mass, ii: 12 / (mass * (w*w+h*h)),
    verts: shape.points.map(() => [0,0]), bounds: [0,0,0,0]
  };
}

function fixed(shape) {
  const body = rigid(shape);
  body.im = body.ii = 0;
  geometry(body);
  return body;
}

function geometry(b) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  const scaleY=b.kind==='wafer' ? waferScale(b.wear) : b.parentId ? panelScale(b.pitch) : 1;
  b.points.forEach(([lx,localY], i) => {
    const ly=localY*scaleY;
    const x = b.x + lx*c - ly*s, y = b.y + lx*s + ly*c;
    b.verts[i][0] = x; b.verts[i][1] = y;
    left = Math.min(left,x); top = Math.min(top,y);
    right = Math.max(right,x); bottom = Math.max(bottom,y);
  });
  b.bounds[0]=left; b.bounds[1]=top; b.bounds[2]=right; b.bounds[3]=bottom;
}

function kick(b, vx, vy, va) {
  b.vx += vx; b.vy += vy; b.va += va;
}

// Socket actions are arbitrary arcade moves on the assembled cast of toy pieces.
function windUp(b, picked) {
  const side = Math.sign(b.x - 473);
  if (b.kind === 'prop') return;
  if (b.id === 'roof') {
    kick(b, 2, -110, 0.08);
    if (picked.has('sweep')) kick(b, -135, -100, -0.8);
    if (picked.has('pop')) kick(b, 231, -127, 3.73);
    b.vy = Math.max(b.vy, -270);
    return;
  }
  if (b.id === 'beam') {
    kick(b, -10, -60, -0.35);
    if (picked.has('sweep')) kick(b, -55, -55, -0.6);
    return;
  }
  kick(b, side * 26, -40, side * 0.65);
  if (picked.has('sweep')) kick(b, -103 + side*39, -135, -3.5);
  if (picked.has('pop')) kick(b, side*40, -77, side*0.65);
}

const designFor=building=>building==='arcade' ? ARCADE : building==='tower' ? TOWER : BARN;

export function prepBodies(setup = {}, modules = designFor(setup.building)) {
  const cleared = new Set(setup.cleared || []);
  const props = PROPS.filter(p => !cleared.has(p.id))
    .map(p => box(p.id, 'prop', p.x, p.y, p.w, p.h));
  return [...modules, ...props];
}

// The Tuck toy nudges the broken door faces toward the mat and sends the
// long trim outward. These are one-time velocity changes at the plunger.
const tuckKicks = {
  'wall-left-1': [101.1,-283.5,-13.0], 'wall-left-2': [58.8,-274.8,-8.1],
  'wall-right-1': [-57.3,-286.6,8.1], 'wall-right-2': [-25.2,-272.1,13.0],
  'roof-1': [167.8,-205.4,1.2], 'roof-2': [15.5,-225.6,-0.1], 'roof-3': [-136.4,-246.2,-1.4],
  'post-left': [-133,-166,-2.5], 'post-mid': [26,-148,-7], 'post-right': [127,-166,2.5],
  beam: [85,55,-1.5],
};

function playPatchMove(world,pulse) {
  const angle=(pulse.dir-2)*Math.PI/4;
  const split=new Set();
  for (const b of world.bodies) {
    if (b.kind==='prop' || pieceBand(b)!==pulse.band) continue;
    const boost=pieceAccent(b)===pulse.accent ? 1.42 : 1;
    const spin=(b.col ?? b.partIndex ?? 0)%2 ? 1 : -1;
    if (pulse.type==='pop') kick(b,0,-(70+64*pulse.level)*boost,spin*.8*boost);
    else if (pulse.type==='arrow') kick(b,Math.cos(angle)*170*boost,Math.sin(angle)*170*boost,spin*1.4);
    else if (b.kind==='wafer') {
      if (boost>1) kick(b,spin*68,-75,spin*1.8);
      split.add(b);
    }
    else kick(b,spin*48*boost,-60,spin*3.2*boost);
  }
  if (split.size) {
    world.bodies=world.bodies.flatMap(b=>split.has(b) ? shatterTowerPiece(b,rigid) : [b]);
    world.crushed+=split.size;
    for (const b of split) world.impacts.push({type:'crush',id:b.id,x:b.x,y:b.y,power:.7,materials:['glass']});
  }
}

export function createWorld(setup = {}, modules = designFor(setup.building)) {
  const tower = setup.building === 'tower' || setup.building === 'arcade';
  const stackHeight = tower ? modules.reduce((h, b) => Math.max(h, WORLD.groundY - b.y + b.h / 2), 1) : 1;
  const beat = setup.rhythm === 'quick' ? .45 : setup.rhythm === 'late' ? .90 : 0;
  const patch=setup.layout==='board' && setup.board;
  const sequence=patch ? planBoard(patch,setup.building) : [];
  const tokens = patch ? [] : setup.tokens || [];
  const pendingBeats=beat ? tokens.slice(1).map((id,i)=>({id,at:(i+1)*beat})) : [];
  const echo=pendingBeats.shift() || null;
  const opening = echo ? tokens.slice(0,1) : tokens;
  const sources = patch ? sequence : socketsFor(setup.building).filter(socket => opening.includes(socket.id));
  const picked = new Set(sources.map(socket => socket.id));
  const bodies = [];
  for (const parent of prepBodies(setup,modules)) {
    if (tower) {
      const body = rigid(parent,MATERIALS[parent.kind]?.density ?? 1.3);
      if (!patch) windTower(body, picked, (WORLD.groundY - body.y) / stackHeight);
      geometry(body);
      bodies.push(body);
      continue;
    }
    const density = parent.kind === 'roof' ? 0.60 : parent.kind === 'prop' ? 1.3 : 1;
    const original = rigid(parent, density);
    if (!patch) windUp(original, picked);
    const shapes = picked.size ? fracture(parent) : [parent];
    for (const shape of shapes) {
      const body = shape === parent ? original : rigid(shape, density);
      if (shape.parentId) {
        // Carry the parent motion to the fragment's own center, then fan out
        // each cartoon piece slightly so the parted seams read on a small screen.
        const nearest = sources.reduce((best, socket) =>
          Math.hypot(socket.x-body.x,socket.y-body.y) < Math.hypot(best.x-body.x,best.y-body.y) ? socket : best);
        body.mark = {socketId:nearest.id, x:nearest.x-body.x, y:nearest.y-body.y};
        const roof = body.kind === 'roof';
        const sign = roof ? body.section-1 : body.section ? 1 : -1;
        const dx = roof ? sign*42 : sign*(parent.id === 'wall-left' ? 26 : -22);
        kick(body, original.vx - original.va*shape.offsetY*0.32 + dx,
          original.vy + original.va*shape.offsetX*0.32 + (roof ? -22 : sign*48),
          original.va + sign*(roof ? 1.35 : 1.9) + (body.strip-.5)*.45);
        body.pitch=0;
        body.pitchRate=.38 + .19*((body.partIndex+(parent.id==='wall-left'?1:0))%4);
      }
      const kickId=body.parentId ? body.parentId+'-'+(body.section+1) : body.id;
      if (picked.has('tuck') && tuckKicks[kickId]) kick(body, ...tuckKicks[kickId]);
      geometry(body);
      bodies.push(body);
    }
  }
  // Dial settings are arcade modifiers applied to the whole cast.
  for (const b of bodies) if (b.kind !== 'prop') {
    if (!patch && setup.flipped) { b.vx *= -1; b.va *= -1; }
    if (!patch && setup.jumbo) { b.vx *= 1.45; b.vy *= 1.45; b.va *= 1.3; }
  }
  const world={
    patchQueue:sequence.filter(p=>p.at>0), waitingForPulse:!!patch && !sequence.some(p=>p.at===0),
    echo, pendingBeats, building:setup.building, flipped:!!setup.flipped, opening:sources.filter(s=>!patch || s.at===0).map(s=>s.id), tower, snaps:tower ? floorSnaps(bodies) : [], crushed: 0, loading:false, bodies, rubble:[], time: 0, settled: false, impacts: [], quiet: 0, slowTicks: 0, fineContacts: false,
    rubbleBeds:new Map(), scenery: [
      fixed(box('floor','ground',500,550,2600,170)),
      fixed(box('fence','fence',WORLD.fenceX,452,8,26)),
      fixed(box('left-edge','edge',-70,300,120,900)),
      fixed(box('right-edge','edge',1070,300,120,900))
    ]
  };
  for (const p of sequence) if (p.at===0) playPatchMove(world,p);
  return world;
}

function interval(verts, nx, ny) {
  let lo = Infinity, hi = -Infinity;
  for (const p of verts) {
    const d = p[0]*nx + p[1]*ny;
    lo = Math.min(lo,d); hi = Math.max(hi,d);
  }
  return [lo,hi];
}

function pointIn(p, verts) {
  for (let i=0; i<verts.length; i++) {
    const a=verts[i], b=verts[(i+1)%verts.length];
    if ((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]) < -0.001) return false;
  }
  return true;
}

// Intersect polygon outlines to obtain extremal contact points along the tangent.
function contactPoints(as, bs) {
  const hits = [];
  for (const a of as) if (pointIn(a,bs)) hits.push(a);
  for (const b of bs) if (pointIn(b,as)) hits.push(b);
  for (let i=0; i<as.length; i++) {
    const a=as[i], c=as[(i+1)%as.length], ux=c[0]-a[0], uy=c[1]-a[1];
    for (let j=0; j<bs.length; j++) {
      const b=bs[j], d=bs[(j+1)%bs.length], vx=d[0]-b[0], vy=d[1]-b[1];
      const k=ux*vy-uy*vx;
      if (Math.abs(k)<1e-8) continue;
      const dx=b[0]-a[0], dy=b[1]-a[1], t=(dx*vy-dy*vx)/k, u=(dx*uy-dy*ux)/k;
      if (t>=0 && t<=1 && u>=0 && u<=1) hits.push([a[0]+t*ux,a[1]+t*uy]);
    }
  }
  return hits;
}

function manifold(a,b) {
  const aa=a.bounds, bb=b.bounds;
  if (aa[2]<bb[0] || aa[0]>bb[2] || aa[3]<bb[1] || aa[1]>bb[3]) return null;
  let penetration=Infinity, nx=0, ny=0;
  for (const vs of [a.verts,b.verts]) {
    for (let i=0; i<vs.length; i++) {
      const p=vs[i], q=vs[(i+1)%vs.length], ex=q[0]-p[0], ey=q[1]-p[1];
      const len=Math.hypot(ex,ey), ax=-ey/len, ay=ex/len;
      const [a0,a1]=interval(a.verts,ax,ay), [b0,b1]=interval(b.verts,ax,ay);
      const plus=a1-b0, minus=b1-a0;
      if (plus<0 || minus<0) return null;
      if (Math.min(plus,minus)<penetration) {
        penetration=Math.min(plus,minus);
        nx=plus<=minus?ax:-ax; ny=plus<=minus?ay:-ay;
      }
    }
  }
  const hits=contactPoints(a.verts,b.verts);
  if (!hits.length) return null;
  let first=hits[0], last=first, low=-ny*first[0]+nx*first[1], high=low;
  for (const p of hits) {
    const t=-ny*p[0]+nx*p[1];
    if (t<low) { low=t; first=p; }
    if (t>high) { high=t; last=p; }
  }
  const points=(high-low>2?[first,last]:[first]).map(([x,y]) => {
    const ax=x-a.x, ay=y-a.y, bx=x-b.x, by=y-b.y;
    const an=ax*ny-ay*nx, bn=bx*ny-by*nx;
    const at=ax*nx+ay*ny, bt=bx*nx+by*ny;
    const vn=(b.vx-b.va*by-a.vx+a.va*ay)*nx+(b.vy+b.va*bx-a.vy-a.va*ax)*ny;
    return { x,y,ax,ay,bx,by,an,bn,at,bt,
      nMass:1/(a.im+b.im+an*an*a.ii+bn*bn*b.ii),
      tMass:1/(a.im+b.im+at*at*a.ii+bt*bt*b.ii),
      bounce:vn < -55 ? -0.15*vn : 0, vn, normal:0, tangent:0 };
  });
  return { a,b,nx,ny,penetration,points };
}

function resolve(c) {
  const { a,b,nx,ny }=c;
  for (const p of c.points) {
    let dx=b.vx-b.va*p.by-a.vx+a.va*p.ay, dy=b.vy+b.va*p.bx-a.vy-a.va*p.ax;
    const next=Math.max(0,p.normal+(-dx*nx-dy*ny+p.bounce)*p.nMass);
    const j=next-p.normal; p.normal=next;
    a.vx-=nx*j*a.im; a.vy-=ny*j*a.im; a.va-=j*p.an*a.ii;
    b.vx+=nx*j*b.im; b.vy+=ny*j*b.im; b.va+=j*p.bn*b.ii;
    dx=b.vx-b.va*p.by-a.vx+a.va*p.ay; dy=b.vy+b.va*p.bx-a.vy-a.va*p.ax;
    const limit=0.52*p.normal;
    const nextT=Math.max(-limit,Math.min(limit,p.tangent+(dx*ny-dy*nx)*p.tMass));
    const jt=nextT-p.tangent; p.tangent=nextT;
    a.vx+=ny*jt*a.im; a.vy-=nx*jt*a.im; a.va-=jt*p.at*a.ii;
    b.vx-=ny*jt*b.im; b.vy+=nx*jt*b.im; b.va+=jt*p.bt*b.ii;
  }
}

// Contacts can play a pair, e.g. a window shard striking a steel lip.
function surface(body) {
  if (body.skin==='glass' || (body.kind==='roof' && body.section===1)) return 'glass';
  if (body.id==='bale' || (body.parentId==='wall-right' && body.section===1 && body.strip===1)) return 'hay';
  if (body.kind==='tile' || body.skin==='slate') return 'steel';
  if (body.venue==='arcade' && body.floor===0 && body.kind==='wafer') return 'wood';
  if (body.kind==='wafer' || body.kind==='crumb' || body.kind==='scree') return 'concrete';
  if (['wall','frame','roof','fence','prop'].includes(body.kind)) return 'wood';
}

function contactMaterials(a,b) {
  return [...new Set([surface(a),b && surface(b)].filter(Boolean))];
}

// Consolidate tower rubble into shallow collision ridges. Later pieces can
// glance off a ridge or come to rest on it, at the height drawn on the tape.
function raiseRubbleBed(world,b) {
  const cell=Math.floor(b.x/36), x=(cell+.5)*36;
  let bed=world.rubbleBeds.get(cell);
  if (!bed) {
    bed=fixed(box('bed-'+cell,'scree',x,WORLD.groundY,36,1));
    world.rubbleBeds.set(cell,bed);
    world.scenery.push(bed);
  }
  const previous=bed.h;
  bed.h=Math.min(20,previous+(b.kind==='tile'?3.8:1.3));
  bed.y=WORLD.groundY-bed.h/2;
  const half=bed.h/2;
  bed.points=[[-18,half],[-14,-half*.75],[8,-half],[18,half]];
  geometry(bed);
  return {bedX:x,bedHeight:bed.h};
}

function substep(world,dt) {
  const bodies=world.bodies;
  for (const b of bodies) {
    b.vy+=690*dt;
    if (b.parentId) {
      // A supported edge lets gravity tip the sheet out of the picture plane.
      // The live pitch changes both its silhouette and its contacts.
      if (b.supported) {
        b.pitchRate+=dt*(5.4+.015*Math.abs(b.vy));
        b.va*=.985;
      }
      b.pitch=Math.min(Math.PI/2,b.pitch+b.pitchRate*dt);
      b.supported=false;
    }
    // Joined toy tiles have a grippy finish while resting on the stack.
    // Airborne pieces keep their free-flight motion.
    const restingOnStack=world.tower && b.onStack;
    b.vx*=restingOnStack ? .97 : .9995;
    b.va*=restingOnStack ? .94 : .9990;
    if (world.tower) b.onStack=false;
    b.x+=b.vx*dt; b.y+=b.vy*dt; b.a+=b.va*dt;
    geometry(b);
  }
  const contacts=[];
  if (world.tower) {
    // The vertical sweep skips blocks on distant floors.
    const ordered=[...bodies].sort((a,b)=>a.bounds[1]-b.bounds[1]);
    for (let i=0;i<ordered.length;i++) {
      const a=ordered[i];
      for (let j=i+1;j<ordered.length && ordered[j].bounds[1]<=a.bounds[3];j++) {
        const contact=manifold(a,ordered[j]);
        if (contact) contacts.push(contact);
      }
    }
    for (const b of bodies) for (const s of world.scenery) {
      const c=manifold(b,s); if (c) contacts.push(c);
    }
  } else {
    for (let i=0;i<bodies.length;i++) {
      for (let j=i+1;j<bodies.length;j++) {
        const c=manifold(bodies[i],bodies[j]); if (c) contacts.push(c);
      }
      for (const s of world.scenery) {
        const c=manifold(bodies[i],s); if (c) contacts.push(c);
      }
    }
  }
  const bedded = new Set();
  const pressed = new Set();
  for (const c of contacts) {
    if (c.a.im && c.b.im && Math.abs(c.ny) > .65) {
      pressed.add(c.ny > 0 ? c.b : c.a);
    }
  }
  for (const c of contacts) {
    if (world.tower) {
      if (c.ny>.6) c.a.onStack=true;
      else if (c.ny<-.6) c.b.onStack=true;
    }
    const strongest=c.points.reduce((p,q)=>p.vn<q.vn?p:q);
    if (c.ny>.55 && c.a.parentId) c.a.supported=true;
    if (c.ny<-.55 && c.b.parentId) c.b.supported=true;
    const ground = (c.b.kind === 'ground' || c.b.kind==='scree') && c.ny > .55;
    if (ground) {
      const b = c.a;
      // Split wood splinters on a hard landing. A smaller wafer chip can also
      // be pressed into the mat by another body directly above it.
      const chip = b.kind === 'crumb';
      const splitWood = b.kind === 'wall' && b.parentId;
      if (chip && pressed.has(b)) b.pressTime = (b.pressTime || 0) + dt;
      else b.pressTime = 0;
      if ((splitWood && b.strip===1 && b.pitch>1.35 && (strongest.vn < -27 || pressed.has(b))) ||
          (b.kind==='tile' && !b.crown && (pressed.has(b) || strongest.vn < -50)) ||
          (chip && !b.keepLoose && (strongest.vn < -37 || b.pressTime > .07))) {
        bedded.add(b);
      }
    }
    if (strongest.vn < -70 && world.impacts.length<6) {
      world.impacts.push({ type:ground ? 'ground' : 'hit', materials:contactMaterials(c.a,c.b), x:strongest.x,y:strongest.y,power:Math.min(1,-strongest.vn/340) });
    }
  }
  // A supported stack needs more passes than a flying toy to transmit static friction.
  const iterations = world.fineContacts ? 40 : world.tower ? 16 : 8;
  if (world.tower) prepareSnaps(world.snaps,dt);
  for (let it=0;it<iterations;it++) {
    for (const c of contacts) resolve(c);
    if (world.tower) for (const snap of world.snaps) solveSnap(snap);
  }
  for (const {a,b,nx,ny,penetration} of contacts) {
    const amount=0.64*Math.max(0,penetration-0.18)/(a.im+b.im);
    a.x-=nx*amount*a.im; a.y-=ny*amount*a.im;
    b.x+=nx*amount*b.im; b.y+=ny*amount*b.im;
  }
  // Evaluate weight on the same contact graph that was solved above, before
  // severing clips or retiring pieces.
  const fractureState=world.tower ? loadedWafers(bodies,contacts,dt,world.snaps,WORLD.groundY) : null;
  if (bedded.size) {
    const scattered=[];
    for (const b of bedded) {
      geometry(b);
      const width = Math.min(84,Math.max(18,b.bounds[2]-b.bounds[0]));
      const x=b.x;
      const inZone = b.bounds[0]>=WORLD.zoneLeft-2 && b.bounds[2]<=WORLD.zoneRight+2;
      const bed=world.tower ? raiseRubbleBed(world,b) : {};
      const y=WORLD.groundY-(bed.bedHeight||0);
      world.rubble.push({id:b.id,kind:b.kind,skin:b.skin,x,y,width,inZone,pose:[b.x,b.y,b.a],...bed});
      world.impacts.push({type:'bed',materials:contactMaterials(b),id:b.id,x,y,power:b.kind==='crumb' ? .40 : .85});
      if (b.kind==='tile') scattered.push(...shatterTowerPiece(b,rigid));
    }
    world.bodies = bodies.filter(b=>!bedded.has(b)).concat(scattered);
    if (scattered.length) world.snaps=world.snaps.filter(j=>!bedded.has(j.a) && !bedded.has(j.b));
    world.quiet = 0;
  }
  if (world.tower) {
    const {broken,loading}=fractureState;
    world.loading ||= loading;
    if (broken.length) {
      const replacing=new Set(broken);
      world.bodies=world.bodies.flatMap(b => replacing.has(b) ? shatterTowerPiece(b,rigid) : [b]);
      for (const b of broken) {
        world.crushed++;
        world.impacts.push({type:'crush',materials:[surface(b),'glass'],id:b.id,x:b.x,y:b.y,power:.75});
      }
      world.quiet=0;
    }
  }
}

// Recording and scoring happen outside the solver. The caller clocks ticks at 60 Hz.
export function advance(world) {
  if (world.settled) return;
  world.impacts.length=0;
  while (world.patchQueue.length && world.patchQueue[0].at<=world.time+1/60+1e-9) {
    const p=world.patchQueue.shift();
    playPatchMove(world,p);
    world.impacts.push({type:'beat',socket:p.id,x:p.x,y:p.y,power:1});
    world.waitingForPulse=false;
    world.quiet=0;
  }
  if (world.waitingForPulse && world.patchQueue.length) { world.time+=1/60; return; }
  if (world.echo && world.time+1/60 >= world.echo.at-1e-9) {
    const socket = socketsFor(world.building).find(s=>s.id===world.echo.id);
    const side = world.flipped ? -1 : 1;
    // The encore changes the motion of the remaining toy pieces on one musical beat.
    for (const b of world.bodies) if (b.kind !== 'prop') {
      if (socket.id==='tuck') { b.vx*=.55; kick(b,0,118,0); }
      if (socket.id==='sweep') kick(b,-115*side,-28,-1.3*side);
      if (socket.id==='pop') kick(b,85*side,-155,1.7*side);
    }
    world.impacts.push({type:'beat', socket:socket.id, x:socket.x,y:socket.y,power:1});
    world.echo=world.pendingBeats.shift() || null;
    world.quiet=0;
  }
  world.loading=false;
  for (let i=0;i<3;i++) substep(world,1/180);
  world.time+=1/60;
  // Track the visible edge of every toy, so a rotating long beam cannot fall asleep early.
  let moved = false;
  let slow = true;
  let slowEnoughToSleep = true;
  for (const b of world.bodies) {
    geometry(b);
    if (!b.restPose) b.restPose = [b.x, b.y, b.a];
    const [x, y, angle] = b.restPose;
    const radius = Math.max(b.w, b.h) / 2;
    const travel = Math.hypot(b.x - x, b.y - y) + Math.abs(b.a - angle) * radius;
    if (travel > (world.fineContacts ? 4.5 : 2.6)) moved = true;
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.va) * radius;
    if (speed > 32) slow = false;
    if (speed > 11) slowEnoughToSleep = false;
  }
  world.slowTicks = slow ? world.slowTicks + 1 : 0;
  // Spend extra contact iterations only on the slow tail of long collapses.
  if (world.time >= 4.5 && world.slowTicks >= 20) world.fineContacts = true;
  // The pile must remain within its pose envelope for 32 consecutive ticks.
  // In fine-contact mode it must also pass the tighter velocity check throughout.
  if (moved || world.loading || (world.fineContacts && !slowEnoughToSleep)) {
    for (const b of world.bodies) b.restPose = [b.x, b.y, b.a];
    world.quiet = 0;
  } else {
    world.quiet++;
  }
  // A tall stack can keep transmitting small contacts long after the first drop.
  const recordingLimit = world.tower ? 30 : 15;
  if ((world.time > 2 && !world.patchQueue.length && world.quiet >= 32) || world.time > recordingLimit) {
    world.settled = true;
    for (const b of world.bodies) b.vx = b.vy = b.va = 0;
  }
}
