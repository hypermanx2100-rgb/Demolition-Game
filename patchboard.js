// A musical toy board. Sockets address sets of matching symbols across the playset.
export const SYMBOLS=['●','◆','★'];
export const SYMBOL_NAMES=['Dot','Diamond','Star'];
export const DIRECTIONS=['↑','↗','→','↘','↓','↙','←','↖'];
export const DIR_NAMES=['Up','Up right','Right','Down right','Down','Down left','Left','Up left'];
export const TOOLS={arrow:'Arrow',pop:'Pop',pixel:'Pixel Split'};
export const boardLimit=yard=>({barn:3,tower:6,arcade:5}[yard]);
export const freshBoard=()=>({pieces:[],dock:'left',pins:[],pattern:'chord',gap:.75});
export const restPin=dock=>({left:2,middle:4,right:1}[dock]);
export const dockPoint=dock=>[{left:363,middle:473,right:583}[dock],487];
export const pinPoint=pin=>[360+(pin-1)*70,510+(pin%2)*13];
export const INLET=[319,475];

export function boardSockets(yard) {
  const pitch={barn:54,tower:44,arcade:88}[yard];
  return Array.from({length:12},(_,i)=>{
    const row=Math.floor(i/4),col=i%4;
    const id='ABCD'[col]+(3-row),band=(col+row*2)%3;
    return {id,accent:col,x:473+(col-1.5)*pitch,y:350+row*44,band,label:id+' '+SYMBOL_NAMES[band]};
  });
}

// The letter printed next to an emblem gives that piece a pinball-style boost.
export function pieceAccent(b) {
  if (Number.isInteger(b.floor)) return (b.floor+b.col*3)%4;
  const id=b.parentId || b.id;
  return [...id].reduce((n,c)=>(n*3+c.charCodeAt(0))%4,0);
}

export function pieceBand(b) {
  if (Number.isInteger(b.floor)) return (b.col+2*b.floor)%3;
  let n=0;
  for (const c of b.parentId || b.id) n+=c.charCodeAt(0);
  return n%3;
}

export function planBoard(board,yard) {
  const sockets=boardSockets(yard);
  const timed=[];
  const gap=board.pattern==='roll' ? .15 : 0;
  const lead=board.pieces.filter(p=>p.lane==='lead');
  const echo=board.pieces.filter(p=>p.lane==='echo');
  const muted=board.pins.includes(restPin(board.dock));
  function bank(pieces,start) {
    pieces.forEach((p,i)=>{
      const socket=sockets.find(s=>s.id===p.id);
      if (socket) timed.push({...socket,...p,at:start+i*gap});
    });
  }
  bank(lead,0);
  if (!muted) bank(echo,Math.max(0,lead.length-1)*gap+board.gap);
  return timed;
}

export function inletPath(board) {
  return [INLET,...board.pins.map(pinPoint),dockPoint(board.dock)];
}

export function outletPath(board,point) {
  const [x,y]=dockPoint(board.dock);
  const rail=point.lane==='echo' ? 466 : 475;
  return [[x,y],[x,rail],[point.x,rail],[point.x,point.y]];
}

export function tracePath(points,progress) {
  const lengths=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]));
  let distance=Math.max(0,Math.min(1,progress))*lengths.reduce((sum,n)=>sum+n,0);
  const trace=[points[0]];
  for (let i=0;i<lengths.length;i++) {
    if (!lengths[i]) continue;
    const frac=Math.min(1,distance/lengths[i]);
    trace.push(points[i].map((n,j)=>n+(points[i+1][j]-n)*frac));
    if (frac<1) break;
    distance-=lengths[i];
  }
  return trace;
}

export function tokenGlyph(p) {
  return p.type==='arrow' ? DIRECTIONS[p.dir] : p.type==='pop' ? 'P'+p.level : '✦';
}
