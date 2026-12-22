// Kopi Kart Grand Prix — race orchestration.
// Eight karts, three laps of the Highland Loop, item crates that favour
// the trailing pack, drift mini-turbos, boost pads and a finish arch.
// Phases: menu → countdown → race → results, plus deterministic
// ?shot=grid|race|item|finish staging for screenshots.

import { buildTrack, segmentAt, minimapOutline, SEG_LEN } from "./track.js";
import { makeRacers, rankRacers, TOTAL_LAPS } from "./karts.js";
import { ITEMS, rollItem, makeHazards, launchBean, dropSlick, applyHit } from "./items.js";
import { makeInput } from "./input.js";
import { makeAudio } from "./audio.js";
import { drawScene, VIEW_W, VIEW_H } from "./render.js";
import { drawHud, drawCountdown, drawMenu, drawPause, drawResults } from "./hud.js";

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
const input = makeInput(canvas);
const audio = makeAudio();

const track = buildTrack();
const minimap = minimapOutline(track);

const MAX_SPEED = 8400; // world units per second
const BOOST_SPEED = 11200;
const OFFROAD_SPEED = 3300;
const ACCEL = 4600;
const BRAKE = 9000;
const COAST = 2600;

const state = {
  phase: "menu", // menu | countdown | race | results
  paused: false,
  time: 0,
  skyShift: 0,
  racers: [],
  player: null,
  hazards: makeHazards(),
  particles: [],
  countdown: 0,
  lastCount: 4,
  raceTime: 0,
  lapStart: 0,
  bestLap: null,
  message: null,
  finishDelay: 0,
  shot: new URLSearchParams(location.search).get("shot"),
};

function resetRace() {
  state.racers = makeRacers(track.length);
  state.player = state.racers[0];
  state.hazards = makeHazards();
  state.particles = [];
  state.raceTime = 0;
  state.lapStart = 0;
  state.bestLap = null;
  state.message = null;
  state.finishDelay = 0;
  for (const seg of track.segments) for (const crate of seg.crates) crate.taken = 0;
  rankRacers(state.racers, track.length);
}

function say(text, seconds = 2.2) {
  state.message = { text, until: state.time + seconds };
}

function wrapZ(z) {
  return ((z % track.length) + track.length) % track.length;
}

function progressOf(r) {
  return (r.lap - 1) * track.length + r.z;
}

// ---- item use ------------------------------------------------------------

function useItem(racer) {
  const item = racer.item;
  if (!item || racer.spinTime > 0) return;
  racer.item = null;
  const isPlayer = racer.isPlayer;
  if (item === "espresso") {
    racer.boostTime = Math.max(racer.boostTime, 1.5);
    if (isPlayer) { audio.boost(); say("☕ ESPRESSO BOOST!"); }
  } else if (item === "triple") {
    racer.boostTime = Math.max(racer.boostTime, 3.6);
    if (isPlayer) { audio.boost(); say("☕☕☕ TRIPLE SHOT!"); }
  } else if (item === "shield") {
    racer.shieldTime = 12;
    if (isPlayer) { audio.itemReady(); say("🛡 BAMBOO SHIELD UP"); }
  } else if (item === "bean") {
    launchBean(state.hazards, racer, track.length);
    if (isPlayer) { audio.pickup(); say("● ROAST BEAN AWAY!"); }
  } else if (item === "slick") {
    dropSlick(state.hazards, racer);
    if (isPlayer) say("◍ COFFEE SLICK DROPPED");
  } else if (item === "rocket") {
    racer.boostTime = Math.max(racer.boostTime, 4.2);
    racer.rocketTime = 4.2;
    if (isPlayer) { audio.boost(); say("🚀 ROCKET ROAST!"); }
  }
}

// ---- per-racer updates ---------------------------------------------------

