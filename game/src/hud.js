// Heads-up display and screens: lap counter, live position, minimap,
// speedometer, item slot, countdown, menus and the results table.

import { W, H } from "./render.js";
import { ITEMS } from "./items.js";
import { TOTAL_LAPS, wrapZ } from "./track.js";

const FONT = "Trebuchet MS, Segoe UI, sans-serif";

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = "rgba(26,14,6,0.72)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = "rgba(255,214,150,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.stroke();
}

function text(ctx, str, x, y, size, color = "#fff7e8", align = "left", weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function formatTime(sec) {
  if (!sec || sec <= 0) return "--:--.-";
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];

export function drawItemIcon(ctx, itemId, cx, cy, s) {
  const item = ITEMS[itemId];
  if (!item) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = item.color;
  ctx.strokeStyle = item.color;
  if (item.icon === "cup" || item.icon === "cups") {
    const cups = item.icon === "cups" ? [-16, 0, 16] : [0];
    for (const ox of cups) {
      ctx.fillStyle = "#fff7e8";
      ctx.beginPath(); ctx.roundRect(ox - 13, -14, 26, 24, 4); ctx.fill();
      ctx.fillStyle = "#5a2d0c";
      ctx.beginPath(); ctx.ellipse(ox, -12, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fff7e8"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(ox + 16, -3, 7, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ox - 5, -22);
      ctx.quadraticCurveTo(ox - 9, -30, ox - 4, -36); ctx.stroke();
    }
  } else if (item.icon === "shield") {
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(24, -20); ctx.lineTo(24, 4);
    ctx.quadraticCurveTo(24, 24, 0, 34);
    ctx.quadraticCurveTo(-24, 24, -24, 4);
    ctx.lineTo(-24, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#eafffa";
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 12, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (item.icon === "bean") {
    ctx.fillStyle = "#5a2d0c";
    ctx.beginPath(); ctx.ellipse(0, 0, 19, 27, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffe29a"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-9, -18); ctx.quadraticCurveTo(12, 0, -9, 18); ctx.stroke();
  } else if (item.icon === "slick") {
    ctx.fillStyle = "#3b1454";
    ctx.beginPath(); ctx.ellipse(0, 10, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7b2d8b";
    ctx.beginPath(); ctx.ellipse(-9, 5, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c77dff";
    ctx.beginPath(); ctx.arc(12, -12, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-4, -20, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (item.icon === "rocket") {
    ctx.rotate(0.6);
    ctx.fillStyle = "#f8f9fa";
    ctx.beginPath(); ctx.ellipse(0, -4, 15, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.moveTo(-15, 12); ctx.lineTo(-30, 32); ctx.lineTo(-8, 26); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(15, 12); ctx.lineTo(30, 32); ctx.lineTo(8, 26); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -14, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff9f1c";
    ctx.beginPath(); ctx.moveTo(-8, 26); ctx.lineTo(0, 44); ctx.lineTo(8, 26); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const { track, karts, player } = state;
  const bx = W - 216, by = 108, bw = 188, bh = 168;
  panel(ctx, bx, by, bw, bh);
  text(ctx, "HIGHLAND LOOP", bx + bw / 2, by + 24, 14, "#ffd696", "center");
  const { minX, maxX, minY, maxY } = track.bounds;
  const sx = (bw - 34) / Math.max(1, maxX - minX);
  const sy = (bh - 52) / Math.max(1, maxY - minY);
  const s = Math.min(sx, sy);
  const ox = bx + bw / 2 - ((minX + maxX) / 2) * s;
  const oy = by + bh / 2 + 12 - ((minY + maxY) / 2) * s;
  ctx.strokeStyle = "rgba(255,247,232,0.9)";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  track.outline.forEach((p, i) => {
    const x = ox + p.x * s, y = oy + p.y * s;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  // Start tick.
  const start = track.outline[2];
  ctx.fillStyle = "#111";
  ctx.fillRect(ox + start.x * s - 5, oy + start.y * s - 5, 10, 10);
  ctx.fillStyle = "#fff";
  ctx.fillRect(ox + start.x * s - 5, oy + start.y * s - 5, 5, 5);
  ctx.fillRect(ox + start.x * s, oy + start.y * s, 5, 5);
  for (const kart of karts) {
    const idx = Math.floor(wrapZ(track, kart.z) / track.trackLength * track.outline.length) % track.outline.length;
    const p = track.outline[idx];
    const x = ox + p.x * s, y = oy + p.y * s;
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart === player ? "#fff" : "rgba(0,0,0,0.5)";
    ctx.lineWidth = kart === player ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(x, y, kart === player ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawSpeedometer(ctx, state) {
  const { player } = state;
  const cx = W - 118, cy = H - 104, r = 78;
  panel(ctx, cx - r - 14, cy - r - 14, (r + 14) * 2, (r + 14) * 2, 22);
  const ratio = Math.min(1.15, Math.abs(player.speed) / 12000);
  ctx.lineWidth = 13;
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath(); ctx.arc(cx, cy, r - 12, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
  ctx.strokeStyle = player.boost > 0 || player.rocket > 0 ? "#ef476f" : "#ffb703";
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, ratio));
  ctx.stroke();
  const kmh = Math.round(Math.abs(player.speed) / 12000 * 132);
  text(ctx, String(kmh), cx, cy + 16, 52, "#fff7e8", "center", 900);
  text(ctx, "km/h", cx, cy + 42, 17, "#ffd696", "center");
  if (player.drift !== 0) {
    const charge = Math.min(1, player.driftCharge / 0.9);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.beginPath(); ctx.roundRect(cx - 52, cy + 58, 104, 10, 5); ctx.fill();
    ctx.fillStyle = charge >= 1 ? "#ef476f" : "#2ec4b6";
    ctx.beginPath(); ctx.roundRect(cx - 52, cy + 58, 104 * charge, 10, 5); ctx.fill();
    text(ctx, "DRIFT", cx, cy + 84, 12, "#fff7e8", "center");
  }
}

export function drawHud(ctx, state) {
  const { player, raceTime, ticker, tickerAge } = state;
  // Lap counter, top left, big enough to read at thumbnail size.
  panel(ctx, 24, 22, 252, 104);
  text(ctx, "LAP", 44, 58, 22, "#ffd696");
  const lapShown = Math.min(TOTAL_LAPS, player.lap + 1);
  text(ctx, `${lapShown} / ${TOTAL_LAPS}`, 44, 112, 54, "#fff7e8", "left", 900);
  text(ctx, formatTime(raceTime), 262, 58, 24, "#fff7e8", "right");
  if (player.bestLapTime > 0) text(ctx, `BEST ${formatTime(player.bestLapTime)}`, 262, 88, 16, "#a7e8bd", "right");

  // Live position, top centre.
  panel(ctx, W / 2 - 108, 22, 216, 104);
  text(ctx, "POSITION", W / 2, 56, 19, "#ffd696", "center");
  text(ctx, ORDINAL[player.place - 1] || `${player.place}`, W / 2, 114, 56, "#ffb703", "center", 900);

  // Item slot, top right above the minimap.
  panel(ctx, W - 252, 22, 224, 74);
  if (player.itemTimer > 0) {
    const ids = Object.keys(ITEMS);
    const flash = ids[Math.floor(state.time * 14) % ids.length];
    drawItemIcon(ctx, flash, W - 198, 59, 0.78);
    text(ctx, "ROLLING…", W - 152, 68, 19, "#ffd696");
  } else if (player.item) {
    drawItemIcon(ctx, player.item, W - 198, 59, 0.85);
    const label = ITEMS[player.item].label;
    text(ctx, label, W - 152, 56, label.length > 12 ? 16 : 18, "#fff7e8");
    text(ctx, player.item === "triple" ? `x${(player.tripleLeft || 0) + 1} · SPACE` : "SPACE / CLICK", W - 152, 80, 14, "#ffd696");
  } else {
    ctx.strokeStyle = "rgba(255,214,150,0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(W - 224, 34, 52, 52, 10); ctx.stroke();
    text(ctx, "?", W - 198, 74, 36, "rgba(255,214,150,0.7)", "center", 900);
    text(ctx, "ITEM BOX", W - 152, 56, 19, "#fff7e8");
    text(ctx, "hit a gold crate", W - 152, 80, 14, "#ffd696");
  }

  drawMinimap(ctx, state);
  drawSpeedometer(ctx, state);

  // Event ticker under the position panel.
  if (ticker && tickerAge < 2.4) {
    const alpha = tickerAge < 0.15 ? tickerAge / 0.15 : Math.max(0, 1 - (tickerAge - 1.7) / 0.7);
    ctx.save();
    ctx.globalAlpha = alpha;
    panel(ctx, W / 2 - 190, 140, 380, 46, 23);
    text(ctx, ticker, W / 2, 171, 25, "#ffe29a", "center", 900);
    ctx.restore();
  }

  // Final-lap / finish banners.
  if (state.banner && state.bannerAge < 2.6) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerAge * 4) * Math.max(0, 1 - Math.max(0, state.bannerAge - 2) / 0.6);
    text(ctx, state.banner, W / 2, 262, 76, "#fff7e8", "center", 900);
    ctx.restore();
  }
}

// ---- full screens ------------------------------------------------------

export function drawMenu(ctx, state) {
  const { time } = state;
  ctx.fillStyle = "rgba(18,8,3,0.42)";
  ctx.fillRect(0, 0, W, H);

  // Title block with a coffee-bean crest.
  panel(ctx, W / 2 - 430, 64, 860, 208, 26);
  ctx.save();
  ctx.translate(W / 2 - 352, 168);
  ctx.fillStyle = "#5a2d0c";
  ctx.beginPath(); ctx.ellipse(0, 0, 44, 62, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffe29a"; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-20, -42); ctx.quadraticCurveTo(28, 0, -20, 42); ctx.stroke();
  ctx.restore();
  text(ctx, "KOPI KART", W / 2 + 44, 152, 92, "#ffb703", "center", 900);
  text(ctx, "GRAND PRIX", W / 2 + 44, 226, 62, "#fff7e8", "center", 900);
  text(ctx, "8 karts · 3 laps · item crates · drift boosts · one volcano", W / 2, 262, 21, "#ffd696", "center");

  panel(ctx, W / 2 - 430, 296, 860, 238, 22);
  const rows = [
    ["DRIVE", "W / ↑ throttle · S / ↓ brake · A D / ← → steer · hold mouse to steer"],
    ["DRIFT", "Hold SHIFT / X through a corner, release for a mini-turbo"],
    ["ITEMS", "Crates roll espresso, shields, homing beans, slicks, rockets"],
    ["WIN", "Cross the arch first after lap 3 — trailing karts draw stronger items"],
  ];
  rows.forEach(([head, body], i) => {
    const y = 344 + i * 48;
    text(ctx, head, W / 2 - 392, y, 24, "#2ec4b6");
    text(ctx, body, W / 2 - 252, y, 22, "#fff7e8");
  });

  const pulse = 0.72 + Math.sin(time * 4) * 0.28;
  ctx.save();
  ctx.globalAlpha = pulse;
  panel(ctx, W / 2 - 300, 566, 600, 72, 36);
  text(ctx, "PRESS ENTER OR CLICK TO RACE", W / 2, 613, 32, "#ffe29a", "center", 900);
  ctx.restore();
  text(ctx, "P pause · M mute · R restart", W / 2, 678, 18, "rgba(255,240,214,0.8)", "center");
}

export function drawCountdown(ctx, count, frac) {
  const label = count > 0 ? String(count) : "GO!";
  const scale = 1 + (1 - frac) * 0.35;
  ctx.save();
  ctx.translate(W / 2, 300);
  ctx.scale(scale, scale);
  ctx.font = `900 ${count > 0 ? 150 : 132}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.lineWidth = 16;
  ctx.strokeStyle = "rgba(26,14,6,0.85)";
  ctx.strokeText(label, 0, 52);
  ctx.fillStyle = count > 0 ? "#ffb703" : "#2ec4b6";
  ctx.fillText(label, 0, 52);
  ctx.restore();
  if (count > 0) text(ctx, "Hold W for a rocket start…", W / 2, 428, 24, "#fff7e8", "center");
}

export function drawPause(ctx) {
  ctx.fillStyle = "rgba(18,8,3,0.55)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 260, 238, 520, 244, 24);
  text(ctx, "PAUSED", W / 2, 322, 64, "#ffb703", "center", 900);
  text(ctx, "P / ESC — resume", W / 2, 384, 26, "#fff7e8", "center");
  text(ctx, "R — restart race", W / 2, 426, 26, "#fff7e8", "center");
  text(ctx, "M — mute", W / 2, 468, 26, "#fff7e8", "center");
}

export function drawResults(ctx, state) {
  const { standings, player, raceTime } = state;
  ctx.fillStyle = "rgba(18,8,3,0.5)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 380, 52, 760, 560, 26);
  const won = player.place === 1;
  text(ctx, won ? "🏆 YOU WIN THE CUP!" : `FINISHED ${ORDINAL[player.place - 1] || player.place}`,
    W / 2, 126, 54, won ? "#ffb703" : "#fff7e8", "center", 900);
  text(ctx, `Highland Loop · 3 laps · your time ${formatTime(player.finishTime || raceTime)} · best lap ${formatTime(player.bestLapTime)}`,
    W / 2, 164, 20, "#ffd696", "center");

  standings.forEach((kart, i) => {
    const y = 214 + i * 42;
    if (kart === player) {
      ctx.fillStyle = "rgba(255,183,3,0.22)";
      ctx.beginPath(); ctx.roundRect(W / 2 - 340, y - 30, 680, 40, 10); ctx.fill();
    }
    text(ctx, ORDINAL[i], W / 2 - 316, y, 26, i === 0 ? "#ffb703" : "#fff7e8", "left", 900);
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.roundRect(W / 2 - 238, y - 24, 34, 24, 6); ctx.fill();
    ctx.fillStyle = kart.racer.helmet;
    ctx.beginPath(); ctx.arc(W / 2 - 221, y - 28, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, kart.racer.name, W / 2 - 188, y, 26, kart === player ? "#ffe29a" : "#fff7e8");
    text(ctx, kart.finished ? formatTime(kart.finishTime) : "still racing…",
      W / 2 + 316, y, 24, "#ffd696", "right");
  });

  const pulse = 0.72 + Math.sin(state.time * 4) * 0.28;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, "ENTER / CLICK — RACE AGAIN", W / 2, 584, 30, "#ffe29a", "center", 900);
  ctx.restore();
}
