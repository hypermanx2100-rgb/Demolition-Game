import { createFoley } from './foley.js';

// Bake a repeatable boom once per audio context. The attack has a dry crack,
// a low drum-like pressure pulse and a short midrange knock for small speakers.
// Darker, scattered reflections trail off underneath the falling debris.
function boomBuffer(context) {
  const rate=context.sampleRate;
  const duration=.97;
  const buffer=context.createBuffer(1,Math.ceil(duration*rate),rate);
  const samples=buffer.getChannelData(0);
  const coefficient=hz=>1-Math.exp(-2*Math.PI*hz/rate);
  const hiCut=coefficient(5400), midCut=coefficient(1050), lowCut=coefficient(185);
  const lowNorm=Math.sqrt((2-lowCut)/lowCut);
  let high=0,mid=0,low=0,phase=0,seed=0x537a110;
  for (let i=0;i<samples.length;i++) {
    const t=i/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=seed/2147483648-1;
    high+=hiCut*(white-high);
    mid+=midCut*(white-mid);
    low+=lowCut*(white-low);
    phase+=2*Math.PI*(49+109*Math.exp(-t*27))/rate;
    const snap=1.48*(white-high)*Math.exp(-t*78);
    const body=(Math.sin(phase)*.82+.24*Math.sin(2*phase+.4))*Math.exp(-t*12);
    const knock=.30*Math.sin(phase*2.9)*Math.exp(-t*22);
    const grit=2.30*(mid-low)*Math.exp(-t*15);
    const rumble=low*lowNorm*.69*(1-Math.exp(-t*33))*Math.exp(-t*5.7);
    samples[i]=Math.tanh((snap+body+knock+grit+rumble)*1.13)*Math.min(1,t/.0015);
  }
  // Work backwards so reflections always read the original crack and thump.
  const reflections=[[.041,.18],[.089,.13],[.154,.075]].map(([gap,gain])=>[Math.round(gap*rate),gain]);
  let peak=0;
  for (let i=samples.length-1;i>=0;i--) {
    for (const [delay,gain] of reflections) {
      const j=i-delay;
      if (j>=1) samples[i]+=(samples[j]+samples[j-1])*.5*gain;
    }
    samples[i]*=Math.min(1,(samples.length-1-i)/(.045*rate));
    peak=Math.max(peak,Math.abs(samples[i]));
  }
  for (let i=0;i<samples.length;i++) samples[i]/=peak;
  return buffer;
}

// Call unlock() inside a player gesture.
export function createSound() {
  let context;
  let master;
  let pendingResume;
  let boomSample, lastBoom;
  let muted = false;
  let voices = 0;
  let foley;
  let lastTick = -Infinity;
  const level = 0.28;

  function unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = muted ? 0 : level;
        master.connect(context.destination);
        foley=createFoley(context,master);
      }
      if (context.state !== 'running' && !pendingResume) {
        pendingResume = context.resume().catch(() => {}).finally(() => {
          pendingResume = null;
        });
      }
      // Prepare the sample during setup so the first burst can sound on its frame.
      if (!muted && !boomSample) boomSample=boomBuffer(context);
      return pendingResume;
    } catch {
      // The game can run silently in a browser with audio disabled.
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (muted) foley?.stop();
    if (master && context.state !== 'closed') {
      const now = context.currentTime;
      const gain = master.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(muted ? 0 : level, now + 0.012);
    }
  }

  function note(start, duration, from, to, amplitude, type = 'sine') {
    if (voices >= 10) return;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(amplitude, start + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(master);
    voices++;
    oscillator.onended = () => {
      voices--;
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + duration + 0.005);
  }

  function boom(now,jumbo) {
    if (!boomSample) boomSample=boomBuffer(context);
    if (lastBoom) {
      // Retain a brief overlap between beats and on an immediate replay restart.
      const gain=lastBoom.envelope.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value,now);
      gain.linearRampToValueAtTime(0,now+.035);
      lastBoom.source.stop(now+.04);
    }
    const source=context.createBufferSource(), envelope=context.createGain();
    source.buffer=boomSample;
    source.playbackRate.value=jumbo ? .83 : 1;
    envelope.gain.value=(jumbo ? .50 : .38)/level;
    source.connect(envelope); envelope.connect(master);
    lastBoom={source,envelope};
    source.onended=()=>{
      if (lastBoom?.source===source) lastBoom=null;
      source.disconnect(); envelope.disconnect();
    };
    source.start(now);
  }

  function play(cue, intensity = 1) {
    if (muted || !context || !master || document.hidden) return;
    if (context.state !== 'running') {
      // A tap can fit a token while the browser is still unlocking its speaker.
      if (pendingResume) {
        const requested = performance.now();
        pendingResume.then(() => {
          if (context.state === 'running' && performance.now() - requested < 150) {
            play(cue, intensity);
          }
        });
      }
      return;
    }
    const now = context.currentTime;
    switch (cue) {
      case 'place':
        note(now, 0.075, 540, 350, 0.21, 'triangle');
        note(now + 0.039, 0.1, 760, 650, 0.105);
        break;
      case 'remove':
        note(now, 0.1, 620, 285, 0.19, 'triangle');
        break;
      case 'clear':
        note(now, 0.07, 215, 110, 0.25, 'triangle');
        note(now + 0.075, 0.09, 305, 155, 0.14, 'triangle');
        break;
      case 'tick':
        if (now - lastTick < 0.1) return;
        lastTick = now;
        note(now, 0.065, 740, 520, 0.17);
        break;
      case 'launch':
      case 'jumbo':
        boom(now,cue==='jumbo');
        break;
      case 'bonus':
        note(now, 0.1, 524, 516, 0.18);
        note(now + 0.074, 0.16, 698, 690, 0.16);
        break;
      case 'finish':
        note(now, 0.11, 392, 389, 0.17, 'triangle');
        note(now + 0.085, 0.13, 494, 490, 0.15);
        note(now + 0.17, 0.26, 587, 582, 0.16);
        break;
    }
  }

  const audible=()=>!muted && context?.state==='running' && !document.hidden;
  return {
    unlock,setMuted,play,stopFoley:()=>foley?.stop(),
    fuse(progress,x) {
      if (audible()) foley.bed('fuse',.46+.23*progress,.86+.28*progress,(x-500)/500);
    },
    rumble(activity,stack) {
      if (audible()) foley.bed('rumble',activity*(stack ? .90 : .56),stack ? .88 : 1.15);
    },
    contacts(cues) { if (audible()) for (const cue of cues) foley.contact(cue); },
  };
}
