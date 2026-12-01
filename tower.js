import { box } from './shapes.js';

// A handcrafted tabletop skyline, assembled from the same two toy blocks.
export const TOWER_ROWS = Object.freeze([3, 3, 3, 3, 3, 3, 2, 1]);
export const TOWER_SOCKETS = Object.freeze([
  {id:'tuck', label:'Tuck', x:473, y:109, dx:0, dy:1, tagX:605, tagY:108},
  {id:'sweep', label:'Sweep', x:414, y:303, dx:-.72, dy:.70, tagX:291, tagY:287},
  {id:'pop', label:'Pop', x:499, y:154, dx:.72, dy:-.70, tagX:656, tagY:174},
]);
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
  return 1 - .80*wear;
}

export function loadedWafers(bodies, contacts, dt, snaps=[]) {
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
    body.wear=Math.min(1,prior+dt*(excess*.70+impact*.16));
    body.y+=(waferScale(prior)-waferScale(body.wear))*body.h*Math.abs(Math.cos(body.a))*.5;
    if (body.wear>=1) broken.push(body);
    if (excess>.02 || impact>0) loading=true;
  }
  return {broken, loading};
}

export function compactWafer(parent, makeBody) {
  const result = [];
  for (const sign of [-1,1]) {
    const dx = sign*parent.w*.25, dy = parent.h*.015;
    const c=Math.cos(parent.a), s=Math.sin(parent.a);
    const ox=dx*c-dy*s, oy=dx*s+dy*c;
    const w=parent.w*.48, h=parent.h*.19;
    const shape=box(parent.id+(sign<0?'-a':'-b'),'crumb',parent.x+ox,parent.y+oy,w,h);
    shape.points=[[-w*.5,-h*.25],[-w*.4,-h*.5],[w*.39,-h*.5],[w*.5,-h*.27],[w*.5,h*.31],[w*.37,h*.5],[-w*.37,h*.5],[-w*.5,h*.31]];
    const child=makeBody({...shape,a:parent.a, floor:parent.floor, col:parent.col, sourceId:parent.id});
    child.im=2*parent.im;
    child.ii=12*child.im/(w*w+h*h);
    child.vx=parent.vx-parent.va*oy+sign*4*c;
    child.vy=parent.vy+parent.va*ox+sign*4*s;
    child.va=parent.va+sign*.16;
    result.push(child);
  }
  return result;
}