function updatePlayer(dt) {
  const p = state.player;
  const seg = segmentAt(track, p.z);
  const speedFrac = p.speed / MAX_SPEED;
  const steer = p.rocketTime > 0 ? 0 : input.steerAxis();

  if (p.spinTime > 0) {
    p.spinTime -= dt;
    p.speed = Math.max(0, p.speed - BRAKE * 0.7 * dt);
    p.drifting = false;
    p.drift = 0;
  } else {
    const wantDrift = input.drift && steer !== 0 && p.speed > MAX_SPEED * 0.45;
    if (wantDrift) {
      if (!p.drifting) { p.drifting = true; p.drift = Math.max(p.drift, 0.08); }
      p.drift = Math.min(1.25, p.drift + dt * 0.62);
      spawnSmoke(p);
    } else if (p.drifting) {
      // Release: cash the charge in as a mini-turbo.
      p.drifting = false;
      if (p.drift >= 1) { p.boostTime = Math.max(p.boostTime, 1.5); audio.boost(); say("💨 SUPER MINI-TURBO!"); }
      else if (p.drift >= 0.5) { p.boostTime = Math.max(p.boostTime, 0.85); audio.boost(); say("💨 MINI-TURBO!"); }
      p.drift = 0;
    }

    const steerRate = (p.drifting ? 2.9 : 2.05) * Math.min(1, speedFrac * 1.6 + 0.12);
    if (p.rocketTime > 0) {
      p.rocketTime -= dt;
      p.x += (0 - p.x) * Math.min(1, dt * 2.2); // auto-steer to the racing line
      p.steerVis *= 0.9;
    } else {
      p.x += steer * steerRate * dt;
      p.steerVis += (steer - p.steerVis) * Math.min(1, dt * 9);
    }
    // Centrifugal push flings you wide in fast corners.
    p.x -= seg.curve * speedFrac * dt * 0.34;

    const offroad = Math.abs(p.x) > 1.02;
    let topSpeed = p.boostTime > 0 ? BOOST_SPEED : MAX_SPEED;
    if (offroad && p.boostTime <= 0) topSpeed = OFFROAD_SPEED;

    if (input.throttleOn() || p.boostTime > 0) {
      p.speed += ACCEL * (p.boostTime > 0 ? 1.7 : 1) * dt;
    } else if (input.down) {
      p.speed -= BRAKE * dt;
    } else {
      p.speed -= COAST * dt;
    }
    if (p.drifting) p.speed -= 620 * dt;
    p.speed = Math.max(0, Math.min(topSpeed, p.speed));
    if (offroad && p.speed > OFFROAD_SPEED && p.boostTime <= 0) {
      p.speed = Math.max(OFFROAD_SPEED, p.speed - 5200 * dt);
      if (Math.random() < 0.5) spawnSmoke(p, "#a98a5f");
    }
  }

  p.x = Math.max(-2.1, Math.min(2.1, p.x));
  if (p.boostTime > 0) { p.boostTime -= dt; spawnFlame(p); }
  if (p.shieldTime > 0) p.shieldTime -= dt;

  advance(p, dt);
  checkPickups(p, true);
}

