"use strict";
/* Kopi Kart Grand Prix — pseudo-3D kart racer, one canvas, offline.
   8 karts, 3 laps, drift mini-turbo, weighted items, rubber-band AI. */
(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = 1280, H = 720;
  const input = window.KopiInput, audio = window.KopiAudio;
  input.bind(canvas);

  const track = window.KopiTrack.build();
  const segs = track.segments, N = segs.length, SEG = track.segLen, TRACK_LEN = track.length;
  const ROAD_W = 2100, CAM_H = 1150, CAM_DEPTH = 0.84, DRAW = 92, LAPS = 3;
  const MAX_SPEED = SEG * 62; // world units / s

  // cumulative elevation, closed loop (remove linear trend)
  {
    let y = 0; const ys = segs.map((s) => (y += s.hill * 2.4));
    const drift = ys[N - 1] / N;
    segs.forEach((s, i) => { s.y1 = (i === 0 ? 0 : ys[i - 1]) - drift * i; s.y2 = ys[i] - drift * (i + 1); s.index = i; });
  }
  // minimap outline from curve integration
  const mapPts = segs.map((s, i) => {
    const a = (i / N) * Math.PI * 2 - Math.PI / 2;
    const r = 0.4 + 0.09 * Math.sin(a * 3 + 1.2) + s.curve * 0.012;
    return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.92];
  });

  const NAMES = ["YOU", "KOPI", "SANGER", "ROBUSTA", "ARABIKA", "LUWAK", "GAYO", "TORAJA"];
  const COLORS = ["#e63946", "#f4a261", "#2a9d8f", "#4361ee", "#9b5de5", "#f15bb5", "#00bbf9", "#fee440"];
  const ITEMS = { boost: "BOOST", shield: "SHIELD", homing: "HOMING", slick: "SLICK", rocket: "ROCKET" };
  const ITEM_ICON = { boost: "»", shield: "◉", homing: "◎", slick: "●", rocket: "▲" };

  let state = "menu"; // menu | countdown | race | pause | results
  let karts = [], projectiles = [], slicks = [], crateCool = new Map();
  let raceTime = 0, countdown = 0, lastBeep = 9, banner = "", bannerT = 0;
  let skyOff = 0, hillOff = 0, shake = 0, shotMode = null, gasSince = -1, finishedAt = 0;
  let seed = 987654321;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapDist = (d) => ((d % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  const segAt = (d) => segs[Math.floor(wrapDist(d) / SEG) % N];
  const player = () => karts[0];

  function resetRace() {
    seed = 987654321;
    karts = NAMES.map((name, i) => ({
      name, color: COLORS[i], isPlayer: i === 0,
      dist: i === 0 ? 0 : 500 + (7 - i) * 620, // player starts 8th on the grid
      offset: i === 0 ? 0 : (i % 2 ? -0.45 : 0.45),
      speed: 0, skill: 0.9 + rnd() * 0.09, wobble: rnd() * 6.28,
      item: null, itemT: 4 + rnd() * 8, boostT: 0, shieldT: 0, spinT: 0, stallT: 0,
      driftDir: 0, driftCharge: 0, finished: false, finishTime: 0, place: i + 1,
    }));
    projectiles = []; slicks = []; crateCool = new Map();
    raceTime = 0; banner = ""; bannerT = 0; gasSince = -1; finishedAt = 0;
    updatePlaces();
  }
  function updatePlaces() {
    [...karts].sort((a, b) => b.dist - a.dist).forEach((k, i) => { k.place = i + 1; });
  }
  function startCountdown() { resetRace(); state = "countdown"; countdown = 3.6; lastBeep = 9; audio.unlock(); }
  function showBanner(text, t) { banner = text; bannerT = t || 1.6; }

  function rollItem(place) {
    // position-weighted: leaders defend, tail-enders get the big guns
    const table = place <= 2 ? ["slick", "shield", "slick", "boost"]
      : place <= 5 ? ["homing", "boost", "shield", "slick", "homing"]
      : ["rocket", "boost", "homing", "rocket", "boost"];
    return table[Math.floor(rnd() * table.length)];
  }
  function useItem(k) {
    if (!k.item || k.spinT > 0) return;
    const item = k.item; k.item = null;
    if (item === "boost") { k.boostT = Math.max(k.boostT, 1.5); if (k.isPlayer) audio.boost(); }
    else if (item === "shield") { k.shieldT = 6; if (k.isPlayer) audio.pickup(); }
    else if (item === "slick") { slicks.push({ dist: k.dist - SEG * 1.2, offset: k.offset, life: 25 }); }
    else {
      const ahead = karts.filter((o) => o !== k && o.dist > k.dist && !o.finished).sort((a, b) => a.dist - b.dist)[0];
      projectiles.push({ kind: item, dist: k.dist + SEG, offset: k.offset, target: item === "homing" ? ahead : null, owner: k, life: 6 });
      if (k.isPlayer) audio.boost();
    }
    if (k.isPlayer) showBanner(ITEMS[item] + "!", 0.9);
  }
  function hitKart(k, byPlayer) {
    if (k.shieldT > 0) { k.shieldT = 0; if (k.isPlayer) showBanner("SHIELD BLOCKED IT!", 1.2); return; }
    k.spinT = 1.4; k.speed *= 0.25; k.boostT = 0;
    if (k.isPlayer) { shake = 14; audio.hit(); showBanner("SPUN OUT!", 1.2); }
    else if (byPlayer) showBanner("HIT " + k.name + "!", 1.1);
  }

  function updateKart(k, dt) {
    const seg = segAt(k.dist);
    k.boostT = Math.max(0, k.boostT - dt); k.shieldT = Math.max(0, k.shieldT - dt);
    k.spinT = Math.max(0, k.spinT - dt); k.stallT = Math.max(0, k.stallT - dt);
    let top = MAX_SPEED * (k.isPlayer ? 1 : k.skill);
    if (!k.isPlayer) { // rubber-banding toward the player
      const gap = (player().dist - k.dist) / TRACK_LEN;
      top *= 1 + clamp(gap * 0.55, -0.07, 0.13);
    }
    if (k.boostT > 0) top *= 1.42;
    if (Math.abs(k.offset) > 1) top *= 0.42; // grass
    if (k.spinT > 0 || k.stallT > 0) top = 0;

    if (k.isPlayer) {
      const mouseSteer = input.mouse.active && input.mouse.down ? clamp((input.mouse.x - 0.5) * 2.4, -1, 1) : 0;
      const steer = clamp(input.steer + mouseSteer, -1, 1);
      const gas = input.gas || input.mouse.down;
      const speedRatio = k.speed / MAX_SPEED;
      // drift: hold Shift while steering at speed
      if (input.drift && steer !== 0 && speedRatio > 0.35 && k.spinT === 0) {
        if (k.driftDir === 0) k.driftDir = Math.sign(steer);
        k.driftCharge = Math.min(2, k.driftCharge + dt * (k.driftDir === Math.sign(steer) ? 0.85 : 0.3));
        if (Math.random() < dt * 6) audio.drift();
      } else if (k.driftDir !== 0) {
        if (k.driftCharge >= 1) { k.boostT = Math.max(k.boostT, k.driftCharge >= 1.8 ? 1.5 : 0.8); audio.boost(); showBanner(k.driftCharge >= 1.8 ? "ORANGE MINI-TURBO!" : "MINI-TURBO!", 0.9); }
        k.driftDir = 0; k.driftCharge = 0;
      }
      const steerPower = (k.driftDir ? 2.5 : 1.9) * (0.35 + speedRatio);
      k.offset += steer * steerPower * dt;
      k.offset -= seg.curve * speedRatio * dt * 0.32; // centrifugal push
      if (gas && k.spinT === 0 && k.stallT === 0) k.speed += MAX_SPEED * 0.42 * dt * (k.boostT > 0 ? 1.7 : 1);
      else k.speed -= MAX_SPEED * 0.16 * dt;
      if (input.brake) k.speed -= MAX_SPEED * 0.85 * dt;
      if (input.take("Space") || input.takeClick()) useItem(k);
    } else {
      k.wobble += dt * 0.7;
      const line = clamp(-seg.curve * 0.16 + Math.sin(k.wobble) * 0.28, -0.82, 0.82);
      k.offset += clamp(line - k.offset, -1, 1) * dt * 1.1;
      k.offset -= seg.curve * (k.speed / MAX_SPEED) * dt * 0.2;
      if (k.spinT === 0 && k.stallT === 0) k.speed += MAX_SPEED * 0.4 * dt;
      k.itemT -= dt;
      if (!k.item && k.itemT <= 0) { k.item = rollItem(k.place); k.itemT = 5 + rnd() * 9; }
      else if (k.item && k.itemT <= 0) { useItem(k); k.itemT = 6 + rnd() * 10; }
    }
    k.speed = clamp(k.speed, 0, top > 0 ? Math.max(top, k.speed - MAX_SPEED * 0.5 * dt) : Math.max(0, k.speed - MAX_SPEED * 1.4 * dt));
    if (Math.abs(k.offset) > 2.15) { k.offset = Math.sign(k.offset) * 2.15; k.speed *= 0.82; if (k.isPlayer) shake = Math.max(shake, 5); }
    k.dist += k.speed * dt;
    if (!k.finished && k.dist >= LAPS * TRACK_LEN) {
      k.finished = true; k.finishTime = raceTime;
      if (k.isPlayer) { state = "results"; finishedAt = raceTime; audio.fanfare(); }
    }
  }

  function checkPickups(k) {
    const seg = segAt(k.dist);
    for (const off of seg.crates) {
      const key = seg.index + ":" + off;
      if ((crateCool.get(key) || 0) > raceTime) continue;
      if (Math.abs(k.offset - off) < 0.34 && !k.item) {
        k.item = rollItem(k.place); crateCool.set(key, raceTime + 9);
        if (k.isPlayer) { audio.pickup(); showBanner("GOT " + ITEMS[k.item] + " — SPACE!", 1.3); }
      }
    }
    for (const off of seg.pads) {
      if (Math.abs(k.offset - off) < 0.4 && k.boostT < 0.4) {
        k.boostT = 1.1; if (k.isPlayer) { audio.boost(); showBanner("BOOST PAD!", 0.8); }
      }
    }
    for (let i = slicks.length - 1; i >= 0; i--) {
      const s = slicks[i];
      if (Math.abs(wrapDist(k.dist) - wrapDist(s.dist)) < SEG * 0.5 && Math.abs(k.offset - s.offset) < 0.32 && k.speed > MAX_SPEED * 0.2) {
        hitKart(k, false); slicks.splice(i, 1);
      }
    }
  }
  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt; p.dist += MAX_SPEED * (p.kind === "rocket" ? 1.75 : 1.45) * dt;
      if (p.target && !p.target.finished) p.offset += clamp(p.target.offset - p.offset, -1, 1) * dt * 2.2;
      let dead = p.life <= 0;
      for (const k of karts) {
        if (k === p.owner || k.finished) continue;
        if (Math.abs(k.dist - p.dist) < SEG * 0.9 && Math.abs(k.offset - p.offset) < 0.42) {
          hitKart(k, p.owner.isPlayer); dead = true; break;
        }
      }
      if (dead) projectiles.splice(i, 1);
    }
    for (let i = slicks.length - 1; i >= 0; i--) { slicks[i].life -= dt; if (slicks[i].life <= 0) slicks.splice(i, 1); }
  }
  function update(dt) {
    bannerT = Math.max(0, bannerT - dt); shake = Math.max(0, shake - dt * 30);
    if (state === "menu") {
      if (input.take("Enter") || input.take("Space") || input.takeClick()) startCountdown();
      return;
    }
    if (state === "results") {
      karts.forEach((k) => { if (!k.isPlayer && !k.finished) { k.dist += MAX_SPEED * 0.55 * dt; if (k.dist >= LAPS * TRACK_LEN) { k.finished = true; k.finishTime = raceTime; } } });
      raceTime += dt;
      if (input.take("Enter") || input.takeClick()) startCountdown();
      return;
    }
    if (state === "pause") {
      if (input.take("KeyP") || input.take("Escape") || input.take("Enter")) state = "race";
      else if (input.take("KeyR")) startCountdown();
      return;
    }
    if (state === "countdown") {
      countdown -= dt;
      const n = Math.ceil(countdown - 0.6);
      if (n !== lastBeep && n >= 0 && n <= 3) { lastBeep = n; audio.beep(n === 0); }
      const gas = input.gas || input.mouse.down;
      if (gas && gasSince < 0) gasSince = countdown;
      if (!gas) gasSince = -1;
      if (countdown <= 0.6) {
        state = "race";
        const p = player();
        if (gasSince >= 0 && gasSince <= 1.15) { p.boostT = 1.6; showBanner("ROCKET START!", 1.4); audio.boost(); }
        else if (gasSince > 1.15) { p.stallT = 1.2; showBanner("STALLED! Too early on the gas", 1.6); audio.hit(); }
        else showBanner("GO!", 0.9);
      }
      return;
    }
    // race
    if (input.take("KeyP") || input.take("Escape")) { state = "pause"; audio.engine(0, false); return; }
    raceTime += dt;
    karts.forEach((k) => { updateKart(k, dt); checkPickups(k); });
    updateProjectiles(dt);
    // kart-vs-kart nudges
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      if (Math.abs(a.dist - b.dist) < SEG * 0.8 && Math.abs(a.offset - b.offset) < 0.36) {
        const push = (a.offset < b.offset ? -1 : 1) * dt * 1.6;
        a.offset += push; b.offset -= push;
        const slower = a.speed < b.speed ? a : b; slower.speed *= 0.985;
      }
    }
    updatePlaces();
    const p = player();
    skyOff += segAt(p.dist).curve * (p.speed / MAX_SPEED) * dt * 14;
    hillOff += segAt(p.dist).curve * (p.speed / MAX_SPEED) * dt * 30;
    audio.engine(p.speed / MAX_SPEED, true);
  }

  // ---------- rendering ----------
  function poly(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath(); ctx.fill();
  }
  function roundRect(x, y, w, h, r, color) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.roundRect(x, y, w, h, r); ctx.fill();
  }
  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || 800) + " " + size + "px system-ui, Arial, sans-serif";
    ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = "rgba(30,14,4,.85)";
    ctx.strokeText(str, x, y); ctx.fillStyle = color || "#fff"; ctx.fillText(str, x, y);
  }
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    g.addColorStop(0, "#5db9ec"); g.addColorStop(0.65, "#aee3f7"); g.addColorStop(1, "#ffe3b3");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff3b0"; ctx.beginPath(); ctx.arc(1080, 104, 52, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.92)";
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 260 - skyOff * 2) % (W + 320) + W + 320) % (W + 320) - 160, cy = 56 + (i % 3) * 44;
      ctx.beginPath(); ctx.ellipse(cx, cy, 74, 24, 0, 0, 7); ctx.ellipse(cx + 44, cy + 6, 52, 18, 0, 0, 7); ctx.fill();
    }
    // coffee-highland ridges, two parallax layers
    const ridge = (off, base, amp, color) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H * 0.62);
      for (let x = 0; x <= W; x += 32) ctx.lineTo(x, base - Math.abs(Math.sin((x + off) * 0.006)) * amp - Math.sin((x + off) * 0.017) * amp * 0.3);
      ctx.lineTo(W, H * 0.62); ctx.closePath(); ctx.fill();
    };
    ridge(hillOff * 0.6, H * 0.56, 120, "#5d8a5a");
    ridge(hillOff, H * 0.62, 78, "#3f6d3c");
  }
  function projectPoint(worldX, worldY, dz, camX, camY) {
    const scale = CAM_DEPTH / Math.max(1, dz);
    return {
      x: W / 2 + scale * (worldX - camX) * W / 2,
      y: H / 2 - scale * (worldY - camY) * H / 2,
      w: scale * ROAD_W * W / 2, scale,
    };
  }

  function drawKart(x, y, w, k, steerLean) {
    const h = w * 0.62;
    ctx.save(); ctx.translate(x, y);
    if (k.spinT > 0) ctx.rotate(Math.sin(raceTime * 22) * 0.35);
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.52, h * 0.14, 0, 0, 7); ctx.fill();
    if (k.boostT > 0) { // exhaust flames
      ctx.fillStyle = "#ff9f1c";
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * w * 0.16, -h * 0.1); ctx.lineTo(s * w * 0.3, -h * 0.02); ctx.lineTo(s * w * 0.16, h * 0.1 + h * 0.35 * Math.random()); ctx.closePath(); ctx.fill(); }
    }
    // wheels
    ctx.fillStyle = "#1c1c22";
    for (const [wx, wy, ww, wh] of [[-0.5, -0.34, 0.2, 0.34], [0.3, -0.34, 0.2, 0.34], [-0.42, -0.52, 0.15, 0.24], [0.27, -0.52, 0.15, 0.24]])
      roundRect(wx * w, wy * h, ww * w, wh * h, w * 0.05, "#1c1c22");
    // body + nose
    roundRect(-w * 0.42, -h * 0.52, w * 0.84, h * 0.42, w * 0.12, k.color);
    roundRect(-w * 0.3, -h * 0.68, w * 0.6, h * 0.3, w * 0.1, k.color);
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(-w * 0.06, -h * 0.68, w * 0.12, h * 0.56);
    // spoiler
    ctx.fillStyle = "#2b160a"; ctx.fillRect(-w * 0.46, -h * 0.78, w * 0.92, h * 0.09);
    ctx.fillRect(-w * 0.34, -h * 0.7, w * 0.07, h * 0.2); ctx.fillRect(w * 0.27, -h * 0.7, w * 0.07, h * 0.2);
    // driver: suit, helmet, visor (lean with steering)
    const lean = (steerLean || 0) * w * 0.05;
    roundRect(-w * 0.17 + lean, -h * 0.92, w * 0.34, h * 0.34, w * 0.1, "#f1fa8c");
    ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(lean, -h * 1.02, w * 0.19, 0, 7); ctx.fill();
    ctx.fillStyle = "#14213d"; ctx.beginPath(); ctx.ellipse(lean, -h * 1.0, w * 0.15, h * 0.11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(lean - w * 0.07, -h * 1.13, w * 0.045, 0, 7); ctx.fill();
    if (k.shieldT > 0) {
      ctx.strokeStyle = "rgba(90,220,255,.9)"; ctx.lineWidth = Math.max(2, w * 0.03);
      ctx.beginPath(); ctx.ellipse(0, -h * 0.55, w * 0.62, h * 0.72, 0, 0, 7); ctx.stroke();
    }
    ctx.restore();
    if (!k.isPlayer && w > 46) text(k.name, x, y - h * 1.42, clamp(w * 0.16, 11, 20), "#fff");
  }
  function drawSprite(kind, x, y, w) {
    if (kind === "tree") {
      ctx.fillStyle = "#5a3a1a"; ctx.fillRect(x - w * 0.05, y - w * 0.55, w * 0.1, w * 0.55);
      ctx.fillStyle = "#2d6a2d";
      for (const [ox, oy, r] of [[0, -0.95, 0.42], [-0.3, -0.72, 0.3], [0.3, -0.72, 0.3]]) {
        ctx.beginPath(); ctx.arc(x + ox * w, y + oy * w, r * w, 0, 7); ctx.fill();
      }
      ctx.fillStyle = "#c0392b"; // coffee cherries
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4) * w * 0.3, y - w * (0.65 + (i % 3) * 0.16), w * 0.045, 0, 7); ctx.fill(); }
    } else if (kind === "sign") {
      ctx.fillStyle = "#6b4423"; ctx.fillRect(x - w * 0.04, y - w * 0.8, w * 0.08, w * 0.8);
      roundRect(x - w * 0.42, y - w * 1.25, w * 0.84, w * 0.5, w * 0.06, "#8a5a2b");
      if (w > 60) text("KOPI", x, y - w * 1.0, w * 0.26, "#ffe9d2");
    } else if (kind === "banner") {
      ctx.fillStyle = "#6b4423"; ctx.fillRect(x - w * 0.04, y - w * 1.5, w * 0.08, w * 1.5);
      poly(x, y - w * 1.5, x + w * 0.85, y - w * 1.32, x + w * 0.85, y - w * 1.05, x, y - w * 1.18, "#e63946");
    }
  }
  function drawCrate(x, y, w, t) {
    const bob = Math.sin(t * 4 + x) * w * 0.06, s = w;
    ctx.save(); ctx.translate(x, y - s * 0.55 + bob); ctx.rotate(Math.sin(t * 2.4) * 0.14);
    roundRect(-s / 2, -s / 2, s, s, s * 0.16, "rgba(255,209,102,.92)");
    ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    text("?", 0, 2, s * 0.72, "#7a3b00");
    ctx.restore();
  }

  function renderRoad() {
    const p = player();
    const camDist = wrapDist(p.dist) - CAM_H * CAM_DEPTH * 0.55;
    const baseIdx = Math.floor(wrapDist(camDist) / SEG) % N;
    const basePct = (wrapDist(camDist) % SEG) / SEG;
    const playerSeg = segAt(p.dist);
    const playerPct = (wrapDist(p.dist) % SEG) / SEG;
    const playerY = playerSeg.y1 + (playerSeg.y2 - playerSeg.y1) * playerPct;
    const camY = playerY + CAM_H;
    const camX = p.offset * ROAD_W;
    let x = 0, dx = -(basePct * segs[baseIdx].curve * 1.4);
    let maxY = H;
    const drawn = [];
    for (let n = 0; n < DRAW; n++) {
      const seg = segs[(baseIdx + n) % N];
      const looped = baseIdx + n >= N;
      const dz1 = n * SEG - basePct * SEG, dz2 = dz1 + SEG;
      const p1 = projectPoint(x, seg.y1, dz1 + CAM_H * CAM_DEPTH * 0.55, camX, camY);
      const p2 = projectPoint(x + dx, seg.y2, dz2 + CAM_H * CAM_DEPTH * 0.55, camX, camY);
      x += dx; dx += seg.curve * 1.4;
      seg._p1 = p1; seg._p2 = p2; seg._clip = maxY; seg._looped = looped;
      if (dz1 <= 0 || p2.y >= p1.y || p2.y >= maxY) { drawn.push(seg); continue; }
      const alt = Math.floor(seg.index / 3) % 2 === 0;
      const grass = alt ? "#57a047" : "#4c9140";
      const rumble = alt ? "#e63946" : "#f8f4ec";
      const road = seg.index < 3 ? (alt ? "#3a3a42" : "#f8f4ec") : (alt ? "#55555f" : "#4c4c56");
      ctx.fillStyle = grass; ctx.fillRect(0, p2.y, W, p1.y - p2.y);
      const r1 = p1.w * 0.14, r2 = p2.w * 0.14;
      poly(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
      poly(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
      poly(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
      if (alt && seg.index >= 3) {
        const lw1 = p1.w * 0.025, lw2 = p2.w * 0.025;
        for (const lane of [-0.34, 0.34])
          poly(p1.x + lane * p1.w - lw1, p1.y, p1.x + lane * p1.w + lw1, p1.y, p2.x + lane * p2.w + lw2, p2.y, p2.x + lane * p2.w - lw2, p2.y, "rgba(255,255,255,.75)");
      }
      for (const off of seg.pads) { // boost pad chevrons
        const cx1 = p1.x + off * p1.w, cx2 = p2.x + off * p2.w, pw1 = p1.w * 0.3, pw2 = p2.w * 0.3;
        poly(cx1 - pw1, p1.y, cx1 + pw1, p1.y, cx2 + pw2, p2.y, cx2 - pw2, p2.y, "#ffb703");
        poly(cx1 - pw1 * 0.55, p1.y, cx1, (p1.y + p2.y) / 2, cx1 + pw1 * 0.55, p1.y, cx1, p1.y - (p1.y - p2.y) * 0.25, "#fb8500");
      }
      maxY = p1.y;
      drawn.push(seg);
    }
    // sprites / crates / karts back-to-front
    for (let n = drawn.length - 1; n >= 0; n--) {
      const seg = drawn[n];
      if (!seg._p1 || seg._p1.y >= seg._clip + 4) continue;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, seg._clip); ctx.clip();
      for (const sp of seg.sprites) {
        if (sp.kind === "arch") {
          const w = seg._p1.w;
          ctx.fillStyle = "#2b160a";
          ctx.fillRect(seg._p1.x - w * 1.25, seg._p1.y - w * 0.95, w * 0.12, w * 0.95);
          ctx.fillRect(seg._p1.x + w * 1.13, seg._p1.y - w * 0.95, w * 0.12, w * 0.95);
          roundRect(seg._p1.x - w * 1.3, seg._p1.y - w * 1.18, w * 2.6, w * 0.3, w * 0.06, "#e63946");
          if (w > 90) text("KOPI KART GRAND PRIX", seg._p1.x, seg._p1.y - w * 1.02, clamp(w * 0.17, 12, 44), "#fff");
        } else {
          const sx = seg._p1.x + sp.side * sp.off * seg._p1.w;
          drawSprite(sp.kind, sx, seg._p1.y, clamp(seg._p1.w * 0.5 * sp.scale, 4, 380));
        }
      }
      for (const off of seg.crates) {
        if ((crateCool.get(seg.index + ":" + off) || 0) > raceTime) continue;
        drawCrate(seg._p1.x + off * seg._p1.w, seg._p1.y, clamp(seg._p1.w * 0.34, 4, 120), raceTime + seg.index);
      }
      for (const s of slicks) if (segAt(s.dist) === seg)
        { ctx.fillStyle = "rgba(20,16,30,.85)"; ctx.beginPath(); ctx.ellipse(seg._p1.x + s.offset * seg._p1.w, seg._p1.y, seg._p1.w * 0.3, seg._p1.w * 0.07, 0, 0, 7); ctx.fill(); }
      for (const pr of projectiles) if (segAt(pr.dist) === seg) {
        const px = seg._p1.x + pr.offset * seg._p1.w, py = seg._p1.y - seg._p1.w * 0.32, s = clamp(seg._p1.w * 0.3, 5, 90);
        ctx.fillStyle = pr.kind === "rocket" ? "#e63946" : "#4361ee";
        ctx.beginPath(); ctx.ellipse(px, py, s * 0.42, s * 0.62, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.moveTo(px - s * 0.3, py + s * 0.5); ctx.lineTo(px + s * 0.3, py + s * 0.5); ctx.lineTo(px, py + s * 1.05); ctx.closePath(); ctx.fill();
      }
      for (const k of karts) {
        if (k.isPlayer) continue;
        const rel = wrapDist(k.dist - p.dist);
        if (rel > DRAW * SEG || rel < SEG * 0.4) continue;
        if (segAt(k.dist) !== seg) continue;
        const pct = (wrapDist(k.dist) % SEG) / SEG;
        const kx = seg._p1.x + (seg._p2.x - seg._p1.x) * pct + k.offset * (seg._p1.w + (seg._p2.w - seg._p1.w) * pct);
        const ky = seg._p1.y + (seg._p2.y - seg._p1.y) * pct;
        const kw = clamp((seg._p1.w + (seg._p2.w - seg._p1.w) * pct) * 0.62, 6, 330);
        drawKart(kx, ky, kw, k, 0);
      }
      ctx.restore();
    }
    // player kart, foreground
    const pSeg = segAt(p.dist);
    const bounce = Math.abs(p.speed) > 10 ? Math.sin(raceTime * 26) * 2.2 * (p.speed / MAX_SPEED) : 0;
    const steer = clamp(input.steer, -1, 1);
    if (p.driftDir !== 0) { // drift sparks
      ctx.fillStyle = p.driftCharge >= 1.8 ? "#ff8500" : p.driftCharge >= 1 ? "#4cc9f0" : "#ffe9d2";
      for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.arc(W / 2 + (Math.random() - 0.5) * 300, H - 88 + Math.random() * 26, 3 + Math.random() * 4, 0, 7); ctx.fill(); }
    }
    void pSeg;
    drawKart(W / 2 + steer * 26, H - 62 + bounce, 340, p, steer);
    if (p.boostT > 0) { // speed lines
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + raceTime * 3;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * 430, H / 2 + Math.sin(a) * 250);
        ctx.lineTo(W / 2 + Math.cos(a) * 560, H / 2 + Math.sin(a) * 330);
        ctx.stroke();
      }
    }
  }

  const fmtTime = (t) => {
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2);
  };
  const ordinal = (n) => n + (["th", "st", "nd", "rd"][n] || "th");
  function drawHUD() {
    const p = player();
    // position + lap + timer
    roundRect(24, 20, 196, 108, 16, "rgba(22,12,6,.72)");
    text(ordinal(p.place), 76, 62, 52, "#ffd166");
    text("/ 8", 142, 70, 26, "#ffe9d2");
    text("LAP " + clamp(Math.floor(p.dist / TRACK_LEN) + 1, 1, LAPS) + " / " + LAPS, 122, 108, 22, "#fff");
    roundRect(W / 2 - 105, 20, 210, 52, 14, "rgba(22,12,6,.72)");
    text(fmtTime(raceTime), W / 2, 47, 32, "#fff");
    // item slot
    roundRect(W - 150, 20, 126, 108, 16, p.item ? "rgba(255,183,3,.92)" : "rgba(22,12,6,.72)");
    text(p.item ? ITEM_ICON[p.item] : "?", W - 87, 58, 46, p.item ? "#5a2d00" : "rgba(255,255,255,.55)");
    text(p.item ? ITEMS[p.item] : "NO ITEM", W - 87, 104, 19, p.item ? "#5a2d00" : "#ffe9d2");
    if (p.shieldT > 0) text("SHIELD " + p.shieldT.toFixed(0) + "s", W - 87, 148, 18, "#7ee8fa");
    // drift charge
    if (p.driftDir !== 0 || p.driftCharge > 0) {
      roundRect(W / 2 - 130, H - 196, 260, 20, 10, "rgba(22,12,6,.7)");
      roundRect(W / 2 - 126, H - 192, 252 * clamp(p.driftCharge / 2, 0, 1), 12, 6, p.driftCharge >= 1.8 ? "#ff8500" : p.driftCharge >= 1 ? "#4cc9f0" : "#ffe9d2");
      text("DRIFT", W / 2, H - 216, 17, "#fff");
    }
    // speedometer
    const cx = W - 128, cy = H - 118, r = 86, ratio = clamp(p.speed / (MAX_SPEED * 1.42), 0, 1);
    ctx.fillStyle = "rgba(22,12,6,.72)"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = "#3a2415"; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.arc(cx, cy, r - 14, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
    ctx.strokeStyle = p.boostT > 0 ? "#ff8500" : "#ffd166";
    ctx.beginPath(); ctx.arc(cx, cy, r - 14, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * ratio)); ctx.stroke();
    const na = Math.PI * (0.78 + 1.44 * ratio);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 30), cy + Math.sin(na) * (r - 30)); ctx.stroke();
    text(String(Math.round(p.speed / MAX_SPEED * 168)), cx, cy + 34, 34, "#fff");
    text("km/h", cx, cy + 60, 15, "#ffe9d2");
    // minimap
    const mx = 34, my = H - 218, mw = 168, mh = 168;
    roundRect(mx - 8, my - 8, mw + 16, mh + 16, 16, "rgba(22,12,6,.66)");
    ctx.strokeStyle = "rgba(255,233,210,.85)"; ctx.lineWidth = 7; ctx.lineJoin = "round";
    ctx.beginPath();
    mapPts.forEach(([px, py], i) => { const X = mx + px * mw, Y = my + py * mh; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.closePath(); ctx.stroke();
    for (const k of karts) {
      const idx = Math.floor(wrapDist(k.dist) / SEG) % N;
      const [px, py] = mapPts[idx];
      ctx.fillStyle = k.color; ctx.strokeStyle = "#160d08"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx + px * mw, my + py * mh, k.isPlayer ? 8 : 6, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (bannerT > 0) text(banner, W / 2, 150, 44, "#ffd166");
  }
  function panel(w, h) {
    roundRect(W / 2 - w / 2, H / 2 - h / 2, w, h, 24, "rgba(26,13,6,.9)");
    ctx.strokeStyle = "#ffb703"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H / 2 - h / 2, w, h, 24); ctx.stroke();
  }
  function drawOverlays() {
    if (state === "menu") {
      ctx.fillStyle = "rgba(18,8,3,.42)"; ctx.fillRect(0, 0, W, H);
      text("KOPI KART", W / 2, 150, 96, "#ffd166");
      text("GRAND PRIX", W / 2, 238, 72, "#fff");
      text("8 karts · 3 laps · drift mini-turbo · item chaos", W / 2, 308, 27, "#ffe9d2");
      panel(620, 210);
      text("Arrows / WASD — drive      Shift — drift", W / 2, H / 2 - 58, 25, "#fff");
      text("Space — use item      P — pause", W / 2, H / 2 - 16, 25, "#fff");
      text("Mouse — steer · hold to accelerate · click item", W / 2, H / 2 + 26, 25, "#fff");
      text("Hit the gas right on GO for a rocket start!", W / 2, H / 2 + 70, 23, "#ffd166");
      roundRect(W / 2 - 170, H - 150, 340, 72, 18, "#e63946");
      text("▶  START RACE", W / 2, H - 113, 34, "#fff");
      text("Enter or click", W / 2, H - 52, 19, "#ffe9d2");
    } else if (state === "countdown") {
      const n = Math.ceil(countdown - 0.6);
      // start lights
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = countdown - 0.6 <= 3 - i ? "#e63946" : "rgba(22,12,6,.8)";
        ctx.beginPath(); ctx.arc(W / 2 + (i - 1) * 92, 128, 36, 0, 7); ctx.fill();
        ctx.strokeStyle = "#160d08"; ctx.lineWidth = 5; ctx.stroke();
      }
      text(n > 0 ? String(n) : "GO!", W / 2, 268, 120, n > 0 ? "#fff" : "#7bf1a8");
      text("Gas on GO = rocket start · too early = stall", W / 2, 352, 25, "#ffe9d2");
    } else if (state === "pause") {
      ctx.fillStyle = "rgba(18,8,3,.55)"; ctx.fillRect(0, 0, W, H);
      panel(520, 280);
      text("PAUSED", W / 2, H / 2 - 86, 58, "#ffd166");
      text("P / Esc / Enter — resume", W / 2, H / 2 - 6, 27, "#fff");
      text("R — restart race", W / 2, H / 2 + 44, 27, "#fff");
    } else if (state === "results") {
      ctx.fillStyle = "rgba(18,8,3,.5)"; ctx.fillRect(0, 0, W, H);
      const sorted = [...karts].sort((a, b) => (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.dist - a.dist));
      const p = player();
      text(p.place === 1 ? "🏆 CHAMPION!" : "FINISH — " + ordinal(p.place).toUpperCase() + " PLACE", W / 2, 92, 58, "#ffd166");
      panel(640, 430);
      sorted.forEach((k, i) => {
        const y = H / 2 - 168 + i * 46;
        if (k.isPlayer) roundRect(W / 2 - 292, y - 21, 584, 42, 10, "rgba(255,183,3,.3)");
        ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(W / 2 - 248, y, 14, 0, 7); ctx.fill();
        text(ordinal(i + 1), W / 2 - 196, y, 26, "#ffd166");
        text(k.name, W / 2 - 60, y, 26, "#fff", "left");
        text(k.finished ? fmtTime(k.finishTime) : "racing…", W / 2 + 262, y, 24, "#ffe9d2", "right");
      });
      roundRect(W / 2 - 180, H - 118, 360, 66, 16, "#e63946");
      text("↻  RACE AGAIN", W / 2, H - 84, 32, "#fff");
      text("Enter or click", W / 2, H - 32, 18, "#ffe9d2");
    }
  }

  function render() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBackground();
    renderRoad();
    ctx.restore();
    if (state !== "menu") drawHUD();
    drawOverlays();
    if (state === "race" && banner === "GO!" && bannerT > 0) text("GO!", W / 2, 268, 110, "#7bf1a8");
  }

  // deterministic screenshot staging: ?shot=grid|race|item|finish
  function stageShot(shot) {
    shotMode = shot;
    resetRace();
    const p = player();
    if (shot === "grid") {
      state = "countdown"; countdown = 2.6; lastBeep = 3;
      karts.forEach((k) => { k.speed = 0; });
    } else if (shot === "race") {
      state = "race"; raceTime = 74.32;
      p.dist = TRACK_LEN * 1.42; p.offset = -0.25; p.speed = MAX_SPEED * 0.88; p.item = "boost";
      karts.slice(1).forEach((k, i) => { k.dist = p.dist + (3 - i) * SEG * 7; k.offset = [-0.5, 0.35, -0.1, 0.6, -0.65, 0.15, 0.45][i]; k.speed = MAX_SPEED * 0.86; });
      showBanner("LAP 2 — chase the pack!", 99);
    } else if (shot === "item") {
      state = "race"; raceTime = 41.08;
      // park just before a crate row so crates fill the road ahead
      const crateSeg = segs.find((s) => s.crates.length && s.index > 40);
      p.dist = crateSeg.index * SEG - SEG * 9; p.offset = 0.1; p.speed = MAX_SPEED * 0.8; p.item = "rocket";
      karts.slice(1).forEach((k, i) => { k.dist = p.dist + (i + 1) * SEG * 6; k.offset = [-0.45, 0.4, 0, -0.6, 0.55, -0.2, 0.25][i]; k.speed = MAX_SPEED * 0.82; });
      projectiles.push({ kind: "homing", dist: p.dist + SEG * 5, offset: 0.3, target: karts[1], owner: p, life: 5 });
      showBanner("ROCKET READY — SPACE!", 99);
    } else if (shot === "finish") {
      state = "results"; raceTime = 186.54; finishedAt = 186.54;
      karts.forEach((k, i) => {
        k.dist = LAPS * TRACK_LEN + (8 - i) * SEG * 2;
        k.finished = true; k.finishTime = 182.1 + i * 2.24; k.speed = MAX_SPEED * 0.5;
      });
      p.dist = LAPS * TRACK_LEN + SEG * 8; p.finishTime = 186.54; p.offset = 0;
      // player 3rd: two rivals ahead on time
      karts[1].finishTime = 182.10; karts[2].finishTime = 184.31;
      updatePlaces(); p.place = 3;
    }
    updatePlaces();
    if (shot === "finish") p.place = 3;
  }

  const shot = new URLSearchParams(location.search).get("shot");
  resetRace();
  if (shot && ["grid", "race", "item", "finish"].includes(shot)) stageShot(shot);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "race" && !shotMode) { state = "pause"; audio.engine(0, false); }
  });
  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!shotMode) update(dt);
    else { bannerT = 99; raceTime += dt * 0.25; } // gentle life, frozen staging
    render();
    input.clearFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
