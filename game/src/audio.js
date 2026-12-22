"use strict";
// Synthesized WebAudio: engine hum + one-shot beeps, no assets.
window.KopiAudio = (() => {
  let ctx = null, engineOsc = null, engineGain = null;
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engineOsc = ctx.createOscillator(); engineOsc.type = "sawtooth"; engineOsc.frequency.value = 60;
    const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 520;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "square"; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    unlock: ensure,
    engine(speedRatio, on) {
      if (!ctx || !engineOsc) return;
      engineOsc.frequency.value = 55 + speedRatio * 165;
      engineGain.gain.value = on ? 0.018 + speedRatio * 0.03 : 0;
    },
    beep(final) { tone(final ? 880 : 440, final ? 0.45 : 0.18, "square", 0.09); },
    pickup() { tone(660, 0.12, "triangle", 0.1, 990); },
    boost() { tone(220, 0.35, "sawtooth", 0.07, 880); },
    hit() { tone(160, 0.25, "square", 0.1, 60); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, "triangle", 0.1), i * 140)); },
    drift() { tone(320, 0.1, "triangle", 0.035, 520); },
  };
})();
