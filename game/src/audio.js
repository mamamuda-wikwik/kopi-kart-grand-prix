// Every sound is synthesised with WebAudio — a puttering kart engine,
// drift squeal, item chimes, countdown beeps and a little gamelan-ish
// pentatonic loop for the menu. Nothing is loaded from anywhere, and
// the context only starts after the first user gesture.

export function makeAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let musicTimer = 0;
  let noteStep = 0;

  const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = "sine", vol = 0.22, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },

    // Called each frame with 0..1 speed fraction and drift flag.
    engine(speedFrac, drifting, racing) {
      if (!ctx || !engineOsc) return;
      const target = racing ? 52 + speedFrac * 165 + (drifting ? 18 : 0) : 48;
      engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.045 + speedFrac * 0.05 : 0.012, ctx.currentTime, 0.1);
    },

    beep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, "square", 0.16); },
    pickup() { tone(660, 0.1, "triangle", 0.2); tone(990, 0.14, "triangle", 0.2, null, 0.08); },
    rouletteTick() { tone(1180, 0.04, "square", 0.06); },
    itemReady() { tone(784, 0.12, "triangle", 0.22); tone(1046, 0.2, "triangle", 0.22, null, 0.1); },
    boost() { tone(320, 0.45, "sawtooth", 0.14, 980); },
    pad() { tone(520, 0.3, "triangle", 0.18, 1240); },
    hit() { tone(220, 0.35, "square", 0.2, 70); },
    shieldBlock() { tone(520, 0.2, "sine", 0.24, 760); },
    spin() { tone(700, 0.6, "triangle", 0.18, 160); },
    lap() { tone(587, 0.14, "triangle", 0.22); tone(880, 0.24, "triangle", 0.22, null, 0.12); },
    fanfare() {
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
        tone(f, 0.34, "triangle", 0.24, null, i * 0.16));
    },

    // Sparse pentatonic plucks while menus/results are up.
    music(dt, active) {
      if (!ctx || !active) return;
      musicTimer -= dt;
      if (musicTimer <= 0) {
        musicTimer = 0.42;
        const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 7, 5, 4, 2, 3];
        tone(SCALE[pattern[noteStep % pattern.length]], 0.5, "sine", 0.09);
        if (noteStep % 4 === 0) tone(SCALE[0] / 2, 0.9, "sine", 0.07);
        noteStep++;
      }
    },
  };
}
