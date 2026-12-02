// The artwork shares the simulation's world coordinates. All moving paint is
// clipped to the body's shape before its recorded pose is applied.
import { panelScale } from './fracture.js';
import { SYMBOLS, pieceBand, pieceAccent, restPin, INLET, dockPoint, pinPoint, inletPath, outletPath, tracePath, tokenGlyph } from './patchboard.js';
import { drawBeatBursts } from './burst.js';
import { waferScale } from './tower.js';
import { WORLD, BARN } from './physics.js';

const W = WORLD.width;
const H = WORLD.height;
const floor = WORLD.groundY;
const ink = '#343e36';
const pine = '#285449';
const ivory = '#fff3d8';
const brass = '#e4ae58';
const transforms = new WeakMap();
let landscape;
let pixelLayer;

function path(ctx, vertices, fill, stroke, width = 1) {
  ctx.beginPath();
  vertices.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function line(ctx, vertices, color, width = 1) {
  ctx.beginPath();
  vertices.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}
function rect(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}
function round(ctx, x, y, w, h, radius, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function printing(ctx, text, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
}
function noise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
function cloud(ctx, x, y, s, opacity) {
  ctx.save(); ctx.translate(x,y); ctx.scale(s,s); ctx.globalAlpha = opacity;
  ctx.beginPath(); ctx.moveTo(-86,9);
  ctx.bezierCurveTo(-90,2,-81,-7,-67,-7);
  ctx.bezierCurveTo(-64,-24,-42,-33,-28,-24);
  ctx.bezierCurveTo(-22,-45,14,-46,25,-23);
  ctx.bezierCurveTo(40,-30,59,-22,62,-8);
  ctx.bezierCurveTo(77,-13,91,-3,88,7);
  ctx.bezierCurveTo(70,13,-60,15,-86,9);
  ctx.fillStyle = '#fff5dc'; ctx.fill();
  line(ctx, [[-61,16],[5,16]], '#f4f0d6', 3);
  line(ctx, [[17,17],[40,17]], '#f4f0d6', 2);
  ctx.restore();
}
function hill(ctx, d, fill) {
  ctx.fillStyle = fill; ctx.fill(new Path2D(d));
}
function tree(ctx, x, base, h, shade, light) {
  ctx.save(); ctx.translate(x,base); ctx.scale(h/68,h/68);
  rect(ctx,-2,-33,4,33,shade);
  ctx.beginPath(); ctx.moveTo(-20,-23);
  ctx.bezierCurveTo(-36,-29,-26,-54,-14,-53);
  ctx.bezierCurveTo(-13,-75,14,-77,18,-54);
  ctx.bezierCurveTo(31,-53,33,-30,24,-22);
  ctx.bezierCurveTo(15,-15,-9,-15,-20,-23);
  ctx.fillStyle=shade; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-20,-35);
  ctx.bezierCurveTo(-23,-45,-16,-53,-9,-52);
  ctx.bezierCurveTo(-6,-71,8,-72,13,-60);
  ctx.bezierCurveTo(-2,-63,0,-40,-20,-35);
  ctx.fillStyle=light; ctx.fill();
  ctx.restore();
}
function silo(ctx, x, y, s) {
  ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
  rect(ctx,-19,-52,38,52,'#afb7a1');
  rect(ctx,6,-51,13,51,'#9ba896');
  ctx.beginPath(); ctx.moveTo(-22,-52); ctx.quadraticCurveTo(-17,-68,-2,-72);
  ctx.quadraticCurveTo(13,-68,22,-53); ctx.closePath(); ctx.fillStyle='#81978b'; ctx.fill();
  for(let i=-12;i<18;i+=7) line(ctx,[[i,-49],[i,0]],'#c5cbb2',1);
  for(let i=-41;i<-2;i+=12) line(ctx,[[-19,i],[19,i]],'#95a491',1);
  ctx.restore();
}
function picket(ctx, x, y) {
  path(ctx, [[x-8,y],[x-8,y-40],[x-3,y-48],[x+2,y-51],[x+8,y-43],[x+8,y]], '#b9915e', '#736b4f',1.5);
  path(ctx, [[x+2,y-51],[x+8,y-43],[x+8,y],[x+3,y]], '#9b7e54');
  line(ctx,[[x-5,y-39],[x-5,y-5]],'#d4b37c',2);
  ellipse(ctx,x-1,y-28,1.8,1.8,'#655e4b');
}
function makeLandscape(canvas) {
  const bmp = canvas.ownerDocument.createElement('canvas');
  // Overscan leaves painted countryside around all four edges on pullback.
  const margin = 120, density = 1.4;
  bmp.width = (W + 2*margin)*density; bmp.height = (H + 2*margin)*density;
  const ctx = bmp.getContext('2d');
  ctx.scale(density,density); ctx.translate(margin,margin);
  ctx.lineJoin='round'; ctx.lineCap='round';
  const skyBands = ['#649daf','#75b1bb','#90c5c6','#a5d1cb','#bbdacc','#d6dfc0','#eadfb4'];
  const bandHeight = (floor+margin)/skyBands.length;
  skyBands.forEach((color,i) => {
    const top = -margin+i*bandHeight;
    rect(ctx,-margin,top,W+2*margin,bandHeight+1,color);
    if (i) for (let x=-margin; x<W+margin; x+=8) {
      rect(ctx,x,top,4,2,skyBands[i-1]);
    }
  });
  ellipse(ctx,771,103,51,51,'rgba(255,237,179,.23)');
  ellipse(ctx,771,103,41,41,'#ffe7a9');
  cloud(ctx,145,100,1.03,.93); cloud(ctx,483,76,.64,.66);
  cloud(ctx,880,154,.77,.88); cloud(ctx,-40,218,.59,.53);
  cloud(ctx,1240,56,1.6,.82);
  const rk = noise(708);
  for (let i=0;i<15;i++) {
    const x=rk()*1230-120, y=20+rk()*252;
    line(ctx,[[x,y],[x+8+rk()*40,y]],'rgba(248,248,216,.33)',1.6);
  }
  // Three soft ridges and small details set the toy in a larger landscape.
  hill(ctx,'M-130 320 Q-10 237 130 273 T402 267 Q526 207 691 261 T970 247 Q1111 207 1130 249 V480 H-130 Z','#a7bfa7');
  hill(ctx,'M-130 342 Q16 242 188 302 T465 298 Q666 227 854 291 T1130 279 V480 H-130 Z','#94b397');
  hill(ctx,'M-130 336 Q1 301 135 319 Q329 352 529 310 Q678 267 860 322 Q1002 351 1130 316 V480 H-130 Z','#b7c799');
  hill(ctx,'M-130 356 Q46 306 239 350 Q430 391 591 342 T900 351 Q1036 377 1130 339 V480 H-130 Z','#c5cf9a');
  // Contours follow the curves of the fields and open towards the barn.
  ctx.lineWidth=2; ctx.strokeStyle='#b1bf8b';
  for(let i=0;i<6;i++){
    ctx.beginPath();ctx.moveTo(-127,324+i*5);ctx.bezierCurveTo(11,298+i*6,95,308+i*6,244+i*13,333+i*6);ctx.stroke();
    ctx.beginPath();ctx.moveTo(749+i*9,332+i*5);ctx.quadraticCurveTo(921,366+i*5,1130,304+i*6);ctx.stroke();
  }
  for(let i=0;i<26;i++){
    const x=-110+i*49+rk()*20, h=8+rk()*10;
    tree(ctx,x,318+Math.sin(x/109)*11,h,'#94ab8c','#a2b497');
  }
  silo(ctx,83,327,.80); silo(ctx,113,328,.60);
  path(ctx,[[28,329],[28,315],[43,304],[57,314],[57,329]],'#b8b69a');
  path(ctx,[[25,315],[41,302],[45,302],[60,315],[57,317],[43,306],[28,317]],'#8d9c86');
  for(const [x,y,h] of [[-8,371,52],[19,366,66],[156,355,35],[174,357,47],[876,359,39],[906,359,54],[949,369,72],[980,371,57],[1020,375,67],[1083,370,64]]){
    tree(ctx,x,y,h,'#708f74','#90a47f');
  }
  hill(ctx,'M-125 375 Q45 348 237 377 T603 379 Q841 350 1130 381 V478 H-125 Z','#9aab78');
  hill(ctx,'M-126 397 Q88 372 243 397 T650 389 Q877 370 1130 395 V490 H-126 Z','#bdba82');
  // Fence is parallel to the picture plane so the first post marks the boundary.
  const fx=WORLD.fenceX, fenceBase=floor-5;
  for(const y of [fenceBase-31,fenceBase-15]){
    path(ctx,[[fx,y],[1130,y-2],[1130,y+5],[fx,y+7]],'#b1986f','#897e61',1);
    line(ctx,[[fx,y+1],[1130,y-1]],'#d1b58a',1.8);
  }
  for(let x=fx;x<1130;x+=44) picket(ctx,x,fenceBase);
  for(let i=0;i<250;i++){
    const x=rk()*1240-120, y=382+rk()*78;
    line(ctx,[[x-2,y-2],[x,y],[x+1.8,y-3.5]],i%2?'#a6aa74':'#b5b27a',1.2);
  }
  // The landing surface has an inset striped border that survives dusty impacts.
  const zl=WORLD.zoneLeft, zr=WORLD.zoneRight;
  path(ctx,[[-120,floor+2],[1120,floor+2],[1120,492],[-120,492]],'#a69c68');
  path(ctx,[[zl,floor+1],[zr,floor+1],[zr+23,floor+27],[zl-21,floor+27]],'#739581','#526f60',2);
  path(ctx,[[zl+4,floor+2],[zr-5,floor+2],[zr+10,floor+20],[zl-11,floor+20]],'#90a990');
  for (let x=zl+17;x<zr-8;x+=32) {
    line(ctx,[[x,floor+2],[x+17,floor+2]],'#ece4ae',2);
  }
  for(let x=zl-12;x<zr+16;x+=23){
    path(ctx,[[x,floor+22],[x+10,floor+22],[x+6,floor+26],[x-4,floor+26]],'#ddce8e');
  }
  line(ctx,[[-120,floor],[1120,floor]],'#615f45',2.1);
  // A section of painted earth makes the fixed stage read as a wooden playset.
  hill(ctx,'M-120 489 Q52 485 163 490 T429 491 T711 490 T1009 490 L1120 489 V740 H-120 Z','#bf9c67');
  hill(ctx,'M-120 503 Q82 497 205 506 T486 508 T820 501 T1120 504 V740 H-120 Z','#d7ba87');
  hill(ctx,'M-120 519 Q56 506 244 519 T590 522 T953 512 T1120 519 V740 H-120 Z','#ddc69a');
  const soil=ctx.createLinearGradient(0,529,0,710);soil.addColorStop(0,'#ddc69a');soil.addColorStop(1,'#d5bb8d');
  rect(ctx,-120,530,1240,205,soil);
  for(let i=0;i<360;i++){
    const x=rk()*1240-120,y=491+rk()*230,sz=.55+rk()*1.2;
    ellipse(ctx,x,y,sz*1.5,sz,(i%3)?'rgba(118,97,61,.17)':'rgba(255,243,208,.65)');
  }
  // Tiny grass clumps at the ends of the mat point toward its bounds.
  for(let i=0;i<54;i++){
    const x=i<21?rk()*(zl-13)-18:zr+18+rk()*424;
    const y=floor-1+rk()*.8;
    line(ctx,[[x-3,y-3],[x,y],[x+2,y-5]],'#747a51',1.3);
  }
  return bmp;
}
function faceDepth(ctx, body) {
  const points=body.points;
  const roof = body.kind === 'roof';
  const dx = body.parentId ? (roof ? 11 : 6) : (roof ? 24 : 11);
  const dy = body.parentId ? (roof ? -7 : -4) : (roof ? -14 : -7);
  points.forEach(([x,y],i)=>{
    const [u,v]=points[(i+1)%points.length];
    if ((v-y)*dx-(u-x)*dy<=0) return;
    const wood=body.kind==='prop'?(body.id==='bale'?'#b78946':'#9b714f'):'#9f684d';
    const snapped = body.cuts?.some(cut => cut.some(([px,py],j) => {
      const next = cut[j+1];
      return next && ((px===x && py===y && next[0]===u && next[1]===v) ||
                      (px===u && py===v && next[0]===x && next[1]===y));
    }));
    const col=snapped?'#a47a52':body.kind==='roof'?(i<2?'#758d86':'#536c69'):(body.kind==='frame'?'#b3a37f':wood);
    path(ctx,[[x,y],[x+dx,y+dy],[u+dx,v+dy],[u,v]],col,ink,2);
    if(roof && !snapped){
      const length=Math.hypot(u-x,v-y);
      const n=Math.max(2,Math.round(length/20));
      for(let j=0;j<n;j++){
        const t=(j+.3)/n, px=x+(u-x)*t,py=y+(v-y)*t;
        line(ctx,[[px+1,py],[px+dx,py+dy+1]],'#91a296',1.3);
      }
      line(ctx,[[x+dx,y+dy],[u+dx,v+dy]],'#92a89c',2.2);
    }
  });
}
function roofPaint(ctx,b) {
  path(ctx,b.points,'#b64f3d',ink,3);
  ctx.save(); path(ctx,b.points);ctx.clip();
  const boardColors=['#c56247','#bd533d','#ca6146','#ba523e','#c25b40'];
  for(let x=-158,i=0;x<161;x+=13,i++) {
    rect(ctx,x,-89,13,147,boardColors[i%boardColors.length]);
    rect(ctx,x,-89,1.8,147,'#a14837');
    rect(ctx,x+2,-89,1.2,147,'#d27654');
  }
  rect(ctx,-156,30,314,14,'#a04737');
  // Hayloft window and a little hay on the sill.
  const windowBack='#354f48';
  rect(ctx,-35,-38,70,61,'#a54f3d');
  rect(ctx,-31,-41,62,59,'#f1d8a8');
  rect(ctx,-26,-36,52,48,windowBack);
  rect(ctx,-24,-34,21,21,'#58756a'); rect(ctx,3,-34,21,21,'#698478');
  path(ctx,[[-24,-13],[-24,-33],[-3,-33]],'#7e9786');
  rect(ctx,-2,-36,4,50,'#e1c99a'); rect(ctx,-26,-14,53,4,'#dfc89e');
  for(let i=0;i<14;i++){
    const x=-23+i*3.3, y=3+Math.sin(i*1.54)*5;
    line(ctx,[[x-1,12],[x+2,y]],i%2?'#d0a45a':'#e7bd6d',2);
  }
  round(ctx,-36,15,72,5,2,'#f5dfb6');
  line(ctx,[[-115,31],[-48,-13]],'#edcb9b',5);
  line(ctx,[[115,31],[48,-13]],'#edcb9b',5);
  line(ctx,[[-153,35],[153,35]],'#e6cc9f',7);
  // Raised fascia and slim ivory strip emphasize the gambrel profile.
  line(ctx,b.points,'#3b5250',19); line(ctx,b.points,'#dbd5b7',4);
  ctx.restore();
  path(ctx,b.points,null,ink,2.5);
}
function wallPaint(ctx,b) {
  const w=b.w,h=b.h, l=-w/2,t=-h/2, right=b.id==='wall-right';
  path(ctx,b.points,'#c1674d',ink,2);
  const colors=['#bd5540','#cb6548','#c25c42','#cd684c','#c15a41'];
  for(let i=0;i<8;i++){
    let x=l+i*w/8;
    rect(ctx,x+.6,t+.8,w/8-1.2,h-1.6,colors[(i+(right?2:0))%5]);
    rect(ctx,x+1.4,t+1.2,1.3,h-2.4,'#dc7a55');
  }
  const ax=l+9, ay=t+11, ww=w-18, hh=h-18;
  rect(ctx,ax-2,ay-2,ww+4,hh+4,'#823e31');
  rect(ctx,ax,ay,ww,hh,'#ae4938');
  for(let i=0;i<7;i++){
    const x=ax+ww*i/7;
    rect(ctx,x+1,ay+2,ww/7-1,hh-4,colors[(i+1)%5]);
    line(ctx,[[x+2,ay+5],[x+2,ay+hh-5]],'#d57350',1.2);
    const yy=ay+20+((i*29)%66);
    line(ctx,[[x+8,yy],[x+7,yy+12],[x+8,yy+20]],'#a94c37',1);
  }
  // The two doors form one bold V while assembled. Braces travel with their door.
  const endX=right?ax:ax+ww;
  line(ctx,[[right?ax+ww-3:ax+3,ay+7],[endX+(right?4:-4),ay+hh-5]],'#96503a',11);
  line(ctx,[[right?ax+ww-3:ax+3,ay+5],[endX+(right?4:-4),ay+hh-7]],'#ecd1a1',8);
  for(const y of [ay+4,ay+hh-4]){
    rect(ctx,ax,y-3.5,ww,7,'#ebcfa0');rect(ctx,ax,y+3,ww,1.3,'#a47b56');
  }
  if (right) {
    for (let i=0;i<11;i++) {
      const x=18+i*1.6, y=hh/2-4;
      line(ctx,[[x,y],[x-4+i%4,y-5-(i*7)%10]],i%2?'#e9c168':'#b28945',2);
    }
  }
  [-1,1].forEach(s=>{
    const x=right?ax+ww-1:ax+1, y=ay+hh*(s<0?.22:.77);
    path(ctx,[[x,y-2],[x+(right?-15:15),y-1.6],[x+(right?-17:17),y],[x+(right?-15:15),y+1.6],[x,y+2]],'#55574a');
    ellipse(ctx,x+(right?-4:4),y,1.1,1.1,'#c5b698');
  });
  round(ctx,right?ax+3:ax+ww-9,ay+hh*.47,6,16,3,'#4b5144');
  path(ctx,b.points,null,'#633e31',2);
}
function framePaint(ctx,b) {
  const side=b.h>b.w,x=-b.w/2,y=-b.h/2;
  path(ctx,b.points,'#e8c99b','#5a503f',1.8);
  if(side) {
    rect(ctx,x+1.6,y+1.4,2.4,b.h-2.8,'#f6e0b5');
    rect(ctx,x+b.w-3.8,y+1,2.4,b.h-2,'#bd9870');
    for (const yy of [y+6,-1,y+b.h-6]) ellipse(ctx,0,yy,1.2,1.4,'#8d785c');
    line(ctx,[[x+5,18],[x+4.5,34],[x+5,47]],'#d7b78b',1.1);
  } else {
    rect(ctx,x+1,y+1,b.w-2,3,'#f6dfb5');
    rect(ctx,x+1,y+b.h-4,b.w-2,3,'#c09b6e');
    for(let xx=x+8;xx<b.w/2;xx+=49)ellipse(ctx,xx,-.5,1.35,1.35,'#9e8563');
  }
}
function propPaint(ctx,b) {
  const x=-b.w/2,y=-b.h/2;
  if(b.id==='bale') {
    round(ctx,x,y,b.w,b.h,6,'#dbaf5a','#77613f',2);
    for(let i=0;i<29;i++){
      const px=x+4+(i*17)%(b.w-9),py=y+4+(i*13)%(b.h-8);
      line(ctx,[[px,py],[Math.min(px+4+i%6,-x-2),py-1]],i%3===0?'#a98243':'#f0c978',1.4);
    }
    for(const q of [-.27,.27]){
      rect(ctx,q*b.w-1.5,y+1,3.7,b.h-2,'#8d7955');
      rect(ctx,q*b.w-1.6,y+1,1.3,b.h-2,'#cdba83');
    }
  } else {
    path(ctx,b.points,'#ab8053','#73593f',2.5);
    for(let i=0;i<3;i++){
      rect(ctx,x+1,y+i*b.h/3+1,b.w-2,b.h/3-2,i%2?'#cb9b67':'#c59561');
      line(ctx,[[x+2,y+3+i*b.h/3],[-x-2,y+3+i*b.h/3]],'#dfb384',1.5);
    }
    line(ctx,[[x+3,-y-3],[-x-3,y+3]],'#94704b',8);
    line(ctx,[[x+3,-y-4],[-x-3,y+2]],'#e2b684',5.4);
    for(const xx of [x+3,-x-3])for(const yy of [y+3,-y-3])ellipse(ctx,xx,yy,1.2,1.2,'#82694c');
  }
}
const fragmentSprites = new Map();
const parents = new Map(BARN.map(shape => [shape.id, shape]));

function paintFragment(ctx, b) {
  const spriteKey = b.id + '/' + b.mark.socketId;
  let sprite = fragmentSprites.get(spriteKey);
  if (!sprite) {
    const xs = b.face.map(([x]) => x), ys = b.face.map(([,y]) => y);
    const left = Math.floor(Math.min(...xs)) - 4, top = Math.floor(Math.min(...ys)) - 18;
    const width = Math.ceil(Math.max(...xs)) - left + 28, height = Math.ceil(Math.max(...ys)) - top + 6;
    const bitmap = ctx.canvas.ownerDocument.createElement('canvas');
    bitmap.width = width*2; bitmap.height = height*2;
    const pen = bitmap.getContext('2d');
    pen.scale(2,2); pen.translate(-left,-top);
    pen.lineCap = 'round'; pen.lineJoin = 'round';
    const parent = parents.get(b.parentId);
    faceDepth(pen, { ...b, points:b.face });
    pen.save();
    path(pen,b.face); pen.clip();
    pen.save();
    // The paint and door hardware are cut out of the intact panel's mural.
    pen.translate(-b.offsetX, -b.offsetY);
    if (b.kind === 'roof') roofPaint(pen,parent);
    else wallPaint(pen,parent);
    pen.restore();

    const seed = (parent.x|0)*19 + b.partIndex*127;
    const rand = noise(seed);
    for (const seam of b.cuts) {
      line(pen,seam,'#513d32',10);
      line(pen,seam,'#a36c45',6.5);
      line(pen,seam,'#e1b376',3.4);
      for (let i=2; i<seam.length-1; i+=2) {
        const [x,y] = seam[i];
        line(pen,[[x,y],[x*.87+2,y*.86],[x*.77,y*.73]],'#563f33',1.9);
      }
    }

    // Charred rim and chipped grain sit on the wood. The opening itself is
    // erased only from this transparent sprite so the yard shows through.
    const distance = Math.hypot(b.mark.x,b.mark.y);
    const strength = Math.max(.16,1-distance/210);
    const perforated = distance<86 || (distance<139 && b.partIndex===0);
    const cx = Math.max(-b.w*.32,Math.min(b.w*.32,b.mark.x*.46));
    const cy = Math.max(-b.h*.34,Math.min(b.h*.34,b.mark.y*.46));
    const size = (0.66+strength*.42)*Math.min(22,b.w*.19,b.h*.24);
    pen.globalAlpha = .38+strength*.62;
    const soot = pen.createRadialGradient(cx,cy,size*.52,cx,cy,size*2.1);
    soot.addColorStop(0,'rgba(45,39,33,.96)');
    soot.addColorStop(.48,'rgba(59,42,35,.7)');
    soot.addColorStop(1,'rgba(65,42,31,0)');
    ellipse(pen,cx,cy,size*2.1,size*2.1,soot);
    const aspect = b.partIndex%2 ? .68 : .94;
    const hole = [[-.8,-.42],[-.44,-.67],[-.31,-1.23],[-.05,-.67],
      [.35,-.88],[.73,-.48],[.62,-.18],[.95,.12],[.5,.40],[.32,.99],
      [.08,.64],[-.42,1.12],[-.52,.45],[-.87,.23]].map(([x,y]) =>
        [cx+x*size*aspect+(rand()-.5)*2,cy+y*size+(rand()-.5)*3]);
    if (perforated) {
      pen.globalAlpha=1;
      path(pen,hole,'#584338','#513d32',5);
      line(pen,hole.slice(2,7),'#bd9062',2.8);
    }
    for (let i=0;i<15;i++) {
      const angle=rand()*Math.PI*2, radius=size*(1.2+rand()*1.5);
      const x=cx+Math.cos(angle)*radius, y=cy+Math.sin(angle)*radius;
      line(pen,[[x,y],[x+1,y-3-rand()*5]],i%4?'rgba(63,44,35,.64)':'#d69962',1.7);
    }
    for (const i of [1,6,9]) {
      const [x,y]=hole[i], dx=x-cx,dy=y-cy;
      line(pen,[[x,y],[x+dx*.48-2,y+dy*.58],[x+dx*.77+2,y+dy*.72],[x+dx*1.21,y+dy*1.35]],'#533d33',2);
    }
    if (perforated) {
      pen.globalAlpha=1;
      pen.globalCompositeOperation='destination-out';
      path(pen,hole,'#000');
    }
    pen.restore();
    path(pen,b.face,null,'#533e33',1.8);
    sprite={bitmap,left,top,width,height};
    fragmentSprites.set(spriteKey,sprite);
  }
  ctx.drawImage(sprite.bitmap,sprite.left,sprite.top,sprite.width,sprite.height);
}

// Each bay carries its own piece of the marquee when the arcade falls.
function paintArcadeBay(ctx,b) {
  const l=-b.w/2,r=b.w/2,t=-b.h/2,d=b.h/2;
  const dark='#362d42', teal='#6de9d1', gold='#ffe495', pink='#ee785f';
  path(ctx,[[l,t],[l+6,t-4],[r+6,t-4],[r+6,d-4],[r,d],[l,d]],'#946680',dark,1.7);
  rect(ctx,l,t,b.w,b.h,b.kind==='tile'?'#953f59':'#674454');
  if (b.kind==='tile') {
    rect(ctx,l,t,b.w,3,b.floor%2 ? teal : pink);
    for (let x=l+4;x<r-1;x+=10) rect(ctx,x,d-3,4,2,gold);
    if (b.crown) {
      path(ctx,[[-20,t],[-20,t-7],[-13,t-7],[-13,t-12],[13,t-12],[13,t-7],[20,t-7],[20,t]],dark,pink,2);
      for (let i=-1;i<=1;i++) rect(ctx,i*8-2,t-8,4,4,teal);
    }
    return;
  }
  rect(ctx,l+4,t+3,b.w-8,b.h-6,dark);
  rect(ctx,l+6,t+5,b.w-12,2,teal);
  if (b.floor===2) {
    printing(ctx,'ARCADE'[b.col],1,2,28,pink);
    printing(ctx,'ARCADE'[b.col],0,0,28,gold);
  } else if (b.floor===0) {
    for (const x of [-9,8]) {
      rect(ctx,x-6,t+10,12,17,pink);
      rect(ctx,x-4,t+12,8,6,'#295563');
      rect(ctx,x-3,t+13,4,2,teal);
      rect(ctx,x-5,t+21,10,2,gold);
      rect(ctx,x-5,t+23,10,6,'#87516a');
    }
  } else {
    path(ctx,[[-16,7],[-7,-1],[0,6],[11,-6],[16,-3]],null,teal,2.6);
    for (let i=0;i<3;i++) rect(ctx,l+9+i*10,d-7,4,2,pink);
    rect(ctx,-11,t+10,3,3,gold);
  }
  if (b.wear>.28) line(ctx,[[l,t+8],[l+12,t+11],[l+8,t+17],[l+21,t+23]],'#dfb3ac',2);
}

function paintTowerPiece(ctx,b) {
  const l=-b.w/2, r=b.w/2, t=-b.h/2, d=b.h/2;
  const isTile=b.kind==='tile';
  if (b.kind==='crumb') {
    const slate=b.skin==='slate', glass=b.skin==='glass';
    const top=slate?'#afc6bc':glass?'#a2cbb9':'#e8c487';
    const side=slate?'#385963':glass?'#355c60':'#825441';
    path(ctx,b.points,side,'#41473c',1.4);
    path(ctx,b.points.map(([x,y])=>[x+1,y-2]),slate?'#69928f':glass?'#6a9e9b':'#bd8954',null);
    line(ctx,b.points.slice(0,3).map(([x,y])=>[x+1,y-2]),top,1.8);
    return;
  }
  if (b.venue==='arcade') return paintArcadeBay(ctx,b);
  const depth=isTile?7:5;
  path(ctx,[[l,t],[l+depth,t-4],[r+depth,t-4],[r,t]],isTile?'#a4c4b8':'#f1ce92',ink,1.3);
  path(ctx,[[r,t],[r+depth,t-4],[r+depth,d-4],[r,d]],isTile?'#486e70':'#af804b',ink,1.5);
  if (isTile) {
    round(ctx,l,t,b.w,b.h,2,b.crown?'#2f655e':b.floor%2?'#517f82':'#588c89','#354f4c',1.6);
    rect(ctx,l+1,t+1,b.w-2,2.3,'#c5dbca');
    rect(ctx,l+1,d-4,b.w-2,2,'#355d61');
    if (b.crown) {
      // The little marquee travels with the highest reusable floor tile.
      path(ctx,[[-17,t],[-17,t-5],[-10,t-5],[-10,t-10],[0,t-15],[10,t-10],[10,t-5],[17,t-5],[17,t]],'#d9ae64','#4f5b4d',1.6);
      line(ctx,[[-6,t-5],[0,t-9],[6,t-5]],'#faf0b6',1.6);
      printing(ctx,'W',0,0,11,'#fae6ab');
    } else {
      for(const x of [l+8,0,r-8]) line(ctx,[[x-3,0],[x+3,0]],'#afc9b9',1.5);
    }
    return;
  }
  round(ctx,l,t,b.w,b.h,1.6,'#d7a76b','#6b5840',1.5);
  for(const y of [t+10,t+20,d-5]) {
    line(ctx,[[l+1,y],[l+6,y]],'#927153',1.6);
    line(ctx,[[r-5,y+2],[r,y+2]],'#927153',1.6);
  }
  // Salvage-yard deco windows make the little modules read as a facade.
  const wx=l+7, wy=t+3, ww=b.w-14, wh=b.h-7;
  rect(ctx,wx,wy,ww,wh,'#fff0c7');
  rect(ctx,wx+2,wy+2,ww-4,wh-4,'#335e64');
  rect(ctx,wx+4,wy+3,ww*.34,wh-6,'#638e8e');
  path(ctx,[[wx+ww*.58,wy+2],[wx+ww-3,wy+2],[wx+ww-3,wy+6],[wx+ww*.58,wy+wh-3]],'#92b1a1');
  rect(ctx,-1,wy+1,2,wh-2,'#dbc499');
  line(ctx,[[wx-2,d-2],[r-5,d-2]],'#926642',1.6);
  if (b.wear>.28) {
    const k=Math.min(1,b.wear);
    line(ctx,[[l,t+7],[l+9,t+11],[l+5,t+14],[l+7+11*k,t+17]],'#644937',1.6+1.2*k);
    if (k>.62) line(ctx,[[r,t+5],[r-11,t+12],[r-7,t+15],[r-16,t+21]],'#614939',2);
  }
}

function paintPiece(ctx,b){
  ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.a || 0);
  if (b.kind==='tile' || b.kind==='wafer' || b.kind==='crumb') {
    if (b.kind==='wafer') ctx.scale(1,waferScale(b.wear));
    paintTowerPiece(ctx,b);
    ctx.restore();
    return;
  }
  if (b.parentId) {
    const scale=panelScale(b.pitch);
    // Expose the edge as the mural turns away from the camera. Both layers
    // share the projected hull used by the contact solver.
    if (b.pitch>.18) {
      const edge=b.kind==='roof'?'#514644':'#644537';
      path(ctx,b.points.map(([x,y])=>[x,y*scale+2*Math.sin(b.pitch)]),edge,edge,1.4);
    }
    ctx.scale(1,scale);
    paintFragment(ctx,b);
    ctx.restore();
    return;
  }
  faceDepth(ctx,b);
  if(b.kind==='roof')roofPaint(ctx,b);
  else if(b.kind==='wall')wallPaint(ctx,b);
  else if(b.kind==='frame')framePaint(ctx,b);
  else propPaint(ctx,b);
  ctx.restore();
}
function paintGroundLabels(ctx,patch){
  const left=WORLD.zoneLeft, right=WORLD.zoneRight, mid=(left+right)/2, y=floor+(patch?99:61);
  for (const [x,sign] of [[left,1],[right,-1]]) {
    line(ctx,[[x,y-8],[x,y+4],[mid-sign*86,y+4]],'#a98c5f',2);
    line(ctx,[[x+sign*5,y-8],[x+sign*5,y-3]],'#b89a69',1.7);
  }
  round(ctx,mid-78,y-12,156,32,7,'#46675a');
  rect(ctx,mid-59,y-8,118,1,'rgba(243,237,196,.18)');
  for(const x of [mid-69,mid+69])ellipse(ctx,x,y+4,2.1,2.1,'#ddc68a');
  printing(ctx,'DROP ZONE',mid,y+4,17,'#fff0c7');
  // Small sign is attached to the fence, like a label on the playset.
  const fx=WORLD.fenceX+72, fy=floor-38;
  round(ctx,fx,fy-10,118,21,2,'#e0ceaa','#7a7259',1.3);
  printing(ctx,'NEIGHBOR’S FENCE',fx+59,fy+1,10,'#5a5848');
}
function circle(ctx,x,y,r,fill,stroke,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function arrow(ctx,s,color) {
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(Math.atan2(s.dy,s.dx));
  path(ctx,[[-10,-3],[1,-3],[1,-9],[12,0],[1,9],[1,3],[-10,3]],color);
  ctx.restore();
}
function socketBadge(ctx,s,fitted,active,remove,targets){
  const direction=s.id==='sweep'?-1:1;
  const tagX=s.tagX ?? (s.id==='sweep'?252:s.id==='tuck'?646:666);
  const tagY=s.tagY ?? (s.id==='sweep'?363:s.id==='tuck'?350:220);
  const tagW=s.label.length*10+26, tagH=27;
  const join=tagX-direction*tagW/2, elbow=join-direction*19;
  const points=[[s.x+direction*16,s.y],[elbow,tagY],[join,tagY]];
  line(ctx,points,'rgba(57,62,50,.54)',4.4);line(ctx,points,'#f4eed6',2);
  if(active)circle(ctx,s.x,s.y,22,'rgba(255,218,131,.38)',ivory,2);
  circle(ctx,s.x,s.y+1.8,16.5,'rgba(43,52,45,.34)');
  if(fitted) {
    const face=remove?'#8a483a':'#326353';
    if(s.id==='tuck') {
      round(ctx,s.x-16,s.y-16,32,32,5,brass,ink,2.4);
      round(ctx,s.x-12,s.y-12,24,24,3,face,'#ffe7b0',1.4);
    } else if(s.id==='sweep') {
      for(const [r,fill,edge] of [[20,brass,ink],[15,face,'#ffe7b0']]) {
        path(ctx,[[s.x-r,s.y],[s.x,s.y-r*.8],[s.x+r,s.y],[s.x,s.y+r*.8]],fill,edge,1.8);
      }
    } else {
      circle(ctx,s.x,s.y,16.7,brass,ink,2.4);
      circle(ctx,s.x,s.y,12.6,face,'#ffe7b0',1.4);
    }
  } else{
    circle(ctx,s.x,s.y,15.5,'#fff3d9',pine,2);
    ctx.setLineDash([2,4]);ctx.beginPath();ctx.arc(s.x,s.y,18.3,0,Math.PI*2);
    ctx.strokeStyle='#fff5d8';ctx.lineWidth=1.8;ctx.stroke();ctx.setLineDash([]);
  }
  arrow(ctx,s,fitted?'#fff2cc':pine);
  round(ctx,tagX-tagW/2,tagY-tagH/2,tagW,tagH,tagH/2,fitted?pine:'#fff3d9',fitted?'#ffe3a4':pine,1.7);
  printing(ctx,s.label.toUpperCase(),tagX,tagY+1,15,fitted?'#fff0c7':pine);
  targets.push({left:tagX-tagW/2-3,right:tagX+tagW/2+3,top:tagY-tagH/2-3,bottom:tagY+tagH/2+3,x:s.x,y:s.y});
}
// Pixel clusters stay seated in the turf after their collision bodies retire.
function rubblePile(ctx,p) {
  const seed = [...p.id].reduce((n,ch)=>Math.imul(n,31)+ch.charCodeAt(0)|0,23);
  const rng = noise(seed);
  if (p.bedHeight) {
    const x=p.bedX,h=p.bedHeight,y=floor;
    path(ctx,[[x-18,y+1],[x-14,y-h*.87],[x+8,y-h],[x+18,y+1]],'#8b7964','#645c50',1);
    const freckles=noise(Math.round(x*47));
    for(let i=0;i<Math.ceil(h*.95);i++) {
      const dx=freckles()*23-12, dy=freckles()*Math.max(1,h-4);
      const tint=['#507775','#d3b085','#857266','#c4c8ac'][i%4];
      rect(ctx,x+dx,y-2-dy,3+freckles()*5,2+freckles()*2,tint);
    }
    return;
  }
  const wood = p.kind==='wall';
  const dark = wood?'#583c44':'#554841';
  const mid = wood?'#a84e43':'#ae7446';
  const light = wood?'#ec9260':'#e8b76b';
  const step = 3;
  const x = Math.round(p.x/step)*step, y = p.y+3;
  const units = Math.max(6,Math.round(p.width/step));
  rect(ctx,x-units*step/2-3,y,units*step+6,3,'#646956');
  for (let i=0;i<units;i++) {
    const arch = Math.sin(Math.PI*(i+.5)/units);
    const height = 1+Math.floor(arch*(1+rng()*(wood?4:2)));
    const px=x+(i-units/2)*step, top=y-height*step;
    rect(ctx,px,top,step,height*step,dark);
    if (height>1) rect(ctx,px,top,step,(height-1)*step,rng()>.35?mid:light);
  }
}

function groundBurst(ctx,hit,t,front) {
  const rng = noise(Math.round(hit.x*83+hit.time*211));
  const life = 1.1, fade = Math.max(0,1-t/life);
  const pixel = v=>Math.round(v/3)*3;
  for(let i=0;i<6;i++) {
    const sign = i%2 ? 1 : -1;
    const travel = (19+rng()*51)*(.5+hit.power);
    const height = 7+rng()*15;
    const x = pixel(hit.x+sign*(3+travel*(1-Math.exp(-3*t))));
    if(front) {
      if(i>2 || t>.91) continue;
      const bounce = Math.abs(Math.sin(t*10+i*.4))*(1-t/.92);
      const y = pixel(hit.y+3-height*bounce);
      rect(ctx,x,y,6,3,'#63483e');
      rect(ctx,x+(Math.floor(t*15)%2)*3,y-3,3,3,i%2?'#d99a61':'#e7c085');
    } else {
      const y=pixel(hit.y-4-height*Math.sin(Math.min(1,t/life)*1.8));
      const w=3*Math.max(2,Math.round((2+hit.power*2+4*t)*fade));
      ctx.globalAlpha=fade*.76;
      rect(ctx,x-w,y-3,2*w,9,'#b69d7e');
      rect(ctx,x-w+3,y-6,2*w-6,9,'#ddc39d');
      rect(ctx,x-w+6,y-9,Math.max(3,w-3),6,'#f4dfb6');
    }
  }
  ctx.globalAlpha=1;
}

function effects(ctx,scene,front){
  // Event time and positions define all particles, including at half-speed.
  const dustCells=new Set();
  for(const hit of scene.events || []){
    const t=scene.time-hit.time;
    if(t<0 || hit.power<=.07 || hit.type==='beat') continue;
    if (hit.type==='ground' || hit.type==='bed' || hit.type==='crush') {
      const cell=Math.floor(hit.x/46)+','+Math.floor(hit.y/30)+','+Math.floor(hit.time*4);
      if(t<1.1 && !dustCells.has(cell)) {
        groundBurst(ctx,hit,t,front);
        dustCells.add(cell);
      }
      continue;
    }
    if(t>.64) continue;
    const fade=Math.max(0,1-t/.64);
    const rng=noise(Math.round(hit.x*19+hit.y*41+hit.time*101));
    const num=2+Math.floor(hit.power*4);
    for(let i=0;i<num;i++){
      const side=i%2===0?-1:1,speed=16+rng()*58;
      const xx=hit.x+side*(5+t*speed), yy=hit.y-3-t*(15+rng()*40);
      if(front){
        if(t>.3 || i>2)continue;
        line(ctx,[[xx,yy],[xx+side*(2+3*fade),yy-3*fade]],'rgba(255,243,199,'+(fade*.82)+')',1.8);
      } else{
        ctx.globalAlpha=fade*(.24+.19*hit.power);
        ellipse(ctx,xx,yy,4+9*t+hit.power*3,3+7*t+hit.power*2,'#f8e4b8');
      }
    }
    ctx.globalAlpha=1;
  }
}
// Low decorative hatches belong to the toy console. Each opens onto an arrow dial.
function panelCover(ctx,s) {
  const x=s.x-27,y=s.y-20;
  rect(ctx,x+2,y+4,54,40,'#253e3c');
  rect(ctx,x,y,54,38,'#394e49');
  rect(ctx,x+3,y+3,48,31,'#859286');
  rect(ctx,x+6,y+6,42,22,'#546d66');
  for(let i=0;i<3;i++) rect(ctx,x+11+i*10,y+8,5,3,'#acc2a8');
  rect(ctx,x+19,y+30,16,5,'#d9a754');
  for(const dx of [5,46]) rect(ctx,x+dx,y+4,3,3,'#ebdcb3');
  printing(ctx,'LIFT',s.x,s.y+1,12,'#fff3d8');
}

function toyPlunger(ctx,pressed) {
  const x=158,y=floor;
  const lift=pressed?0:10;
  rect(ctx,x-3,y-29-lift,8,26,'#334440');
  rect(ctx,x-20,y-36-lift,41,10,'#453a36');
  rect(ctx,x-18,y-35-lift,37,5,'#efa344');
  path(ctx,[[x-23,y-17],[x+21,y-17],[x+27,y-5],[x-28,y-5]],'#ea6742',ink,2);
  rect(ctx,x-28,y-5,55,6,'#583c39');
  rect(ctx,x-17,y-14,14,3,'#ffc37b');
}

function fuseTrail(ctx,scene) {
  const dest=scene.sockets.find(s=>s.id===scene.placed[0]);
  if(!dest) return;
  const pts=[[181,floor-5],[222,floor-5],[242,floor+10],[292,floor+10],
    [310,floor-2],[345,floor-2],[358,floor+6],[dest.x-16,floor+6],[dest.x,dest.y]];
  const lengths=pts.slice(1).map(([x,y],i)=>Math.hypot(x-pts[i][0],y-pts[i][1]));
  line(ctx,pts,'#3e423a',8);line(ctx,pts,'#e4bc79',4);
  const p=Math.max(0,Math.min(1,scene.fuse));
  let travel=p*lengths.reduce((a,b)=>a+b,0);
  const burned=[pts[0]];
  for(let i=0;i<lengths.length;i++){
    const u=Math.min(1,travel/lengths[i]);
    burned.push([pts[i][0]+u*(pts[i+1][0]-pts[i][0]),pts[i][1]+u*(pts[i+1][1]-pts[i][1])]);
    if(u<1) break;
    travel-=lengths[i];
  }
  line(ctx,burned,'#67433d',5);
  const [x,y]=burned.at(-1);
  const q=Math.floor(p*22)%3;
  path(ctx,[[x-24,y],[x-8,y-5],[x,y-21],[x+6,y-5],[x+20,y],
    [x+6,y+5],[x,y+16],[x-7,y+5]],'#ffca36','#713a28',2.5);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.3*q,r=17+(i+q)%3*4;
    rect(ctx,Math.round((x+Math.cos(a)*r)/2)*2,Math.round((y+Math.sin(a)*r)/2)*2,4,4,'#ffc245');
  }
  rect(ctx,x-8,y-4,16,8,'#fc961f');rect(ctx,x-4,y-8,8,16,'#ffd746');rect(ctx,x-4,y-4,8,8,'#fff8cd');
}