function updateRival(r, dt) {
  const seg = segmentAt(track, r.z);
  if (r.spinTime > 0) {
    r.spinTime -= dt;
    r.speed = Math.max(0, r.speed - BRAKE * 0.7 * dt);
  } else {
    // Rubber-banding keeps the pack honest but beatable: rivals far
    // ahead ease off a touch, rivals far behind find extra pace.
    const gap = progressOf(r) - progressOf(state.player);
    const rubber = Math.max(0.9, Math.min(1.09, 1 - gap / 260000));
    const cornerCaution = 1 - Math.min(0.34, Math.abs(seg.curve) * 0.055 * (1.25 - r.spec.nerve));
    let target = MAX_SPEED * r.spec.pace * rubber * cornerCaution;
    if (r.boostTime > 0) target = BOOST_SPEED * 0.97;
    const rate = r.speed < target ? ACCEL * 0.82 : BRAKE * 0.6;
    r.speed += Math.max(-rate * dt, Math.min(rate * dt, target - r.speed));

    r.laneTimer -= dt;
    if (r.laneTimer <= 0) {
      r.laneTimer = 1.6 + Math.random() * 2.6;
      // Aim for pads and crates sometimes, wander otherwise.
      r.laneTarget = Math.max(-0.78, Math.min(0.78, (Math.random() * 2 - 1) * 0.78));
    }
    const before = r.x;
    r.x += Math.max(-dt * 0.85, Math.min(dt * 0.85, r.laneTarget - r.x));
    r.x -= seg.curve * (r.speed / MAX_SPEED) * dt * 0.3;
    r.x = Math.max(-0.92, Math.min(0.92, r.x));
    r.steerVis = Math.max(-1, Math.min(1, (r.x - before) / Math.max(dt, 0.001) * 0.7));
  }
  if (r.boostTime > 0) r.boostTime -= dt;
  if (r.shieldTime > 0) r.shieldTime -= dt;
  if (r.rocketTime > 0) r.rocketTime -= dt;

  advance(r, dt);
  checkPickups(r, false);

  // Rivals spend items on their own schedule.
  if (r.item && Math.random() < dt * 0.45) useItem(r);
}

function advance(r, dt) {
  const before = r.z;
  r.z = wrapZ(r.z + r.speed * dt);
  if (r.speed > 0 && r.z < before - track.length / 2) {
    // Crossed the start/finish line.
    if (!r.crossedStart) {
      r.crossedStart = true;
      if (r.isPlayer) state.lapStart = state.raceTime;
    } else if (!r.finished) {
      r.lap += 1;
      if (r.isPlayer) {
        const lapTime = state.raceTime - state.lapStart;
        state.lapStart = state.raceTime;
        if (state.bestLap == null || lapTime < state.bestLap) state.bestLap = lapTime;
        if (r.lap === TOTAL_LAPS) { say("🏁 FINAL LAP!", 2.6); audio.lap(); }
        else if (r.lap < TOTAL_LAPS) { say(`LAP ${r.lap}`); audio.lap(); }
      }
      if (r.lap > TOTAL_LAPS) {
        r.finished = true;
        r.finishTime = state.raceTime;
        if (r.isPlayer) onPlayerFinish();
      }
    }
  }
}

function checkPickups(r, isPlayer) {
  const seg = segmentAt(track, r.z);
  for (const crate of seg.crates) {
    if (crate.taken > 0) continue;
    if (Math.abs(r.x - crate.x) < 0.34 && !r.item && r.roulette <= 0) {
      crate.taken = 7;
      r.roulette = 0.9;
      if (isPlayer) audio.pickup();
    }
  }
  for (const pad of seg.pads) {
    if (Math.abs(r.x - pad.x) < 0.3 && r.boostTime < 0.55) {
      r.boostTime = 1.05;
      if (isPlayer) { audio.pad(); say("⚡ BOOST PAD!", 1.2); }
    }
  }
  if (r.roulette > 0) {
    r.roulette -= 1 / 60;
    if (isPlayer && Math.random() < 0.4) audio.rouletteTick();
    if (r.roulette <= 0) {
      r.item = rollItem(r.place);
      if (isPlayer) {
        audio.itemReady();
        say(`${ITEMS[r.item].glyph} ${ITEMS[r.item].label} — ${ITEMS[r.item].blurb}`, 2.4);
      }
    }
  }
}

