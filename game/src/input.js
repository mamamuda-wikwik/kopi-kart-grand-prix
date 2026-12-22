// Keyboard and mouse input, normalised into one small state object.
// Arrows / WASD drive, Shift or X drifts, Space / E / click uses the
// item, the mouse steers while held, P pauses, M mutes, Enter confirms.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = 0.5;       // 0..1 across the canvas
    this.mouseDown = false;
    this.mouseClicked = false;
    this.canvas = canvas;

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => { this.keys.clear(); this.mouseDown = false; });

    canvas.addEventListener("mousemove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    });
    canvas.addEventListener("mousedown", (e) => {
      this.mouseDown = true;
      this.mouseClicked = true;
      const r = canvas.getBoundingClientRect();
      this.mouseX = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    });
    window.addEventListener("mouseup", () => { this.mouseDown = false; });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  // -1 (full left) .. 1 (full right); held mouse steers toward its side.
  steer() {
    let s = 0;
    if (this.down("arrowleft", "a")) s -= 1;
    if (this.down("arrowright", "d")) s += 1;
    if (s === 0 && this.mouseDown) s = (this.mouseX - 0.5) * 2.4;
    return Math.max(-1, Math.min(1, s));
  }

  get throttle() { return this.down("arrowup", "w") || this.mouseDown; }
  get brake() { return this.down("arrowdown", "s"); }
  get drifting() { return this.down("shift", "x", "k"); }
  get itemPressed() { return this.wasPressed(" ", "e", "j") || this.mouseClicked; }
  get confirmPressed() { return this.wasPressed("enter", " ") || this.mouseClicked; }
  get pausePressed() { return this.wasPressed("p", "escape"); }
  get mutePressed() { return this.wasPressed("m"); }
  get restartPressed() { return this.wasPressed("r"); }

  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
  }
}
