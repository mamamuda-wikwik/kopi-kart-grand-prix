// All sound is synthesised with WebAudio: a puttering two-stroke engine,
// drift squeal, item chimes, a gamelan-flavoured menu loop and fanfares.
// Nothing is loaded, so the game stays silent until the first input.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.driftOsc = null;
    this.driftGain = null;
    this.musicTimer = 0;
    this.noteIndex = 0;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: sawtooth through a lowpass, pitch follows speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 70;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 900;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();

    // Drift: filtered noise-ish squeal from a detuned square.
    this.driftOsc = ctx.createOscillator();
    this.driftOsc.type = "square";
    this.driftOsc.frequency.value = 1150;
    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0;
    this.driftOsc.connect(this.driftGain).connect(this.master);
    this.driftOsc.start();
  }

  setEngine(speedRatio, drifting, boosting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 65 + speedRatio * 210 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.05 + speedRatio * 0.05, t, 0.08);
    this.driftGain.gain.setTargetAtTime(drifting && !this.muted ? 0.018 : 0, t, 0.05);
    if (drifting) this.driftOsc.frequency.setTargetAtTime(1050 + Math.sin(t * 31) * 160, t, 0.03);
  }

  tone(freq, dur, type = "sine", vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  pickup() { this.tone(880, 0.12, "triangle", 0.2); this.tone(1318, 0.18, "triangle", 0.2, null, 0.07); }
  itemReady() { this.tone(659, 0.1, "square", 0.08); this.tone(988, 0.16, "square", 0.08, null, 0.08); }
  boost() { this.tone(300, 0.45, "sawtooth", 0.12, 980); }
  hit() { this.tone(220, 0.35, "square", 0.18, 70); }
  blocked() { this.tone(520, 0.2, "triangle", 0.2, 780); }
  lap() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.2, null, i * 0.11)); }
  countBeep(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.22, "square", 0.16); }
  bump() { this.tone(140, 0.12, "sine", 0.22, 60); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, "triangle", 0.22, null, i * 0.16));
  }

  // A gentle pelog-flavoured loop under menus and racing.
  updateMusic(dt, racing) {
    if (!this.ctx || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = racing ? 0.34 : 0.46;
    const scale = [262, 294, 349, 392, 440, 523, 587, 698];
    const pattern = [0, 2, 4, 5, 4, 2, 1, 2, 0, 2, 4, 7, 5, 4, 2, 1];
    const note = scale[pattern[this.noteIndex % pattern.length]];
    this.noteIndex += 1;
    this.tone(note, 0.4, "sine", racing ? 0.045 : 0.07);
    if (this.noteIndex % 4 === 0) this.tone(note / 2, 0.7, "triangle", 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