function updateHazards(dt) {
  const hazards = state.hazards;
  for (const bean of hazards.beans) {
    bean.life -= dt;
    // Home toward the nearest racer ahead of the owner.
    let target = null;
    let bestGap = Infinity;
    for (const r of state.racers) {
      if (r === bean.owner || r.finished) continue;
      const gap = progressOf(r) - ((bean.lap - 1) * track.length + bean.z);
      if (gap > -200 && gap < bestGap) { bestGap = gap; target = r; }
    }
    if (target) bean.x += Math.max(-dt * 2.4, Math.min(dt * 2.4, target.x - bean.x));
    const before = bean.z;
    bean.z = wrapZ(bean.z + MAX_SPEED * bean.speed * dt);
    if (bean.z < before - track.length / 2) bean.lap += 1;
    if (target && bestGap < 420 && Math.abs(target.x - bean.x) < 0.42) {
      const result = applyHit(target);
      bean.life = 0;
      if (target.isPlayer) {
        if (result === "shielded") { audio.shieldBlock(); say("🛡 SHIELD BLOCKED THE BEAN!"); }
        else { audio.spin(); say("💫 SPUN OUT BY A ROAST BEAN!"); }
      } else if (bean.owner.isPlayer) {
        audio.hit();
        say(result === "shielded" ? `${target.name} BLOCKED IT!` : `● BEANED ${target.name}!`);
      }
    }
  }
  hazards.beans = hazards.beans.filter((b) => b.life > 0);

  for (const slick of hazards.slicks) {
    slick.life -= dt;
    for (const r of state.racers) {
      if (r.spinTime > 0 || r.finished) continue;
      const dz = Math.abs(wrapDelta(r.z - slick.z));
      if (r.lap === slick.lap && dz < 260 && Math.abs(r.x - slick.x) < 0.36 && r.speed > 2200) {
        const result = applyHit(r);
        if (r.isPlayer) {
          if (result === "shielded") { audio.shieldBlock(); say("🛡 SHIELD ATE THE SLICK!"); }
          else { audio.spin(); say("◍ SLIPPED ON COFFEE!"); }
        }
        slick.life = Math.min(slick.life, 0.01);
      }
    }
  }
  hazards.slicks = hazards.slicks.filter((s) => s.life > 0);

  for (const seg of track.segments) {
    for (const crate of seg.crates) if (crate.taken > 0) crate.taken -= dt;
  }
}

function wrapDelta(delta) {
  let d = delta % track.length;
  if (d < -track.length / 2) d += track.length;
  if (d > track.length / 2) d -= track.length;
  return d;
}

function bumpRivals() {
  const p = state.player;
  for (const r of state.racers) {
    if (r.isPlayer) continue;
    const dz = wrapDelta(r.z - p.z);
    if (Math.abs(dz) < 430 && Math.abs(r.x - p.x) < 0.34) {
      const push = (r.x >= p.x ? 1 : -1) * 0.012;
      r.x += push;
      p.x -= push * 0.6;
      if (dz > 0 && p.speed > r.speed) p.speed = Math.max(r.speed * 0.96, p.speed - 2600 / 60);
    }
  }
}

function onPlayerFinish() {
  audio.fanfare();
  state.finishDelay = 1.4;
  // Project the rest of the field so the results table is complete.
  const playerProgress = TOTAL_LAPS * track.length;
  for (const r of state.racers) {
    if (!r.finished) {
      const remaining = Math.max(0, playerProgress - progressOf(r));
      r.finishTime = state.raceTime + remaining / (MAX_SPEED * r.spec.pace);
      r.finished = true;
    }
  }
  rankRacers(state.racers, track.length);
  for (let i = 0; i < 130; i++) {
    state.particles.push({
      x: Math.random() * VIEW_W, y: -20 - Math.random() * 260,
      vx: (Math.random() - 0.5) * 60, vy: 130 + Math.random() * 170,
      life: 2.6 + Math.random() * 1.6,
      colour: ["#f6c453", "#d94f70", "#2a9d8f", "#3e7cb1", "#fff3d6"][i % 5],
      size: 3 + Math.random() * 4,
    });
  }
}

// ---- particles -----------------------------------------------------------

function spawnSmoke(p, colour = "rgba(240,240,245,0.85)") {
  state.particles.push({
    x: VIEW_W / 2 + p.x * 105 + (Math.random() - 0.5) * 150,
    y: VIEW_H - 66 + Math.random() * 16,
    vx: -p.steerVis * 130 + (Math.random() - 0.5) * 60,
    vy: -30 - Math.random() * 50,
    life: 0.55, colour, size: 7 + Math.random() * 10,
  });
}

