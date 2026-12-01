// A small wood-and-spring sound palette. Call unlock() inside a player gesture.
export function createSound() {
  let context;
  let master;
  let pendingResume;
  let muted = false;
  let voices = 0;
  let lastImpact = -Infinity;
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
      }
      if (context.state !== 'running' && !pendingResume) {
        pendingResume = context.resume().catch(() => {}).finally(() => {
          pendingResume = null;
        });
      }
      return pendingResume;
    } catch {
      // The game can run silently in a browser with audio disabled.
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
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

  function play(cue, intensity = 1) {
    if (muted || !context || !master) return;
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
    const strength = Math.max(0, Math.min(1, Number(intensity) || 0));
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
        // Sharp wooden snap, rounded low thump and a short springy tail.
        note(now, 0.065, 660, 115, 0.36, 'sawtooth');
        note(now + 0.006, 0.31, 155, 46, 0.64, 'triangle');
        note(now + 0.018, 0.16, 230, 82, 0.30);
        note(now + 0.085, 0.19, 180, 420, 0.14, 'triangle');
        break;
      case 'impact': {
        if (strength <= 0.02 || now - lastImpact < 0.095) return;
        const rest = Math.min(1, (now - lastImpact) / 0.4);
        lastImpact = now;
        const volume = Math.sqrt(strength) * (0.12 + rest * 0.18);
        note(now, 0.065 + 0.07 * strength, 190 - 60 * strength, 61, volume, 'triangle');
        note(now, 0.041, 415, 211, volume * 0.3);
        break;
      }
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

  return { unlock, setMuted, play };
}