function patchCircuit(ctx,scene) {
  const board=scene.board,editing=scene.phase==='prep',lit=scene.phase==='countdown';
  const now=scene.time || 0;
  if (!editing && !lit && (scene.phase==='results' || now>(scene.sequence.at(-1)?.at ?? 0)+.32)) return;
  const [bx,by]=dockPoint(board.dock),input=inletPath(board);
  const cable=(points,color)=>{line(ctx,points,'#34463e',5);line(ctx,points,color,2.3);};
  function glow(points,u) {
    const trace=tracePath(points,u),[x,y]=trace.at(-1);
    line(ctx,trace,'#ffd661',3);
    circle(ctx,x,y,6,'#ffd24b','#6b4a23',1.3);
    circle(ctx,x,y,2.7,'#fffbe1');
  }
  cable(input,'#dbb980');
  const muted=board.pins.includes(restPin(board.dock));
  for (const p of board.pieces) {
    const spot=scene.sockets.find(s=>s.id===p.id),out=outletPath(board,{...spot,lane:p.lane});
    const pulse=scene.sequence.find(q=>q.id===p.id);
    ctx.save();
    if (p.lane==='echo') ctx.setLineDash([5,4]);
    cable(out,p.lane==='lead'?'#f3ad52':muted?'#a49a90':'#8ddbc9');
    ctx.restore();
    if (lit && scene.fuse>.72 && pulse?.at===0) glow(out,(scene.fuse-.72)/.28);
    if (!lit && !editing && pulse && pulse.at>0 && now>=pulse.at-.15 && now<=pulse.at+.045)
      glow(out,(now-pulse.at+.15)/.15);
  }
  for (let i=1;i<=4;i++) {
    const [x,y]=pinPoint(i);
    const fitted=board.pins.includes(i);
    circle(ctx,x,y,8,fitted?'#f8d17d':'#f5eee0',ink,1.6);
    printing(ctx,i===restPin(board.dock)?'×':String(i),x,y+.5,11,ink);
  }
  round(ctx,bx-17,by-10,34,21,3,ink,'#f6d7a3',1.8);
  printing(ctx,'BOX',bx,by,9,'#fff4d6');
  for (const [i,on] of [true,!muted].entries()) rect(ctx,bx-11+i*14,by+5,8,2,on?'#91e1b9':'#a36c5c');
  if (lit && scene.fuse<=.72) glow(input,scene.fuse/.72);
  if (editing || lit) {
    ctx.save();ctx.translate(INLET[0]-181,INLET[1]-(floor-5));toyPlunger(ctx,lit);ctx.restore();
    for (const s of scene.sockets) {
      const p=board.pieces.find(item=>item.id===s.id);
      if (!p && !editing) continue;
      const selected=scene.selectedSocket===s.id;
      if (selected) round(ctx,s.x-19,s.y-16,38,32,6,'#f7bf56',ink,1.5);
      round(ctx,s.x-16,s.y-13,32,26,5,p?pine:'#fff4d7',ink,1.8);
      printing(ctx,p?tokenGlyph(p):SYMBOLS[s.band],s.x,s.y-3,14,p?'#fff3bf':pine);
      printing(ctx,p?s.id+'·'+(p.lane==='lead'?'L':'E'):s.id,s.x,s.y+7,8,p?'#d2e9da':ink);
    }
  }
}

