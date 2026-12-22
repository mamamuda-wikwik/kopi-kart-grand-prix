// Kopi Kart Grand Prix — race orchestration.
// Eight karts, three laps of the Highland Loop, item crates that favour
// the trailing pack, drift mini-turbos and a finish arch to cross first.

import { buildTrack, segmentAt, wrapZ, raceDistance, SEG_LEN, TOTAL_LAPS } from "./track.js";
import { makeGrid, MAX_SPEED, aiTargetSpeed } from "./karts.js";
import { rollItem, useItem, applyHit, ITEMS } from "./items.js";
import { renderWorld, W, H } from "./render.js";
import { drawHud, drawMenu, drawCountdown, drawPause, drawResults } from "./hud.js";
import { Input } from "./input.js";
import { KartAudio } from "./audio.js";

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
const input = new Input(canvas);
const audio = new KartAudio();
const track = buildTrack();

const state = {
  mode: "menu",            // menu | countdown | race | pause | finish
  track,
  karts: [],
  player: null,
  projectiles: [],
  hazards: [],
  particles: [],
  time: 0,
  raceTime: 0,
  countdown: 3.4,
  lastCountBeep: 4,
  skyOffset: 0,
  hillOffset: 0,
  ticker: "",
  tickerAge: 99,
  banner: "",
  bannerAge: 99,
  standings: [],
  finishDelay: 0,
  shotMode: new URLSearchParams(location.search).get("shot"),
};

function resetRace() {
  const grid = makeGrid(track.trackLength);
  state.karts = grid.karts;
  state.player = grid.player;
  state.projectiles = [];
  state.hazards = [];
  state.particles = [];
  state.raceTime = 0;
  state.countdown = 3.4;
  state.lastCountBeep = 4;
  state.ticker = "";
  state.banner = "";
  state.finishDelay = 0;
  for (const seg of track.segments) {
    if (seg.itemBox) for (const lane of seg.itemBox.lanes) lane.taken = 0;
  }
  updatePlaces();
}

function say(message) {
  state.ticker = message;
  state.tickerAge = 0;
}

function banner(message) {
  state.banner = message;
  state.bannerAge = 0;
}

function updatePlaces() {
  const sorted = [...state.karts].sort(
    (a, b) => raceDistance(track, b) - raceDistance(track, a));
  sorted.forEach((kart, i) => { kart.place = i + 1; });
  state.standings = sorted;
}

function kartAhead(kart) {
  const mine = raceDistance(track, kart);
  let best = null, bestGap = Infinity;
  for (const other of state.karts) {
    if (other === kart) continue;
    const gap = raceDistance(track, other) - mine;
    if (gap > 0 && gap < bestGap) { bestGap = gap; best = other; }
  }
  return best;
}

const itemContext = {
  kartAhead,
  get projectiles() { return state.projectiles; },
  get hazards() { return state.hazards; },
};

function spawnParticles(x, y, count, colors, spread = 130, up = -60) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * Math.max(90, spread * 1.6),
      y: y + (Math.random() - 0.5) * 26,
      vx: (Math.random() - 0.5) * spread,
      vy: up + (Math.random() - 0.5) * 90,
      r: 3 + Math.random() * 7,
      life: 0.55 + Math.random() * 0.6,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

function crossStartLine(kart) {
  if (!kart.started) {
    kart.started = true;
    kart.lapStart = state.raceTime;
    return;
  }
  kart.lap += 1;
  const lapTime = state.raceTime - kart.lapStart;
  kart.lapStart = state.raceTime;
  kart.lastLapTime = lapTime;
  if (!kart.bestLapTime || lapTime < kart.bestLapTime) kart.bestLapTime = lapTime;
  if (kart.lap >= TOTAL_LAPS && !kart.finished) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.isPlayer) {
      banner(kart.place === 1 ? "🏆 FINISH — 1ST!" : "FINISH!");
      audio.fanfare();
      state.finishDelay = 2.2;
      spawnParticles(W / 2, 300, 90, ["#ffb703", "#ef476f", "#2ec4b6", "#fff3d6"], 420, -190);
    } else if (state.player.finished === false) {
      say(`${kart.racer.name} FINISHED!`);
    }
    return;
  }
  if (kart.isPlayer && !kart.finished) {
    if (kart.lap === TOTAL_LAPS - 1) { banner("FINAL LAP!"); audio.lap(); }
    else { banner(`LAP ${kart.lap + 1}`); audio.lap(); }
  }
}

