// Original comic ink, drawn in board coordinates. All motion follows tape time.
const ink = '#302432';
const gold = '#ffdc37';
const clamp = value => Math.max(0, Math.min(1, value));
const pop = value => 1 - (1 - clamp(value)) ** 3;

export const BOOM_DEFAULTS=Object.freeze({durationMs:1000, speed:1});
export const MAX_BOOM_MS=2000;
const ANIMATION_MS=500;

export function boomTiming(values) {
  const rawSpeed=values?.speed, rawDuration=values?.durationMs;
  const speed=Number.isFinite(rawSpeed) ? Math.max(.5,Math.min(2,Math.round(rawSpeed*20)/20)) : BOOM_DEFAULTS.speed;
  const animationMs=ANIMATION_MS/speed;
  const minDurationMs=50*Math.ceil(animationMs/50);
  const requested=Number.isFinite(rawDuration) ? Math.round(rawDuration/50)*50 : BOOM_DEFAULTS.durationMs;
  const durationMs=Math.max(minDurationMs,Math.min(MAX_BOOM_MS,requested));
  return {durationMs,speed,animationMs,minDurationMs};
}

export function labelBeat(hit, jumbo, side = 0) {
  let word = hit.word || { tuck:'BAM!', sweep:'ZAP!', pop:'POW!' }[hit.socket];
  if (hit.time > 0) word = 'BOOM!';
  if (jumbo) word = 'KA-BOOM!';
  return { ...hit, word, side };
}

function rays(count, rotation, irregularity) {
  const shape = new Path2D();
  for (let i=0; i<count*2; i++) {
    const angle = rotation + Math.PI*i/count;
    const radius = i%2 ? .56 + .07*Math.cos(i*2.3) : 1 + irregularity*Math.sin(i*1.87);
    const x = Math.cos(angle)*radius, y = Math.sin(angle)*radius;
    if (i===0) shape.moveTo(x,y); else shape.lineTo(x,y);
  }
  shape.closePath();
  return shape;
}

const yellow = rays(12,-.18,.18), red = rays(15,.12,.19), star = rays(5,-Math.PI/2,0);
const bolt = new Path2D('M -3 -13 L 6 -13 L 2 -3 L 9 -4 L -5 14 L -2 3 L -9 4 Z');
const cloud = new Path2D('M-66 9 C-78 7 -76 -9 -62 -12 C-65 -24 -46 -31 -34 -22 C-29 -36 -11 -36 -2 -27 C11 -41 31 -31 33 -24 C49 -30 64 -21 60 -11 C81 -11 83 9 66 13 C63 28 45 31 34 23 C25 36 7 36 -1 28 C-15 36 -34 32 -38 23 C-53 29 -70 23 -66 9 Z');
const gleam = new Path2D('M-55 -15 Q-49 -23 -41 -21 M12 -28 Q20 -31 26 -25');
const glyphs = {
  A:'M0 15 L5 0 L11 15 M2 10 L9 10',
  B:'M1 15 V0 H6 Q14 0 9 7 L5 7 H1 M5 7 Q14 6 11 12 Q10 16 1 15',
  K:'M1 0 V15 M11 0 L2 8 L12 15', M:'M0 15 V0 L6 8 L12 0 V15',
  O:'M6 0 Q12 -1 12 7 Q12 15 6 15 Q0 16 0 8 Q0 0 6 0 Z',
  P:'M1 15 V0 H7 Q13 0 11 6 Q10 9 1 9', W:'M0 0 L2 15 L7 7 L11 15 L15 0',
  Z:'M0 0 H11 L0 15 H12', '!':'M2 0 L1 9 M1 14 L1 15', '-':'M0 8 H6',
};
const signs = new Map();

function lettering(word) {
  if (signs.has(word)) return signs.get(word);
  const path = new Path2D();
  let width = 0;
  for (const [i,letter] of [...word].entries()) {
    const offset = new DOMMatrix().translate(width, i%3===1 ? -1.6 : 0);
    path.addPath(new Path2D(glyphs[letter]),offset);
    width += letter==='!' ? 6 : letter==='-' ? 10 : letter==='W' ? 19 : 16;
  }
  const sign = { path, width:width-3 };
  signs.set(word,sign);
  return sign;
}

function fill(ctx,shape,color,outline,width) {
  ctx.fillStyle=color;
  ctx.fill(shape);
  if (outline) {ctx.strokeStyle=outline; ctx.lineWidth=width; ctx.stroke(shape);}
}