function spawnFlame(p) {
  state.particles.push({
    x: VIEW_W / 2 + p.x * 105 + (Math.random() < 0.5 ? -50 : 50),
    y: VIEW_H - 52,
    vx: (Math.random() - 0.5) * 40, vy: 190 + Math.random() * 120,
    life: 0.32, colour: Math.random() < 0.5 ? "#f6a83c" : "#7ef0d4",
    size: 4 + Math.random() * 6,
  });
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// ---- phases --------------------------------------------------------------

function startCountdown() {
  resetRace();
  state.phase = "countdown";
  state.countdown = 3.4;
  state.lastCount = 4;
}

function update(dt) {
  state.time += dt;
  if (input.anyPressed) audio.unlock();
  if (input.mutePressed) say(audio.toggleMute() ? "🔇 MUTED" : "🔊 SOUND ON", 1.2);

  if (state.phase === "menu") {
    // Slow parade lap behind the title.
    state.player.z = wrapZ(state.player.z + 2400 * dt);
    state.player.speed = 2400;
    state.skyShift += dt * 0.6;
    audio.music(dt, true);
    audio.engine(0, false, false);
    if (input.confirmPressed || input.itemPressed) startCountdown();
  } else if (state.phase === "countdown") {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown - 0.4);
    if (count !== state.lastCount && count >= 0) {
      state.lastCount = count;
      audio.beep(count === 0);
    }
    if (state.countdown <= 0.4) {
      state.phase = "race";
      state.raceTime = 0;
      if (input.throttleOn()) {
        state.player.boostTime = 1.5;
        say("🚀 ROCKET START!", 2);
        audio.boost();
      } else {
        say("GO!", 1.2);
      }
    }
    audio.engine(input.throttleOn() ? 0.35 : 0.08, false, true);
  } else if (state.phase === "race") {
    if (input.pausePressed) state.paused = !state.paused;
    if (input.restartPressed) { startCountdown(); return; }
    if (!state.paused) {
      state.raceTime += dt;
      if (input.itemPressed) useItem(state.player);
      updatePlayer(dt);
      for (const r of state.racers) if (!r.isPlayer) updateRival(r, dt);
      bumpRivals();
      updateHazards(dt);
      rankRacers(state.racers, track.length);
      const seg = segmentAt(track, state.player.z);
      state.skyShift += seg.curve * (state.player.speed / MAX_SPEED) * dt * 2.4;
      audio.engine(state.player.speed / BOOST_SPEED, state.player.drifting, true);
      if (state.finishDelay > 0) {
        state.finishDelay -= dt;
        if (state.finishDelay <= 0) state.phase = "results";
      }
    }
  } else if (state.phase === "results") {
    audio.music(dt, true);
    audio.engine(0, false, false);
    if (input.confirmPressed || input.restartPressed) startCountdown();
  }

  updateParticles(dt);
  input.clearPulses();
}

function draw() {
  drawScene(ctx, {
    track, player: state.player, racers: state.racers,
    hazards: state.hazards, time: state.time,
    skyShift: state.skyShift, particles: state.particles,
  });
  if (state.phase === "menu") {
    drawMenu(ctx, state);
  } else {
    drawHud(ctx, {
      player: state.player, racers: state.racers, raceTime: state.raceTime,
      lapTime: state.player.crossedStart ? state.raceTime - state.lapStart : 0,
      bestLap: state.bestLap, totalLaps: TOTAL_LAPS,
      minimap, track, message: state.message, time: state.time,
    });
    if (state.phase === "countdown") {
      drawCountdown(ctx, Math.max(0, Math.ceil(state.countdown - 0.4)));
    }
    if (state.paused && state.phase === "race") drawPause(ctx);
    if (state.phase === "results") drawResults(ctx, state);
  }
}

// ---- deterministic screenshot staging ------------------------------------