function advanceKart(kart, dt) {
  const before = wrapZ(track, kart.z);
  kart.z = wrapZ(track, kart.z + kart.speed * dt);
  const after = kart.z;
  if (kart.speed > 0 && before > track.trackLength - SEG_LEN * 4 && after < SEG_LEN * 4) {
    crossStartLine(kart);
  }
}

function collectPickups(kart) {
  const seg = segmentAt(track, kart.z + 300);
  if (seg.boostPad !== null && Math.abs(kart.x - seg.boostPad) < 0.42 && kart.spin <= 0) {
    if (kart.boost < 0.55) {
      kart.boost = 0.85;
      if (kart.isPlayer) { say("BOOST PAD!"); audio.boost(); }
    }
  }
  if (!seg.itemBox || kart.item || kart.itemTimer > 0 || kart.finished) return;
  for (const lane of seg.itemBox.lanes) {
    if (lane.taken > 0) continue;
    if (Math.abs(kart.x - lane.offset) < 0.34) {
      lane.taken = 6;
      kart.itemTimer = 0.85;
      if (kart.isPlayer) audio.pickup();
      break;
    }
  }
}

function tickKartTimers(kart, dt) {
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.spin = Math.max(0, kart.spin - dt);
  kart.rocket = Math.max(0, (kart.rocket || 0) - dt);
  if (kart.itemTimer > 0) {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0 && !kart.item) {
      kart.item = rollItem(kart.place, state.karts.length);
      if (kart.isPlayer) {
        say(`${ITEMS[kart.item].label}!`);
        audio.itemReady();
      }
    }
  }
}

function updatePlayer(dt) {
  const p = state.player;
  const seg = segmentAt(track, p.z + 1000);
  const speedRatio = p.speed / MAX_SPEED;
  const steer = input.steer();
  p.steerVis += (steer - p.steerVis) * Math.min(1, dt * 9);

  // Drift: hold the button while steering at pace to charge a turbo.
  const wantDrift = input.drifting && Math.abs(steer) > 0.25 && speedRatio > 0.42 && p.spin <= 0;
  if (wantDrift) {
    if (p.drift === 0) p.drift = Math.sign(steer);
    p.driftCharge += dt;
    if (Math.random() < 0.75) {
      spawnParticles(W / 2 - p.drift * 86, H - 58, 2,
        p.driftCharge > 0.9 ? ["#ef476f", "#ffd166"] : ["#e8f6ff", "#bde0fe"], 90, -26);
    }
  } else if (p.drift !== 0) {
    if (p.driftCharge >= 0.45) {
      p.boost = Math.max(p.boost, p.driftCharge >= 0.9 ? 1.25 : 0.7);
      say(p.driftCharge >= 0.9 ? "SUPER MINI-TURBO!" : "MINI-TURBO!");
      audio.boost();
    }
    p.drift = 0;
    p.driftCharge = 0;
  }

  const steerPower = 2.35 * (0.35 + speedRatio * 0.85) * (p.drift !== 0 ? 1.28 : 1);
  if (p.spin <= 0) p.x += steer * steerPower * dt;
  // Centrifugal push throws the kart wide in fast corners.
  p.x -= seg.curve * speedRatio * dt * 0.34;
  p.x = Math.max(-2.1, Math.min(2.1, p.x));
  p.offroad = Math.abs(p.x) > 1.04;

  const boosting = p.boost > 0 || p.rocket > 0;
  let top = MAX_SPEED * (boosting ? 1.32 : 1);
  if (p.offroad && !boosting) top = MAX_SPEED * 0.46;
  if (p.spin > 0) top = MAX_SPEED * 0.12;

  if (input.throttle && p.spin <= 0) {
    p.speed += (boosting ? 9800 : 6400) * dt;
  } else if (input.brake) {
    p.speed -= 12500 * dt;
  } else {
    p.speed -= 2600 * dt;
  }
  if (p.offroad && p.speed > top) p.speed -= 9000 * dt;
  p.speed = Math.max(input.brake ? -2600 : 0, Math.min(top, p.speed));
  if (p.offroad && Math.abs(p.speed) > 2500 && Math.random() < 0.6) {
    spawnParticles(W / 2, H - 46, 2, ["#8a5a33", "#58a447", "#c9a227"], 170, -80);
  }
  if (boosting && Math.random() < 0.8) {
    spawnParticles(W / 2, H - 40, 2, ["#ffb703", "#ff9f1c", "#ef476f"], 70, 60);
  }

  if (input.itemPressed && p.item && p.spin <= 0) {
    const event = useItem(p, itemContext);
    if (event) {
      say(event);
      if (event.includes("BOOST") || event.includes("ROCKET") || event.includes("SHOT")) audio.boost();
      else if (event.includes("SHIELD")) audio.blocked();
      else audio.pickup();
    }
  }

  advanceKart(p, dt);
  collectPickups(p);
  tickKartTimers(p, dt);
}

