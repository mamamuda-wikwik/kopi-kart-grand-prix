"use strict";
// Keyboard + mouse input state.
window.KopiInput = (() => {
  const keys = {};
  const mouse = { x: 0.5, down: false, clicked: false, active: false };
  const pressed = {};
  addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (!keys[e.code]) pressed[e.code] = true;
    keys[e.code] = true;
  });
  addEventListener("keyup", (e) => { keys[e.code] = false; });
  function bind(canvas) {
    canvas.addEventListener("mousemove", (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) / r.width; mouse.active = true;
    });
    canvas.addEventListener("mousedown", () => { mouse.down = true; mouse.clicked = true; mouse.active = true; });
    addEventListener("mouseup", () => { mouse.down = false; });
    canvas.addEventListener("touchstart", (e) => { mouse.down = true; mouse.clicked = true; mouse.active = true; const t = e.touches[0], r = canvas.getBoundingClientRect(); mouse.x = (t.clientX - r.left) / r.width; }, { passive: true });
    canvas.addEventListener("touchmove", (e) => { const t = e.touches[0], r = canvas.getBoundingClientRect(); mouse.x = (t.clientX - r.left) / r.width; }, { passive: true });
    canvas.addEventListener("touchend", () => { mouse.down = false; });
  }
  return {
    bind, mouse,
    get steer() { return (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0); },
    get gas() { return !!(keys.ArrowUp || keys.KeyW); },
    get brake() { return !!(keys.ArrowDown || keys.KeyS); },
    get drift() { return !!(keys.ShiftLeft || keys.ShiftRight); },
    get anyKey() { return Object.values(keys).some(Boolean); },
    take(code) { const v = !!pressed[code]; pressed[code] = false; return v; },
    takeClick() { const v = mouse.clicked; mouse.clicked = false; return v; },
    clearFrame() { for (const k in pressed) pressed[k] = false; mouse.clicked = false; },
  };
})();
