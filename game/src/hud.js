// Heads-up display and full screens: live position, lap counter,
// race clock, speedometer, item slot, minimap, countdown, the menu
// and the results table. Everything is drawn on the game canvas.

import { ITEMS } from "./items.js";
import { VIEW_W, VIEW_H, drawKart } from "./render.js";

const INK = "#fff7e8";
const PANEL = "rgba(32,18,8,0.72)";
const GOLD = "#f6c453";

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(246,196,83,0.55)";
  ctx.lineWidth = 2; ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = "left", weight = "bold") {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(20,10,4,0.65)";
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return "--:--.-";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

const PLACE_SUFFIX = ["st", "nd", "rd", "th", "th", "th", "th", "th"];

export function drawHud(ctx, state) {
  const { player, racers, raceTime, lapTime, bestLap, totalLaps, minimap, track, message } = state;

  // Position, top-left, big and proud.
  panel(ctx, 22, 20, 172, 104);
  text(ctx, `${player.place}`, 44, 66, 62, GOLD);
  text(ctx, PLACE_SUFFIX[player.place - 1] || "th", 44 + (player.place > 9 ? 74 : 42), 84, 30, GOLD);
  text(ctx, `of ${racers.length}`, 46, 108, 17, "#e8cf9f", "left", "normal");

  // Lap + clocks, top-centre.
  panel(ctx, VIEW_W / 2 - 190, 20, 380, 76);
  text(ctx, `LAP ${Math.min(player.lap, totalLaps)} / ${totalLaps}`, VIEW_W / 2, 44, 30, INK, "center");
  text(ctx, `TIME ${formatTime(raceTime)}   LAP ${formatTime(lapTime)}   BEST ${formatTime(bestLap)}`,
    VIEW_W / 2, 76, 16, "#e8cf9f", "center", "normal");

  // Item slot, top-right.
  panel(ctx, VIEW_W - 196, 20, 174, 104);
  text(ctx, "ITEM", VIEW_W - 109, 40, 15, "#e8cf9f", "center");
  if (player.roulette > 0) {
    const keys = Object.keys(ITEMS);
    const flashing = ITEMS[keys[Math.floor(state.time * 14) % keys.length]];
    text(ctx, flashing.glyph, VIEW_W - 109, 76, 38, flashing.colour === "#3b2314" ? GOLD : flashing.colour, "center");
  } else if (player.item) {
    const item = ITEMS[player.item];
    text(ctx, item.glyph, VIEW_W - 109, 70, 36, item.colour === "#3b2314" ? GOLD : item.colour, "center");
    text(ctx, item.label, VIEW_W - 109, 104, 15, INK, "center");
  } else {
    text(ctx, "—", VIEW_W - 109, 74, 34, "rgba(255,247,232,0.4)", "center");
    text(ctx, "hit a crate", VIEW_W - 109, 104, 14, "#e8cf9f", "center", "normal");
  }
  if (player.shieldTime > 0) {
    text(ctx, "🛡 SHIELD UP", VIEW_W - 109, 142, 16, "#8fe3ae", "center");
  }

  // Speedometer + drift charge, bottom-right.
  const kmh = Math.round(Math.abs(player.speed) / 62);
  panel(ctx, VIEW_W - 238, VIEW_H - 138, 216, 116);
  text(ctx, `${kmh}`, VIEW_W - 196, VIEW_H - 92, 54, player.boostTime > 0 ? "#7ef0d4" : INK);
  text(ctx, "km/h", VIEW_W - 108, VIEW_H - 76, 18, "#e8cf9f");
  // Drift bar fills gold, then cyan when the super-turbo is ready.
  ctx.fillStyle = "rgba(255,247,232,0.18)";
  ctx.fillRect(VIEW_W - 216, VIEW_H - 48, 172, 12);
  const charge = Math.min(1, player.drift);
  ctx.fillStyle = charge >= 1 ? "#54e0ff" : charge > 0.55 ? GOLD : "#e07b39";
  ctx.fillRect(VIEW_W - 216, VIEW_H - 48, 172 * charge, 12);
  text(ctx, player.drifting ? "DRIFT!" : "drift charge", VIEW_W - 216, VIEW_H - 60, 13, "#e8cf9f", "left", "normal");

  // Minimap, bottom-left.
  const mapX = 22, mapY = VIEW_H - 196, mapW = 196, mapH = 174;
  panel(ctx, mapX, mapY, mapW, mapH);
  text(ctx, "HIGHLAND LOOP", mapX + mapW / 2, mapY + 18, 13, "#e8cf9f", "center");
  ctx.strokeStyle = "rgba(255,247,232,0.85)";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  minimap.forEach((p, i) => {
    const px = mapX + 16 + p.x * (mapW - 32);
    const py = mapY + 34 + p.y * (mapH - 50);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  for (const r of racers) {
    const frac = ((r.z % track.length) + track.length) % track.length / track.length;
    const p = minimap[Math.floor(frac * minimap.length) % minimap.length];
    const px = mapX + 16 + p.x * (mapW - 32);
    const py = mapY + 34 + p.y * (mapH - 50);
    ctx.fillStyle = r.isPlayer ? GOLD : r.spec.body;
    ctx.strokeStyle = "#201208";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, r.isPlayer ? 6 : 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Standings strip, left under the position panel.
  const order = [...racers].sort((a, b) => a.place - b.place);
  panel(ctx, 22, 136, 172, 30 + order.length * 21);
  order.forEach((r, i) => {
    const y = 156 + i * 21;
    ctx.fillStyle = r.spec.body;
    ctx.fillRect(36, y - 6, 12, 12);
    text(ctx, `${i + 1}. ${r.name}`, 56, y, 15, r.isPlayer ? GOLD : INK);
  });

  if (message && message.until > state.time) {
    const alpha = Math.min(1, (message.until - state.time) / 0.4);
    ctx.globalAlpha = alpha;
    text(ctx, message.text, VIEW_W / 2, 168, 44, GOLD, "center");
    ctx.globalAlpha = 1;
  }
}

export function drawCountdown(ctx, count) {
  // count: 3..1 numbers, 0 = GO
  const label = count > 0 ? String(count) : "GO!";
  ctx.save();
  ctx.font = `900 ${count > 0 ? 170 : 150}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(20,10,4,0.55)";
  ctx.fillText(label, VIEW_W / 2 + 5, VIEW_H * 0.42 + 5);
  ctx.fillStyle = count > 0 ? GOLD : "#7ef0a0";
  ctx.fillText(label, VIEW_W / 2, VIEW_H * 0.42);
  ctx.restore();
}

export function drawMenu(ctx, state) {
  ctx.fillStyle = "rgba(24,12,4,0.42)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  text(ctx, "☕ KOPI KART ☕", VIEW_W / 2, 128, 84, GOLD, "center", "900");
  text(ctx, "G R A N D   P R I X", VIEW_W / 2, 188, 40, INK, "center", "900");
  text(ctx, "Eight karts · three laps of the Highland Loop · winner takes the cup",
    VIEW_W / 2, 234, 21, "#f3e2bb", "center", "normal");

  // The whole grid, posing.
  state.racers.forEach((r, i) => {
    const x = 190 + i * 128;
    const bobY = 452 + Math.sin(state.time * 2.4 + i * 1.3) * 5;
    drawKart(ctx, x, bobY, 118, r.spec, { steer: Math.sin(state.time + i) * 0.4, nameTag: r.name });
  });

  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  text(ctx, "Press ENTER or click to race", VIEW_W / 2, 548, 34, "#7ef0a0", "center");
  ctx.globalAlpha = 1;

  panel(ctx, VIEW_W / 2 - 430, 588, 860, 104);
  text(ctx, "Drive  WASD / arrows / hold mouse      Drift  hold Shift in corners, release for turbo",
    VIEW_W / 2, 618, 19, INK, "center", "normal");
  text(ctx, "Item  Space / E / click      Hold throttle on GO for a rocket start      P pause · M mute",
    VIEW_W / 2, 652, 19, INK, "center", "normal");
}

export function drawPause(ctx) {
  ctx.fillStyle = "rgba(24,12,4,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, "PAUSED", VIEW_W / 2, VIEW_H / 2 - 40, 72, GOLD, "center", "900");
  text(ctx, "P to resume · R to restart · M to mute", VIEW_W / 2, VIEW_H / 2 + 26, 24, INK, "center", "normal");
}

export function drawResults(ctx, state) {
  ctx.fillStyle = "rgba(24,12,4,0.5)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const order = [...state.racers].sort((a, b) => a.place - b.place);
  const playerPlace = state.player.place;
  const headline = playerPlace === 1 ? "🏆 YOU WIN THE CUP!"
    : playerPlace <= 3 ? `PODIUM FINISH — ${playerPlace}${PLACE_SUFFIX[playerPlace - 1]}!`
    : `FINISHED ${playerPlace}${PLACE_SUFFIX[playerPlace - 1]}`;
  text(ctx, headline, VIEW_W / 2, 104, 58, GOLD, "center", "900");
  text(ctx, `Your time ${formatTime(state.raceTime)} · best lap ${formatTime(state.bestLap)}`,
    VIEW_W / 2, 152, 22, "#f3e2bb", "center", "normal");

  panel(ctx, VIEW_W / 2 - 300, 186, 600, 64 + order.length * 44);
  order.forEach((r, i) => {
    const y = 228 + i * 44;
    if (r.isPlayer) {
      ctx.fillStyle = "rgba(246,196,83,0.22)";
      ctx.fillRect(VIEW_W / 2 - 282, y - 20, 564, 40);
    }
    text(ctx, `${i + 1}`, VIEW_W / 2 - 252, y, 26, i === 0 ? GOLD : INK);
    ctx.fillStyle = r.spec.body;
    ctx.fillRect(VIEW_W / 2 - 214, y - 11, 26, 22);
    text(ctx, r.name, VIEW_W / 2 - 172, y, 24, r.isPlayer ? GOLD : INK);
    const gap = r.finished
      ? (i === 0 ? formatTime(r.finishTime) : `+${(r.finishTime - order[0].finishTime).toFixed(1)}s`)
      : "racing…";
    text(ctx, gap, VIEW_W / 2 + 252, y, 21, "#e8cf9f", "right", "normal");
  });

  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  text(ctx, "Press ENTER or R to race again", VIEW_W / 2, 640, 28, "#7ef0a0", "center");
  ctx.globalAlpha = 1;
}
