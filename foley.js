// Original mono foley at a fixed sample rate. The browser resamples on playback.
const RATE = 24000;
const TAU = 2 * Math.PI;
const lengths = { wood:.26, glass:.57, hay:.32, steel:.69, concrete:.38, fuse:1.28, rumble:1.72 };
const rings = {
  wood:[[182,.55,20],[418,.31,34],[739,.18,46]],
  glass:[[1740,.32,10],[2759,.25,8],[4193,.14,12],[5117,.10,16]],
  steel:[[239,.38,7],[609,.28,6],[979,.16,8],[1547,.13,9]],
  concrete:[[93,.62,25],[163,.24,32]],
};

export function foleyBuffer(context, kind) {
  const length = Math.ceil(lengths[kind]*RATE);
  const loop = kind==='rumble' || kind==='fuse';
  const overlap = loop ? Math.round(.045*RATE) : 0;
  const buffer = context.createBuffer(1,length,RATE);
  const pcm = buffer.getChannelData(0);
  const raw = new Float32Array(length+overlap);
  const modes=rings[kind] || [];
  let seed=0x746f79, low=0, mid=0, bass=0, sparks=0, peak=.01;
  for (let i=0; i<raw.length; i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=seed/2147483648-1, t=i/RATE;
    low+=.093*(white-low); mid+=.49*(white-mid); bass+=.029*(white-bass);
    sparks=seed%1549<2 ? 1 : sparks*.992;
    const bright=white-mid, grain=mid-low;
    let sample=0;
    for (const [hz,amount,decay] of modes) {
      sample+=amount*Math.sin(TAU*hz*t)*Math.exp(-t*decay);
    }
    if (kind==='wood') {
      sample+=1.1*grain*Math.exp(-t*75)+.5*bright*Math.exp(-Math.abs(t-.037)*185);
    } else if (kind==='glass') {
      for (const [delay,hz] of [[.045,3197],[.09,2281],[.156,3779]]) {
        if (t>delay) sample+=.2*Math.sin(TAU*hz*(t-delay))*Math.exp(-(t-delay)*24);
      }
      sample+=bright*Math.exp(-t*100);
    } else if (kind==='hay') {
      sample=grain*(.5+.33*Math.sin(73*t)+.14*Math.sin(171*t))*Math.sin(Math.PI*t/lengths.hay)**2;
    } else if (kind==='steel') {
      sample+=.75*grain*Math.exp(-t*68);
    } else if (kind==='concrete') {
      const grit=Math.exp(-Math.abs(t-.07)*36)+.55*Math.exp(-Math.abs(t-.165)*45);
      sample+=low*2*Math.exp(-t*12)+grain*grit;
    } else if (kind==='fuse') {
      sample=(.45*bright+.68*grain)*(.64+.16*Math.sin(TAU*9*t)+.08*Math.sin(TAU*27*t))+sparks*bright*.95;
    } else {
      sample=3.1*bass+1.1*(low-bass)+.16*Math.sin(TAU*72*t+1.9*Math.sin(14*t))
        +.12*Math.sin(TAU*131*t)*(.65+.3*Math.sin(25*t));
    }
    raw[i]=loop ? sample : sample*Math.min(1,t/.002,(length-1-i)/(.018*RATE));
  }
  for (let i=0;i<length;i++) {
    const blend=overlap && i<overlap ? i/overlap : 1;
    pcm[i]=blend===1 ? raw[i] : raw[length+i]*(1-blend)+raw[i]*blend;
    peak=Math.max(peak,Math.abs(pcm[i]));
  }
  for (let i=0;i<length;i++) pcm[i]/=peak;
  return buffer;
}

// Choose audible contacts on the simulation clock. Replays play the saved cues.
export function contactCues(impacts,time,lastPlayed) {
  const strongest=new Map();
  for (const hit of impacts) {
    for (const material of hit.materials || []) {
      const prior=strongest.get(material);
      if (!prior || hit.power>prior.power) strongest.set(material,hit);
    }
  }
  const cues=[];
  for (const [material,hit] of strongest) {
    if (time-(lastPlayed.get(material) ?? -10)<(material==='steel' ? .17 : .105)) continue;
    lastPlayed.set(material,time);
    cues.push({material,time,x:hit.x,power:hit.power,ground:hit.type==='ground'||hit.type==='bed'});
  }
  return cues;
}

export function createFoley(context, master) {
  const bank=new Map(), beds=new Map(), active=new Set();
  function voice(key, loop) {
    if (!bank.has(key)) bank.set(key,foleyBuffer(context,key));
    const source=context.createBufferSource(), gain=context.createGain();
    const pan=context.createStereoPanner?.();
    source.buffer=bank.get(key); source.loop=loop;
    source.connect(gain);
    if (pan) { gain.connect(pan); pan.connect(master); } else gain.connect(master);
    const v={source,gain,pan};
    source.onended=()=>{ active.delete(v); source.disconnect(); gain.disconnect(); pan?.disconnect(); };
    return v;
  }
  function fadeOut(v) {
    const t=context.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0,t,.008);
    v.source.stop(t+.045);
  }
  function stop() {
    for (const v of beds.values()) fadeOut(v);
    beds.clear();
    for (const v of active) fadeOut(v);
    active.clear();
  }
  function bed(kind,volume,rate,pan=0) {
    let v=beds.get(kind);
    if (!v && volume<.006) return;
    if (!v) {
      v=voice(kind,true); v.gain.gain.value=0; beds.set(kind,v); v.source.start();
    }
    const now=context.currentTime;
    v.gain.gain.setTargetAtTime(volume,now,kind==='fuse' ? .024 : .09);
    v.source.playbackRate.setTargetAtTime(rate,now,.06);
    v.pan?.pan.setTargetAtTime(pan,now,.035);
  }
  function contact(cue) {
    if (active.size>=20) return;
    const v=voice(cue.material,false), floor=cue.ground;
    const mix={wood:.66,glass:.47,hay:.49,steel:.56,concrete:.77};
    v.gain.gain.value=mix[cue.material]*(.20+.8*Math.sqrt(cue.power));
    v.source.playbackRate.value=(floor ? .83 : 1.09)+.12*Math.sin(cue.x*.13+cue.time*7);
    if (v.pan) v.pan.pan.value=Math.max(-.85,Math.min(.85,(cue.x-500)/460));
    active.add(v); v.source.start();
  }
  return {bed,contact,stop};
}