function stageShot(kind) {
  resetRace();
  state.time = 12.3;
  const p = state.player;
  const rivals = state.racers.filter((r) => !r.isPlayer);

  const placeRivals = (baseZ, gaps) => {
    rivals.forEach((r, i) => {
      r.z = wrapZ(baseZ + gaps[i % gaps.length]);
      r.x = [-0.45, 0.4, -0.15, 0.62, -0.66, 0.12, -0.3][i];
      r.lap = p.lap;
      r.crossedStart = true;
      r.speed = MAX_SPEED * r.spec.pace;
    });
  };

  if (kind === "grid") {
    state.phase = "countdown";
    state.countdown = 3.4;
    p.z = wrapZ(track.length - 3600);
    rivals.forEach((r, i) => {
      r.z = wrapZ(track.length - 1100 - Math.floor(i / 2) * 560);
      r.x = i % 2 === 0 ? -0.42 : 0.42;
    });
    p.x = 0.42;
  } else if (kind === "race") {
    state.phase = "race";
    p.lap = 2; p.crossedStart = true;
    p.z = track.length * 0.4;
    p.x = -0.45; p.speed = BOOST_SPEED * 0.92;
    p.boostTime = 1.2; p.item = "espresso"; p.steerVis = 0.35;
    state.raceTime = 47.6; state.lapStart = 24.1; state.bestLap = 23.8;
    placeRivals(p.z, [1500, 2600, 4200, 6500, -1800, 9800, -3400]);
    say("⚡ BOOST PAD!", 99);
    for (let i = 0; i < 26; i++) spawnFlame(p);
  } else if (kind === "item") {
    state.phase = "race";
    p.lap = 3; p.crossedStart = true;
    p.z = track.length * 0.64;
    p.x = 0.1; p.speed = MAX_SPEED * 0.94;
    p.shieldTime = 9; p.item = "bean"; p.steerVis = -0.3; p.drifting = true; p.drift = 0.72;
    state.raceTime = 71.2; state.lapStart = 47.9; state.bestLap = 23.4;
    placeRivals(p.z, [1900, 3300, 5600, -2200, 8200, -4600, 12000]);
    launchBean(state.hazards, p, track.length);
    state.hazards.beans[0].z = wrapZ(p.z + 1250);
    state.hazards.beans[0].x = 0.05;
    dropSlick(state.hazards, rivals[1]);
    state.hazards.slicks[0].z = wrapZ(p.z + 5200);
    say("🏁 FINAL LAP!", 99);
    for (let i = 0; i < 20; i++) spawnSmoke(p);
  } else if (kind === "finish") {
    state.phase = "results";
    p.lap = TOTAL_LAPS + 1; p.crossedStart = true;
    p.z = track.length * 0.03;
    p.x = 0; p.speed = MAX_SPEED * 0.8; p.boostTime = 0.8;
    state.raceTime = 72.4; state.lapStart = 48.9; state.bestLap = 23.4;
    placeRivals(p.z, [2600, 4800, 7600, -1600, 11000, -3800, 15000]);
    p.finished = true; p.finishTime = 72.4;
    rivals.forEach((r, i) => {
      r.finished = true;
      r.finishTime = 72.4 + 1.8 + i * 2.3;
      r.lap = TOTAL_LAPS + 1;
    });
    rankRacers(state.racers, track.length);
    // Player first on the table regardless of projected gaps.
    p.place = 1;
    rivals.forEach((r, i) => { r.place = i + 2; });
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: (i * 149) % VIEW_W, y: (i * 83) % 420,
        vx: 0, vy: 0, life: 9,
        colour: ["#f6c453", "#d94f70", "#2a9d8f", "#3e7cb1", "#fff3d6"][i % 5],
        size: 3 + (i % 4),
      });
    }
  }
  rankRacers(state.racers, track.length);
  if (kind === "finish") {
    p.place = 1;
    rivals.forEach((r, i) => { r.place = i + 2; });
  }
}

// ---- boot ----------------------------------------------------------------

resetRace();
if (state.shot) stageShot(state.shot);

let lastStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  if (!state.shot) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