function framing(box,scene) {
  const tower=scene.yard==='tower',patch=!!scene.board;
  if (!tower && !patch) return {cx:scene.closeUp?473:W/2,cy:scene.closeUp?406:H/2,
    scale:Math.min(box.width/W,box.height/H)*(scene.closeUp?2.05:scene.zoom || 1)};
  const wide=scene.yard==='arcade',editing=['prep','countdown'].includes(scene.phase);
  if (scene.closeUp) return {cx:473,cy:412,scale:Math.min(box.width/(wide?370:236),box.height/218)};
  const shotWidth=wide?485:tower?380:400, shotHeight=tower?542:395;
  const base=Math.min(box.width/shotWidth,box.height/shotHeight);
  const cy=tower?322:395;
  if (editing && !(tower && !patch && scene.phase==='countdown')) return {cx:473,cy,scale:base};
  const blend=editing ? 1 : Math.min(1,(scene.time || 0)/.8);
  let left=210,right=785,top=tower?68:162;
  for (const b of scene.bodies) {
    const radius=Math.hypot(b.w,b.h)/2;
    left=Math.min(left,b.x-radius-9);right=Math.max(right,b.x+radius+9);top=Math.min(top,b.y-radius-12);
  }
  if (editing) left=126;
  const scale=Math.min(box.width/(right-left),box.height/(560-top));
  return {cx:473+((left+right)/2-473)*blend,cy:cy+((top+560)/2-cy)*blend,scale:base+(scale-base)*blend};
}