function flash(ctx,shape,rx,ry,color) {
  ctx.save();
  ctx.scale(rx,ry);
  fill(ctx,shape,color,ink,.034);
  ctx.restore();
}

function puff(ctx,x,y,sx,sy) {
  ctx.save(); ctx.translate(x,y); ctx.scale(sx,sy);
  fill(ctx,cloud,'#cdbfc3',ink,3.4);
  ctx.translate(-1,-3);
  fill(ctx,cloud,'#fff8ec',ink,2.1);
  ctx.strokeStyle='#fff'; ctx.lineWidth=3; ctx.stroke(gleam);
  ctx.restore();
}

function caption(ctx,word,t,reduced,side) {
  const {path,width}=lettering(word);
  const enter=pop((t-.30)/.054);
  const kick=reduced ? 0 : 1-clamp((t-.30)/.16);
  const size=Math.min(2.12,(side ? 94 : 151)/width)*(.68+.32*enter);
  ctx.save();
  ctx.translate(side*12+4*kick*Math.sin(t*160),-3+2.8*kick*Math.cos(t*136)+(1-enter)*9);
  ctx.rotate(-.085+.046*kick*Math.sin(t*125));
  ctx.scale(size,size);
  ctx.transform(1,0,-.15,1,0,0);
  ctx.translate(-width/2,-7.5);
  ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.save(); ctx.translate(1.3,2);
  ctx.lineWidth=6.5; ctx.strokeStyle='#973d35'; ctx.stroke(path); ctx.restore();
  ctx.lineWidth=6.1; ctx.strokeStyle=ink; ctx.stroke(path);
  ctx.lineWidth=3.0; ctx.strokeStyle='#ffd74b'; ctx.stroke(path);
  ctx.restore();
}

function placeBurst(ctx,hit) {
  const size=hit.compact ? .39 : hit.side ? .77 : 1;
  ctx.translate(hit.x,hit.y);
  ctx.scale(size*(hit.word==='KA-BOOM!' ? 1.26 : 1),size);
  ctx.rotate(hit.socket==='sweep' ? .045 : -.045);
}

function drawCloudAndSparks(ctx,t) {
  if (t>=.1) {
    const grow=.36+.64*pop((t-.1)/.09);
    flash(ctx,red,112*grow,64*grow,'#ed4a38');
  }
  const growth=.16+.84*pop(t/.10);
  flash(ctx,yellow,86*growth,49*growth,gold);
  if (t>=.2) {
    const travel=pop((t-.2)/.26), swell=.18+.82*pop((t-.2)/.095);
    for (const [dx,dy,s] of [[-1,-.48,.18],[.83,-.82,.15],[1,.34,.17],[-.68,.83,.13]]) {
      const px=dx*(48+79*travel), py=dy*(18+55*travel);
      ctx.beginPath(); ctx.moveTo(px*.70,py*.70); ctx.lineTo(px,py);
      ctx.lineWidth=2.2; ctx.strokeStyle=ink; ctx.stroke();
      puff(ctx,px,py,s*swell,s*1.22*swell);
    }
    // Center the lit face, which is drawn just above its ink shadow.
    puff(ctx,0,3*swell,swell,swell);
  }
  if (t>=.40) {
    const sweep=pop((t-.40)/.10);
    for (const [dx,dy,isBolt] of [[-1,.22,true],[.80,-.90,false],[.98,-.25,true]]) {
      ctx.save(); ctx.translate(dx*(90+49*sweep),dy*(37+40*sweep)); ctx.rotate(dx*(.50+.45*sweep));
      if (isBolt) fill(ctx,bolt,'#ffe148',ink,2.3);
      else flash(ctx,star,10,10,'#fff09a');
      ctx.restore();
    }
  }
}

export function drawBeatBursts(ctx,events,time,reduced=false,timing=BOOM_DEFAULTS) {
  const captions=[];
  for (const hit of events || []) {
    if (hit.type!=='beat') continue;
    const age=time-hit.time;
    if (age<0 || age>=timing.durationMs/1000) continue;
    // The last animation frame is held at full opacity until the display clock expires.
    const t=Math.min(ANIMATION_MS/1000,age*timing.speed);
    ctx.save(); placeBurst(ctx,hit);
    drawCloudAndSparks(ctx,t);
    ctx.restore();
    if (t>=.30) captions.push({hit,t});
  }
  // Ink the captions last so a neighboring cloud cannot cover the lettering.
  for (const {hit,t} of captions) {
    ctx.save(); placeBurst(ctx,hit);
    caption(ctx,hit.word,t,reduced,hit.side);
    ctx.restore();
  }
}