function updateAi(kart, dt) {
  const ahead = segmentAt(track, kart.z + 2600);
  const target = kart.spin > 0 ? MAX_SPEED * 0.1
    : aiTargetSpeed(kart, raceDistance(track, state.player), raceDistance(track, kart), ahead.curve)
      * (kart.boost > 0 || kart.rocket > 0 ? 1.3 : 1);
  const accel = kart.speed < target ? 5600 : 10500;
  kart.speed += Math.sign(target - kart.speed) * Math.min(Math.abs(target - kart.speed), accel * dt);

  kart.aiThink -= dt;
  if (kart.aiThink <= 0) {
    kart.aiThink = 0.7 + Math.random() * 1.6;
    // Aim for item lanes sometimes, otherwise pick a racing line.
    const segAhead = segmentAt(track, kart.z + 5200);
    if (!kart.item && segAhead.itemBox && Math.random() < 0.75) {
      kart.aiLane = segAhead.itemBox.lanes[Math.floor(Math.random() * segAhead.itemBox.lanes.length)].offset;
    } else {
      kart.aiLane = (Math.random() - 0.5) * 1.35 - ahead.curve * 0.09;
    }
    // Spend items with intent: boosts on straights, beans when close.
    if (kart.item && kart.itemTimer <= 0 && kart.spin <= 0 && Math.random() < kart.racer.aggression + 0.25) {
      const event = useItem(kart, itemContext);
      if (event && Math.abs(raceDistance(track, kart) - raceDistance(track, state.player)) < 9000) {
        say(`${kart.racer.name}: ${event}`);
      }
    }
  }
  if (kart.spin <= 0) {
    kart.x += Math.max(-1.7 * dt, Math.min(1.7 * dt, (kart.aiLane - kart.x) * dt * 1.5));
    kart.x -= ahead.curve * (kart.speed / MAX_SPEED) * dt * 0.3;
    kart.x = Math.max(-1.25, Math.min(1.25, kart.x));
  }
  kart.steerVis = Math.max(-1, Math.min(1, (kart.aiLane - kart.x) * 1.4));
  kart.drift = Math.abs(ahead.curve) >= 4 && kart.speed > MAX_SPEED * 0.62 ? Math.sign(ahead.curve) : 0;

  advanceKart(kart, dt);
  collectPickups(kart);
  tickKartTimers(kart, dt);
}