export function renderScene(canvas,scene) {
  const box=canvas.getBoundingClientRect();
  if(!box.width || !box.height)return;
  const dpr=Math.min(2.25,canvas.ownerDocument.defaultView.devicePixelRatio || 1);
  const width=Math.max(1,Math.round(box.width*dpr)),height=Math.max(1,Math.round(box.height*dpr));
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const screen=canvas.getContext('2d');
  if(!screen)return;
  if(!pixelLayer) pixelLayer=canvas.ownerDocument.createElement('canvas');
  const sceneWidth=Math.min(512,width), sceneHeight=Math.max(1,Math.round(sceneWidth*box.height/box.width));
  if(pixelLayer.width!==sceneWidth)pixelLayer.width=sceneWidth;
  if(pixelLayer.height!==sceneHeight)pixelLayer.height=sceneHeight;
  const ctx=pixelLayer.getContext('2d');
  if(!landscape)landscape=makeLandscape(canvas);
  const {cx,cy,scale}=framing(box,scene);
  const t=scene.time || 0, amount=scene.shake || 0;
  const tx=box.width/2-cx*scale+(Math.cos(t*76)*7.6+Math.sin(t*109)*2.0)*scale*amount;
  const ty=box.height/2-cy*scale+(Math.sin(t*91)*5.5-Math.cos(t*56)*2.4)*scale*amount;
  const targets=[];
  transforms.set(canvas,{tx,ty,scale,targets});
  ctx.setTransform(sceneWidth/box.width,0,0,sceneHeight/box.height,0,0);
  rect(ctx,0,0,box.width,box.height,'#87bcc3');
  const turf=ty+(H+115)*scale;
  rect(ctx,0,turf,box.width,Math.max(0,box.height-turf),'#d7b98a');
  ctx.translate(tx,ty);ctx.scale(scale,scale);
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.drawImage(landscape,-120,-120,W+240,H+240);
  const bodies=scene.bodies || [];
  for(const b of bodies){
    const h=Math.max(0,floor-b.y-b.h*.5);
    const alpha=(b.kind==='roof'?.12:.16)*Math.max(.15,1-h/480);
    ellipse(ctx,b.x+5,floor+4,Math.max(7,b.w*.45),Math.max(2.5,Math.min(6,b.w*.045)),'rgba(61,61,41,'+alpha+')');
  }
  const ridges=new Map();
  for(const p of scene.rubble || []) {
    if (p.bedHeight) ridges.set(p.bedX,p);
    else rubblePile(ctx,p);
  }
  for(const p of ridges.values()) rubblePile(ctx,p);
  effects(ctx,scene,false);
  for(const b of bodies)paintPiece(ctx,b);
  effects(ctx,scene,true);
  if(!scene.board && (scene.phase==='prep' || scene.phase==='countdown')) {
    if(scene.phase==='countdown') fuseTrail(ctx,scene);
    toyPlunger(ctx,scene.phase==='countdown');
  }
  screen.setTransform(1,0,0,1,0,0);
  screen.imageSmoothingEnabled=false;
  screen.drawImage(pixelLayer,0,0,width,height);
  screen.setTransform(width/box.width,0,0,height/box.height,0,0);
  screen.translate(tx,ty);screen.scale(scale,scale);
  screen.lineCap='round';screen.lineJoin='round';
  paintGroundLabels(screen,scene.board);
  if (scene.board) {
    if (scene.phase==='prep') {
      for (const b of bodies) {
        if (b.kind==='prop' || b.kind==='tile' || b.kind==='frame') continue;
        const y=b.y-b.h*.23;
        round(screen,b.x-1,y-6,20,12,4,'#f5e5bb',ink,1);
        printing(screen,SYMBOLS[pieceBand(b)]+'ABCD'[pieceAccent(b)],b.x+9,y+.5,8.4,pine);
      }
    }
    patchCircuit(screen,scene);
  }
  if (!scene.board && (scene.phase==='prep' || scene.phase==='countdown')){
    const installed=new Set(scene.placed || []);
    for(const s of scene.sockets || []){
      if(scene.phase==='prep' && !scene.opened.includes(s.id)) panelCover(screen,s);
      else if(scene.phase==='prep' || installed.has(s.id)) socketBadge(screen,s,installed.has(s.id),s.id===scene.selectedSocket,scene.removing,targets);
    }
  }
  if (scene.phase!=='results') drawBeatBursts(screen,scene.events,scene.time,scene.reducedMotion,scene.boomTiming);
}
// Pointer on a tag lands on its attached socket just like tapping the arrow.
export function scenePoint(canvas,clientX,clientY){
  const view=transforms.get(canvas);
  if(!view)return null;
  const bounds=canvas.getBoundingClientRect();
  const x=(clientX-bounds.left-view.tx)/view.scale,y=(clientY-bounds.top-view.ty)/view.scale;
  const attached=view.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom);
  return attached?{x:attached.x,y:attached.y}:{x,y};
}
