import { box } from './shapes.js';

// A handcrafted tabletop skyline, assembled from the same two toy blocks.
export const TOWER_ROWS = Object.freeze([3, 3, 3, 3, 3, 3, 2, 1]);
export const MATERIALS = Object.freeze({
  tile: {weight:1, density:1.65},
  wafer: {weight:.32, density:.75, capacity:1.5},
  crumb: {weight:.16, density:.75},
});

export function buildTower(rows = TOWER_ROWS, groundY = 465) {
  const bodies = [];
  rows.forEach((columns, floor) => {
    const bottom = groundY - floor*45;
    for (let col=0; col<columns; col++) {
      const x = 473 + (col-(columns-1)/2)*59;
      const key = 'stack-'+floor+'-'+col;
      bodies.push(
        {...box(key+'-wafer','wafer',x,bottom-18,48,36), floor, col},
        {...box(key+'-tile','tile',x,bottom-40.5,58,9), floor, col, crown:floor===rows.length-1},
      );
    }
  });
  return bodies;
}
export const TOWER = Object.freeze(buildTower());
export const ARCADE = Object.freeze(buildTower([7,7,6,5,3]).map(b=>({...b,venue:'arcade'})));

// Clip together neighboring tiles in each toy floor. A snap holds two local
// endpoints together until they pull apart. It never targets a world position.
export function floorSnaps(bodies) {
  const floors=new Map();
  for (const b of bodies) if (b.kind==='tile') {
    if (!floors.has(b.floor)) floors.set(b.floor,[]);
    floors.get(b.floor).push(b);
  }
  const snaps=[];
  for (const row of floors.values()) {
    row.sort((a,b)=>a.x-b.x);
    for (let i=1;i<row.length;i++) {
      const a=row[i-1], b=row[i], half=(b.x-a.x)/2;
      snaps.push({a,b,half});
    }
  }
  return snaps;
}

export function prepareSnaps(snaps,dt) {
  for (const j of snaps) {
    if (j.open) continue;
    const {a,b,half}=j;
    j.ax=half*Math.cos(a.a); j.ay=half*Math.sin(a.a);
    j.bx=-half*Math.cos(b.a); j.by=-half*Math.sin(b.a);
    const x=b.x+j.bx-a.x-j.ax, y=b.y+j.by-a.y-j.ay;
    const turn=b.a-a.a;
    if (Math.hypot(x,y)>8 || Math.abs(turn)>.45) { j.open=true; continue; }
    j.biasX=x*.2/dt; j.biasY=y*.2/dt; j.biasTurn=turn*.18/dt;
    j.mx=1/(a.im+b.im+j.ay*j.ay*a.ii+j.by*j.by*b.ii);
    j.my=1/(a.im+b.im+j.ax*j.ax*a.ii+j.bx*j.bx*b.ii);
  }
}

export function solveSnap(j) {
  if (j.open) return;
  const {a,b,ax,ay,bx,by}=j;
  const x=(b.vx-b.va*by-a.vx+a.va*ay+j.biasX)*j.mx;
  const y=(b.vy+b.va*bx-a.vy-a.va*ax+j.biasY)*j.my;
  a.vx+=x*a.im; a.vy+=y*a.im; b.vx-=x*b.im; b.vy-=y*b.im;
  a.va+=(ax*y-ay*x)*a.ii; b.va-=(bx*y-by*x)*b.ii;
  const twist=(b.va-a.va+j.biasTurn)/(a.ii+b.ii);
  a.va+=twist*a.ii; b.va-=twist*b.ii;
}

export function windTower(body, tokens, height) {
  if (!MATERIALS[body.kind]) return;
  if (tokens.has('tuck')) body.vy += 152*height*height;
  if (tokens.has('sweep')) {
    body.vx -= 150*height*height;
    body.va -= .55*height;
  }
  if (tokens.has('pop')) {
    body.vx += 192*height*height*height;
    body.vy -= 138*height*height;
    body.va += 1.6*height*height;
    if (body.crown) { body.vx+=125; body.vy-=65; body.va+=1.25; }
  }
}

// Count toy weights only along currently touching, vertically stacked blocks.
// A wafer needs contact above and below. An airborne wafer cannot crush itself.
export function waferScale(wear=0) {
  return 1 - .045*wear;
}