function updateProjectiles(dt) {
  for (const proj of state.projectiles) {
    proj.life -= dt;
    // Home gently toward the target's lane.
    if (proj.target && !proj.target.finished) {
      proj.x += Math.max(-1.9 * dt, Math.min(1.9 * dt, (proj.target.x - proj.x) * dt * 2.4));
    }
    proj.z = wrapZ(track, proj.z + proj.speed * dt);
    for (const kart of state.karts) {
      if (kart === proj.owner || kart.finished) continue;
      let dz = wrapZ(track, kart.z - proj.z);
      if (dz > track.trackLength / 2) dz -= track.trackLength;
      if (Math.abs(dz) < 620 && Math.abs(kart.x - proj.x) < 0.42) {
        const result = applyHit(kart);
        proj.life = 0;
        if (kart.isPlayer) {
          say(result === "blocked" ? "SHIELD BLOCKED THE BEAN!" : "HIT BY A ROAST BEAN!");
          if (result === "blocked") audio.blocked(); else audio.hit();
        } else if (proj.owner.isPlayer) {
          say(`BEAN HIT ${kart.racer.name}!`);
          audio.hit();
        }
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);

  for (const hazard of state.hazards) {
    hazard.life -= dt;
    hazard.armed -= dt;
    if (hazard.armed > 0) continue;
    for (const kart of state.karts) {
      if (kart === hazard.owner || kart.finished || kart.spin > 0) continue;
      let dz = wrapZ(track, kart.z - hazard.z);
      if (dz > track.trackLength / 2) dz -= track.trackLength;
      if (Math.abs(dz) < 560 && Math.abs(kart.x - hazard.x) < 0.44) {
        const result = applyHit(kart);
        hazard.life = 0;
        if (kart.isPlayer) {
          say(result === "blocked" ? "SHIELD SAVED YOU!" : "COFFEE SLICK SPIN!");
          if (result === "blocked") audio.blocked(); else audio.hit();
        }
        break;
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.life > 0);
}

function updateCollisions() {
  const p = state.player;
  for (const kart of state.karts) {
    if (kart === p) continue;
    let dz = wrapZ(track, kart.z - p.z);
    if (dz > track.trackLength / 2) dz -= track.trackLength;
    if (Math.abs(dz) < 780 && Math.abs(kart.x - p.x) < 0.52) {
      const push = Math.sign(p.x - kart.x || 1) * 0.028;
      p.x += push;
      kart.x -= push;
      if (dz > 0 && p.speed > kart.speed) {
        if (p.rocket > 0) {
          applyHit(kart);
          say(`ROCKETED ${kart.racer.name}!`);
          audio.hit();
        } else {
          p.speed = Math.max(kart.speed * 0.92, p.speed - 1500);
          audio.bump();
        }
      }
    }
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 240 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// ---- deterministic screenshot staging ---------------------------------
// ?shot=grid | race | item | finish freezes a composed moment so the
// entry screenshots are real renders of exactly these states.

function stageShot(name) {
  resetRace();
  const p = state.player;
  const place = (kart, segIndex, x, lap = 0, speed = 0) => {
    kart.z = wrapZ(track, segIndex * SEG_LEN);
    kart.x = x;
    kart.lap = lap;
    kart.started = true;
    kart.speed = speed;
    kart.lapStart = 0;
  };
  if (name === "grid") {
    state.mode = "countdown";
    state.countdown = 2.35;
    p.item = null;
    // Grid stays as makeGrid dealt it; rev the field for the photo.
    for (const kart of state.karts) kart.steerVis = 0;
  } else if (name === "race") {
    state.mode = "race";
    state.raceTime = 96.4;
    place(p, 322, -0.18, 1, MAX_SPEED * 1.08);
    p.boost = 1.2; p.item = "espresso"; p.bestLapTime = 61.8; p.drift = 1; p.driftCharge = 0.7;
    const rivals = state.karts.filter((k) => k !== p);
    place(rivals[0], 330, 0.42, 1, MAX_SPEED * 0.97);
    place(rivals[1], 336, -0.5, 1, MAX_SPEED * 0.98);
    place(rivals[2], 318, 0.55, 1, MAX_SPEED * 0.95);
    place(rivals[3], 312, -0.6, 1, MAX_SPEED * 0.94);
    place(rivals[4], 342, 0.1, 1, MAX_SPEED * 0.99);
    place(rivals[5], 306, 0.2, 1, MAX_SPEED * 0.93);
    place(rivals[6], 300, -0.3, 1, MAX_SPEED * 0.92);
    say("ESPRESSO BOOST!");
    state.tickerAge = 0.4;
  } else if (name === "item") {
    state.mode = "race";
    state.raceTime = 141.2;
    place(p, 424, 0.12, 2, MAX_SPEED * 0.94);
    p.shield = 6; p.item = "bean"; p.bestLapTime = 59.6;
    const rivals = state.karts.filter((k) => k !== p);
    place(rivals[0], 433, -0.35, 2, MAX_SPEED * 0.96);
    place(rivals[1], 438, 0.45, 2, MAX_SPEED * 0.97);
    place(rivals[2], 418, -0.62, 2, MAX_SPEED * 0.93);
    place(rivals[3], 412, 0.6, 2, MAX_SPEED * 0.92);
    place(rivals[4], 444, 0, 2, MAX_SPEED * 0.98);
    place(rivals[5], 406, -0.2, 2, MAX_SPEED * 0.91);
    place(rivals[6], 400, 0.3, 2, MAX_SPEED * 0.9);
    state.projectiles.push({ kind: "bean", owner: p, target: rivals[0], x: -0.1, z: 429 * SEG_LEN, speed: 15500, life: 5 });
    state.hazards.push({ kind: "slick", owner: rivals[2], x: 0.5, z: 416 * SEG_LEN, life: 20, armed: 0 });
    banner("FINAL LAP!");
    state.bannerAge = 0.5;
  } else if (name === "finish") {
    state.mode = "finish";
    state.raceTime = 187.6;
    place(p, 4, 0, TOTAL_LAPS, MAX_SPEED * 0.8);
    p.finished = true; p.finishTime = 187.6; p.bestLapTime = 59.6; p.boost = 0.8;
    const rivals = state.karts.filter((k) => k !== p);
    const gaps = [6, 11, 17, 24, 31, 39, 48];
    rivals.forEach((kart, i) => {
      place(kart, track.segments.length - gaps[i], i % 2 ? 0.45 : -0.45, TOTAL_LAPS - 1, MAX_SPEED * 0.9);
    });
    spawnParticles(W / 2, 260, 70, ["#ffb703", "#ef476f", "#2ec4b6", "#fff3d6"], 460, -160);
    for (const particle of state.particles) particle.life = 1.4;
  }
  updatePlaces();
  if (name === "finish") {
    // The winner crossed first: standings honour the finish order.
    state.standings = [p, ...state.standings.filter((k) => k !== p)];
    state.standings.forEach((kart, i) => { kart.place = i + 1; });
  }
}

// ---- main loop ----------------------------------------------------------

function startCountdown() {
  resetRace();
  state.mode = "countdown";
  audio.ensure();
}

function update(dt) {
  state.time += dt;
  state.tickerAge += dt;
  state.bannerAge += dt;
  const p = state.player;
  const seg = segmentAt(track, p.z);
  state.skyOffset += seg.curve * (p.speed / MAX_SPEED) * dt * 14;
  state.hillOffset += seg.curve * (p.speed / MAX_SPEED) * dt * 34;
  updateParticles(dt);
  for (const s of track.segments) {
    if (s.itemBox) for (const lane of s.itemBox.lanes) lane.taken = Math.max(0, lane.taken - dt);
  }

  if (input.mutePressed) say(audio.toggleMute() ? "SOUND OFF" : "SOUND ON");

  if (state.mode === "menu") {
    // Attract mode: the field idles on the grid behind the menu.
    p.speed = 0;
    if (input.confirmPressed) startCountdown();
  } else if (state.mode === "countdown") {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown - 0.4);
    if (count < state.lastCountBeep && count >= 0) {
      state.lastCountBeep = count;
      audio.countBeep(count === 0);
    }
    if (state.countdown <= 0.4) {
      state.mode = "race";
      banner("GO!");
      if (input.throttle) {
        p.boost = 1.1;
        say("ROCKET START!");
      }
    }
  } else if (state.mode === "race") {
    if (input.pausePressed) state.mode = "pause";
    else if (input.restartPressed) startCountdown();
    else {
      state.raceTime += dt;
      updatePlayer(dt);
      for (const kart of state.karts) if (!kart.isPlayer) updateAi(kart, dt);
      updateProjectiles(dt);
      updateCollisions();
      updatePlaces();
      if (p.finished && state.finishDelay > 0) {
        state.finishDelay -= dt;
        if (state.finishDelay <= 0) state.mode = "finish";
      }
    }
  } else if (state.mode === "pause") {
    if (input.pausePressed) state.mode = "race";
    else if (input.restartPressed) startCountdown();
  } else if (state.mode === "finish") {
    // Rivals keep circulating behind the results table.
    for (const kart of state.karts) if (!kart.isPlayer && !kart.finished) updateAi(kart, dt);
    if (input.confirmPressed) startCountdown();
  }

  audio.setEngine(Math.abs(p.speed) / MAX_SPEED, p.drift !== 0, p.boost > 0);
  audio.updateMusic(dt, state.mode === "race");
}

function draw() {
  renderWorld(ctx, state);
  if (state.mode === "menu") {
    drawMenu(ctx, state);
  } else {
    drawHud(ctx, state);
    if (state.mode === "countdown") {
      const count = Math.max(0, Math.ceil(state.countdown - 0.4));
      drawCountdown(ctx, count, 1 - ((state.countdown - 0.4) % 1));
    }
    if (state.mode === "pause") drawPause(ctx);
    if (state.mode === "finish") drawResults(ctx, state);
  }
}

resetRace();
if (state.shotMode) {
  stageShot(state.shotMode);
  // Freeze the staged moment: render a few frames for particles, no physics.
  draw();
  draw();
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// First interaction unlocks audio (browser autoplay rules).
window.addEventListener("pointerdown", () => audio.ensure(), { once: true });
window.addEventListener("keydown", () => audio.ensure(), { once: true });
