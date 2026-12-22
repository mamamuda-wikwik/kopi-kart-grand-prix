// Keyboard and mouse, folded into one small state object the race
// logic polls each frame. Arrows/WASD drive, Shift or X drifts,
// Space/E/click spends the item, holding the mouse steers toward it
// and accelerates. P pauses, M mutes, R restarts, Enter confirms.

export function makeInput(canvas) {
  const state = {
    left: false, right: false, up: false, down: false,
    drift: false, itemPressed: false,
    pausePressed: false, mutePressed: false,
    restartPressed: false, confirmPressed: false,
    mouseHeld: false, mouseX: 0.5, // 0..1 across the canvas
    anyPressed: false,
  };

  const KEYMAP = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowUp: "up", KeyW: "up",
    ArrowDown: "down", KeyS: "down",
    ShiftLeft: "drift", ShiftRight: "drift", KeyX: "drift",
  };

  window.addEventListener("keydown", (ev) => {
    if (ev.repeat) return;
    state.anyPressed = true;
    const mapped = KEYMAP[ev.code];
    if (mapped) { state[mapped] = true; ev.preventDefault(); }
    if (ev.code === "Space" || ev.code === "KeyE") { state.itemPressed = true; ev.preventDefault(); }
    if (ev.code === "KeyP" || ev.code === "Escape") state.pausePressed = true;
    if (ev.code === "KeyM") state.mutePressed = true;
    if (ev.code === "KeyR") state.restartPressed = true;
    if (ev.code === "Enter") state.confirmPressed = true;
  });

  window.addEventListener("keyup", (ev) => {
    const mapped = KEYMAP[ev.code];
    if (mapped) state[mapped] = false;
  });

  const trackMouse = (ev) => {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
  };

  canvas.addEventListener("pointerdown", (ev) => {
    state.anyPressed = true;
    state.mouseHeld = true;
    trackMouse(ev);
    // A quick click spends the item; holding steers. Both can be true:
    // the race logic consumes itemPressed once, steering continues.
    state.itemPressed = true;
    state.confirmPressed = true;
  });
  canvas.addEventListener("pointermove", trackMouse);
  window.addEventListener("pointerup", () => { state.mouseHeld = false; });

  // Steering axis for this frame: keyboard wins, mouse fills in.
  state.steerAxis = () => {
    if (state.left && !state.right) return -1;
    if (state.right && !state.left) return 1;
    if (state.mouseHeld) {
      const off = (state.mouseX - 0.5) * 2;
      return Math.abs(off) < 0.08 ? 0 : Math.max(-1, Math.min(1, off * 1.6));
    }
    return 0;
  };

  state.throttleOn = () => state.up || state.mouseHeld;

  // One-shot flags are cleared by the main loop after each frame.
  state.clearPulses = () => {
    state.itemPressed = false;
    state.pausePressed = false;
    state.mutePressed = false;
    state.restartPressed = false;
    state.confirmPressed = false;
    state.anyPressed = false;
  };

  return state;
}