export function loadedWafers(bodies, contacts, dt, snaps=[], groundY=465) {
  // A clipped floor is one platform for the weight counter, even though its
  // tiles keep their own collision poses. Open clips form separate islands.
  const roots = new Map();
  function root(b) {
    let top=b;
    while (roots.has(top)) top=roots.get(top);
    return top;
  }
  for (const snap of snaps) if (!snap.open) {
    const a=root(snap.a), b=root(snap.b);
    if (a!==b) roots.set(b,a);
  }
  const groups=new Map();
  for (const body of bodies) {
    const key=root(body);
    let group=groups.get(key);
    if (!group) {
      group={key, supports:new Set(), above:0,weight:0,y:0,count:0,landing:0};
      groups.set(key,group);
    }
    group.weight+=MATERIALS[body.kind]?.weight ?? .6;
    group.y+=body.y; group.count++;
  }
  for (const c of contacts) {
    if (Math.abs(c.ny)<.65) continue;
    const upper=c.ny>0?c.a:c.b, lower=c.ny>0?c.b:c.a;
    if (!upper.im || upper.y>=lower.y) continue;
    const from=groups.get(root(upper)), to=groups.get(root(lower));
    if (from===to) continue;
    from.supports.add(to);
    if (to) for (const p of c.points) to.landing=Math.max(to.landing,-p.vn);
  }
  const broken=[];
  let loading=false;
  const ordered=[...groups.values()].sort((a,b)=>a.y/a.count-b.y/b.count);
  for (const group of ordered) {
    if (!group.supports.size) continue;
    const share=(group.above+group.weight)/group.supports.size;
    for (const lower of group.supports) if (lower) lower.above+=share;
    const body=group.key;
    if (body.kind!=='wafer') continue;
    const excess=Math.max(0,group.above-MATERIALS.wafer.capacity);
    const impact=Math.max(0,group.landing-62);
    const prior=body.wear||0;
    // Deep windows chip first where the pile supports the stack. A loose
    // window can still break on a hard collision higher up.
    const nearBed = body.bounds[3] > groundY-65;
    const damageRate = excess*(nearBed ? 2.1 : .09) + impact*.22;
    body.wear=Math.min(1,prior+dt*damageRate);
    body.y+=(waferScale(prior)-waferScale(body.wear))*body.h*Math.abs(Math.cos(body.a))*.5;
    if (body.wear>=1) broken.push(body);
    if (excess>.02 || impact>0) loading=true;
  }
  return {broken, loading};
}

// Several angular fragments inherit the parent's velocity and turn, then
// scatter from the contact. Each one has its own rigid body in the next tick.
export function shatterTowerPiece(parent, makeBody) {
  const slab = parent.kind==='tile';
  const result = [];
  const pieces = slab ? [[-.32,-.04,.35,.63],[.30,-.07,.40,.78]]
    : [[-.30,.12,.38,.41],[.28,.12,.36,.36],[.04,-.22,.45,.38]];
  const c=Math.cos(parent.a), s=Math.sin(parent.a);
  for (const [i, [px,py,pw,ph]] of pieces.entries()) {
    const dx=px*parent.w, dy=py*parent.h, ox=dx*c-dy*s, oy=dx*s+dy*c;
    const w=parent.w*pw, h=parent.h*ph;
    const shape=box(parent.id+'-chip'+i,'crumb',parent.x+ox,parent.y+oy,w,h);
    shape.points=i%2 ? [[-w*.49,-h*.18],[-w*.24,-h*.50],[w*.5,-h*.32],[w*.36,h*.45],[-w*.4,h*.5]]
      : [[-w*.48,-h*.42],[w*.12,-h*.5],[w*.5,h*.04],[w*.25,h*.49],[-w*.5,h*.26]];
    const child=makeBody({...shape,a:parent.a,floor:parent.floor,col:parent.col,sourceId:parent.id,venue:parent.venue,
      skin:slab?'slate':i===2?'glass':'brick',
      keepLoose:slab && parent.col===0 && parent.floor%2===1 && i===1});
    child.im=pieces.length*parent.im/(slab ? .5 : 1);
    child.ii=12*child.im/(w*w+h*h);
    const scatter=(i===0?-1:i===1?1:(parent.col%2?1:-1))*(slab?34:48);
    child.vx=parent.vx-parent.va*oy+scatter*c;
    child.vy=parent.vy+parent.va*ox+scatter*s-24;
    child.va=parent.va+scatter*.07;
    result.push(child);
  }
  return result;
}
