import { boardLimit, boardSockets, DIR_NAMES, DIRECTIONS, restPin, SYMBOL_NAMES, SYMBOLS, TOOLS, tokenGlyph } from './patchboard.js';

export function createBench(getSetup,refresh,play) {
  const el=id=>document.getElementById(id);
  const defaults=()=>({type:'arrow',dir:0,level:1,lane:'lead'});
  let selected=null,moving=false,brush=defaults();
  const findPiece=id=>getSetup().board.pieces.find(p=>p.id===id);
  function snapshot() {
    return {selected,moving,brush:{...brush},routerOpen:el('patch-router').open};
  }
  function reset(state) {
    selected=state?.selected || null;
    moving=state?.moving || false;
    brush={...(state?.brush || defaults())};
    el('patch-router').open=state?.routerOpen || false;
  }

  function pick(id) {
    const {board,building}=getSetup(),p=findPiece(id);
    if (moving && selected) {
      if (p && id!==selected) return refresh(id+' already has a token. Choose an empty point.');
      findPiece(selected).id=id; selected=id; moving=false;
      play('place'); return refresh('Token moved to '+id+'.');
    }
    if (p) {
      selected=selected===id ? null : id;
      if (selected) brush={type:p.type,dir:p.dir,level:p.level,lane:p.lane};
      return refresh(selected ? id+' selected. Change its controls or choose Move token.' : 'Choose a point for the next token.');
    }
    if (board.pieces.length>=boardLimit(building)) return refresh('Tray full. Select a token to move or remove.');
    board.pieces.push({id,...brush});
    selected=id; play('place'); refresh(TOOLS[brush.type]+' fitted at '+id+'.');
  }
  function pin(n) {
    const b=getSetup().board;
    b.pins=b.pins.includes(n)?b.pins.filter(i=>i!==n):[...b.pins,n];
    play('place'); refresh('Signal route updated.');
  }
  function button(parent,attr,value,act) {
    const b=document.createElement('button');
    b.type='button'; b.dataset[attr]=value; b.addEventListener('click',act); parent.append(b);
    return b;
  }
  const socketButtons=new Map(), pinButtons=new Map();
  for (const s of boardSockets('tower')) socketButtons.set(s.id,button(el('snap-grid'),'snap',s.id,()=>pick(s.id)));
  for (let n=1;n<=4;n++) pinButtons.set(n,button(el('pin-bank'),'pin',n,()=>pin(n)));
  DIRECTIONS.forEach((glyph,i)=>el('patch-dir').add(new Option(glyph+' '+DIR_NAMES[i],String(i))));
  const fields={'patch-type':'type','patch-dir':'dir','patch-level':'level','patch-lane':'lane'};
  for (const [id,key] of Object.entries(fields)) el(id).addEventListener('change',()=>{
    const v=el(id).value;
    brush[key]=key==='dir'||key==='level' ? Number(v) : v;
    const p=findPiece(selected);
    if (p) p[key]=brush[key];
    refresh(p ? selected+' updated.' : 'Tap a snap point to fit the token.');
  });
  for (const key of ['dock','pattern','gap']) el('patch-'+key).addEventListener('change',()=>{
    const value=el('patch-'+key).value;
    getSetup().board[key]=key==='gap' ? Number(value) : value;
    refresh('Signal box updated.');
  });
  function laneNeighbor(delta) {
    const pieces=getSetup().board.pieces,p=findPiece(selected);
    if (!p) return;
    const lane=pieces.filter(q=>q.lane===p.lane);
    return lane[lane.indexOf(p)+delta];
  }
  for (const [id,delta] of [['earlier',-1],['later',1]]) {
    el(id).addEventListener('click',()=>{
      const neighbor=laneNeighbor(delta);
      if (!neighbor) return;
      const pieces=getSetup().board.pieces,a=pieces.indexOf(findPiece(selected)),b=pieces.indexOf(neighbor);
      [pieces[a],pieces[b]]=[pieces[b],pieces[a]];
      refresh(selected+' moved '+id+' in its lane.');
    });
  }
  el('new-token').addEventListener('click',()=>{
    selected=null; moving=false; refresh('Choose the next token and tap an empty point.');
  });
  el('move-token').addEventListener('click',()=>{
    moving=!moving; refresh(moving ? 'Tap an empty snap point.' : 'Move cancelled.');
  });
  el('erase-token').addEventListener('click',()=>{
    const b=getSetup().board;
    b.pieces=b.pieces.filter(p=>p.id!==selected);
    selected=null;moving=false;play('remove');refresh('Token returned to tray.');
  });

  function sync() {
    const {board,building}=getSetup(),p=findPiece(selected);
    const tool=p || brush;
    for (const [id,key] of Object.entries(fields)) el(id).value=tool[key];
    for (const key of ['dock','pattern','gap']) el('patch-'+key).value=board[key];
    el('aim-field').hidden=tool.type!=='arrow'; el('level-field').hidden=tool.type!=='pop';
    el('piece-title').textContent=moving?'Move '+selected:p?'Token '+selected:'Next token';
    const sockets=boardSockets(building),s=sockets.find(s=>s.id===selected);
    el('patch-symbol').textContent=s ? SYMBOLS[s.band]+' '+SYMBOL_NAMES[s.band] : '';
    el('patch-action-hint').textContent={arrow:'Push matching symbols. A matching letter gives an extra kick.',pop:'Bounce matching symbols. Level and letter matches boost the jump.',pixel:building==='barn'?'Spin matching barn pieces.':'Turn matching window blocks into pixel chips.'}[tool.type];
    for (const spot of sockets) {
      const b=socketButtons.get(spot.id), token=findPiece(spot.id);
      b.textContent=(token?tokenGlyph(token):SYMBOLS[spot.band])+' '+spot.id;
      b.classList.toggle('fitted',!!token);b.setAttribute('aria-pressed',String(spot.id===selected));
      b.setAttribute('aria-label',spot.label+(token?', '+TOOLS[token.type]+', '+token.lane:', empty'));
    }
    el('new-token').disabled=!p || board.pieces.length>=boardLimit(building);
    el('move-token').disabled=el('erase-token').disabled=!p;
    el('move-token').setAttribute('aria-pressed',String(moving));
    el('move-token').textContent=moving?'Cancel move':'Move token';
    const order=(lane)=>board.pieces.filter(q=>q.lane===lane).map(q=>q.id).join(board.pattern==='roll'?' → ':' + ') || '—';
    el('play-order').textContent='Lead '+order('lead')+'  /  Echo '+order('echo');
    el('order-tools').hidden=board.pattern!=='roll' || !p;
    el('earlier').disabled=!laneNeighbor(-1);
    el('later').disabled=!laneNeighbor(1);
    const rest=restPin(board.dock),muted=board.pins.includes(rest);
    for (const [n,b] of pinButtons) {
      b.textContent=n+(n===rest?' ×':'');b.setAttribute('aria-pressed',String(board.pins.includes(n)));
      b.setAttribute('aria-label','Peg '+n+(n===rest?', Echo rest':''));
    }
    const lead=board.pieces.filter(q=>q.lane==='lead').length;
    el('lane-count').textContent=lead+' Lead · '+(board.pieces.length-lead)+' Echo'+(muted?' · muted':'');
    el('patch-route').textContent=['Switch',...board.pins,'Box'].join(' → ')+' · '+(muted?'Echo muted':'Echo connected');
  }
  return {sync,pick,pin,reset,snapshot,selected:()=>selected};
}
