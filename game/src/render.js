// Pseudo-3D renderer: projected road segments, vector scenery and
// hand-drawn karts, all on one 1280x720 canvas. No images are loaded;
// every tree, banner and kart is shapes, so screenshots stay crisp.

import { SEG_LEN, ROAD_W, segmentAt, wrapZ } from "./track.js";
import { ITEMS } from "./items.js";

export const W = 1280;
export const H = 720;
const CAMERA_H = 1150;
const CAMERA_DEPTH = 0.84;
const DRAW_DIST = 150;
const PLAYER_Z = CAMERA_H * CAMERA_DEPTH;

const PALETTE = {
  skyTop: "#3d8fd1", skyMid: "#7ec8ee", skyLow: "#d8f3ff",
  sun: "#fff3b0",
  farHill: "#5b8c5a", nearHill: "#3e7048", volcano: "#6d597a",
  grassLight: "#58a447", grassDark: "#4c9440",
  terraceLight: "#7fbf5a", terraceDark: "#6cae4e",
  roadLight: "#6b6f76", roadDark: "#60646b",
  rumbleLight: "#f8f9fa", rumbleDark: "#d90429",
  lane: "#ffe8a3",
  dirt: "#8a5a33",
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  const scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.scale = scale;
  p.screen.x = Math.round(W / 2 + scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - scale * p.camera.y * H / 2);
  p.screen.w = Math.round(scale * ROAD_W * W / 2);
}

function overlap(x1, w1, x2, w2, pct = 1) {
  const half1 = w1 * pct / 2, half2 = w2 * pct / 2;
  return !(x1 + half1 < x2 - half2 || x1 - half1 > x2 + half2);
}
export { overlap };

function drawSky(ctx, skyOffset, hillOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun with a soft halo, upper right.
  const sunX = W * 0.82 - skyOffset * 0.12;
  const halo = ctx.createRadialGradient(sunX, 108, 8, sunX, 108, 150);
  halo.addColorStop(0, "rgba(255,243,176,0.95)");
  halo.addColorStop(0.35, "rgba(255,243,176,0.45)");
  halo.addColorStop(1, "rgba(255,243,176,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, -50, 320, 320);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath(); ctx.arc(sunX, 108, 42, 0, Math.PI * 2); ctx.fill();

  // Drifting clouds.
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 + time * (6 + i * 2) - skyOffset * 0.35) % (W + 320)) - 160;
    const cy = 52 + (i % 3) * 44;
    const s = 0.75 + (i % 4) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 44 * s, cy + 8 * s, 46 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 48 * s, cy + 7 * s, 52 * s, 19 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The volcano on the horizon, smoke curling from the crater.
  const vx = W * 0.30 - hillOffset * 0.5;
  ctx.fillStyle = PALETTE.volcano;
  ctx.beginPath();
  ctx.moveTo(vx - 330, H * 0.52);
  ctx.lineTo(vx - 62, H * 0.20);
  ctx.lineTo(vx + 58, H * 0.20);
  ctx.lineTo(vx + 330, H * 0.52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.moveTo(vx - 62, H * 0.20); ctx.lineTo(vx + 58, H * 0.20);
  ctx.lineTo(vx + 30, H * 0.255); ctx.lineTo(vx - 34, H * 0.255);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 4; i++) {
    const t = (time * 0.14 + i * 0.25) % 1;
    ctx.beginPath();
    ctx.ellipse(vx + t * 90, H * 0.19 - t * 74, 18 + t * 46, 10 + t * 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layered green ridges.
  ridge(ctx, hillOffset * 0.8, H * 0.47, 58, PALETTE.farHill, 0.7);
  ridge(ctx, hillOffset * 1.6, H * 0.525, 44, PALETTE.nearHill, 1.7);
}

function ridge(ctx, offset, baseY, amp, color, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  for (let x = 0; x <= W; x += 32) {
    const y = baseY - Math.abs(Math.sin((x + offset) * 0.004 + phase)) * amp
      - Math.sin((x + offset) * 0.011 + phase * 2) * amp * 0.35;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H * 0.62);
  ctx.closePath(); ctx.fill();
}

function drawSegment(ctx, seg, fogDensity) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const light = seg.color === "light" || seg.color === "start";
  // Grass / terrace bands either side of the road.
  ctx.fillStyle = light ? PALETTE.grassLight : PALETTE.grassDark;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  ctx.fillStyle = light ? PALETTE.terraceLight : PALETTE.terraceDark;
  const terraceW = p1.w * 2.6;
  ctx.fillRect(p1.x - terraceW, p2.y, terraceW - p1.w * 1.18, p1.y - p2.y);
  ctx.fillRect(p1.x + p1.w * 1.18, p2.y, terraceW - p1.w * 1.18, p1.y - p2.y);

  const r1 = p1.w / 7, r2 = p2.w / 7;
  const road = seg.color === "start" ? "#565b63" : (light ? PALETTE.roadLight : PALETTE.roadDark);
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y,
    light ? PALETTE.rumbleLight : PALETTE.rumbleDark);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y,
    light ? PALETTE.rumbleLight : PALETTE.rumbleDark);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);

  if (seg.color === "start") {
    // Chequered start line across the asphalt.
    const cells = 10;
    for (let i = 0; i < cells; i++) {
      const x1 = p1.x - p1.w + (2 * p1.w * i) / cells;
      const x2 = p1.x - p1.w + (2 * p1.w * (i + 1)) / cells;
      const x3 = p2.x - p2.w + (2 * p2.w * (i + 1)) / cells;
      const x4 = p2.x - p2.w + (2 * p2.w * i) / cells;
      polygon(ctx, x1, p1.y, x2, p1.y, x3, p2.y, x4, p2.y, i % 2 ? "#111" : "#fff");
    }
  } else if (light) {
    const lw1 = p1.w / 36, lw2 = p2.w / 36;
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(ctx,
        p1.x + p1.w * laneX - lw1, p1.y, p1.x + p1.w * laneX + lw1, p1.y,
        p2.x + p2.w * laneX + lw2, p2.y, p2.x + p2.w * laneX - lw2, p2.y, PALETTE.lane);
    }
  }

  // Boost pad chevrons glowing on the asphalt.
  if (seg.boostPad !== null) {
    const cx1 = p1.x + p1.w * seg.boostPad, cx2 = p2.x + p2.w * seg.boostPad;
    const w1 = p1.w * 0.34, w2 = p2.w * 0.34;
    polygon(ctx, cx1 - w1, p1.y, cx1 + w1, p1.y, cx2 + w2, p2.y, cx2 - w2, p2.y, "rgba(46,196,182,0.85)");
    polygon(ctx, cx1 - w1 * 0.55, p1.y, cx1 + w1 * 0.55, p1.y, cx2 + w2 * 0.55, p2.y, cx2 - w2 * 0.55, p2.y, "rgba(255,255,255,0.85)");
  }

  if (fogDensity > 0.02) {
    ctx.fillStyle = `rgba(216,243,255,${Math.min(0.85, fogDensity)})`;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  }
}

// ---- roadside scenery, drawn as flat vector sprites ------------------

function drawCoffeeTree(ctx, x, y, s) {
  ctx.fillStyle = "#5a3a1a";
  ctx.fillRect(x - 3 * s, y - 46 * s, 6 * s, 46 * s);
  const blobs = [[0, -78, 40], [-30, -58, 30], [30, -58, 30], [0, -48, 34]];
  for (const [bx, by, r] of blobs) {
    ctx.fillStyle = "#1e6b34";
    ctx.beginPath(); ctx.arc(x + bx * s, y + by * s, r * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2a8a46";
    ctx.beginPath(); ctx.arc(x + (bx - 8) * s, y + (by - 10) * s, r * 0.62 * s, 0, Math.PI * 2); ctx.fill();
  }
  // Ripe red cherries dotted through the canopy.
  ctx.fillStyle = "#e63946";
  const cherries = [[-22, -84], [14, -96], [30, -64], [-34, -52], [2, -62], [20, -44], [-12, -38]];
  for (const [cx, cy] of cherries) {
    ctx.beginPath(); ctx.arc(x + cx * s, y + cy * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBanana(ctx, x, y, s) {
  ctx.strokeStyle = "#7a5c2e";
  ctx.lineWidth = 7 * s;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4 * s, y - 60 * s, x + 2 * s, y - 104 * s); ctx.stroke();
  ctx.fillStyle = "#3fa34d";
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.55;
    const lx = x + Math.cos(a) * 74 * s, ly = y - 104 * s + Math.sin(a) * 44 * s + 16 * s;
    ctx.save();
    ctx.translate(x, y - 104 * s);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, -52 * s, 13 * s, 56 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    void lx; void ly;
  }
  ctx.fillStyle = "#ffd60a";
  ctx.beginPath(); ctx.ellipse(x + 12 * s, y - 78 * s, 9 * s, 20 * s, 0.3, 0, Math.PI * 2); ctx.fill();
}

function drawPine(ctx, x, y, s) {
  ctx.fillStyle = "#4a2c14";
  ctx.fillRect(x - 4 * s, y - 30 * s, 8 * s, 30 * s);
  const tiers = [[64, -26], [50, -74], [36, -118], [20, -156]];
  for (const [w, top] of tiers) {
    ctx.fillStyle = "#14532d";
    ctx.beginPath();
    ctx.moveTo(x - w * s, y + top * s + 52 * s);
    ctx.lineTo(x, y + top * s);
    ctx.lineTo(x + w * s, y + top * s + 52 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawLantern(ctx, x, y, s, time) {
  ctx.fillStyle = "#3b2a18";
  ctx.fillRect(x - 3 * s, y - 96 * s, 6 * s, 96 * s);
  const glow = 0.75 + Math.sin(time * 3 + x) * 0.25;
  const g = ctx.createRadialGradient(x, y - 108 * s, 2, x, y - 108 * s, 44 * s);
  g.addColorStop(0, `rgba(255,190,80,${0.55 * glow})`);
  g.addColorStop(1, "rgba(255,190,80,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - 46 * s, y - 154 * s, 92 * s, 92 * s);
  ctx.fillStyle = "#ff9f1c";
  ctx.beginPath(); ctx.ellipse(x, y - 108 * s, 15 * s, 19 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.ellipse(x, y - 108 * s, 15 * s, 19 * s, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#7c2d12";
  ctx.fillRect(x - 8 * s, y - 130 * s, 16 * s, 6 * s);
}

function drawSignpost(ctx, x, y, s) {
  ctx.fillStyle = "#6b4423";
  ctx.fillRect(x - 4 * s, y - 84 * s, 8 * s, 84 * s);
  ctx.fillStyle = "#8a5a33";
  ctx.beginPath();
  ctx.moveTo(x - 46 * s, y - 104 * s); ctx.lineTo(x + 34 * s, y - 104 * s);
  ctx.lineTo(x + 52 * s, y - 90 * s); ctx.lineTo(x + 34 * s, y - 76 * s);
  ctx.lineTo(x - 46 * s, y - 76 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff3d6";
  ctx.font = `bold ${17 * s}px Trebuchet MS, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("KOPI", x - 2 * s, y - 84 * s);
}

function drawRock(ctx, x, y, s) {
  ctx.fillStyle = "#8d99ae";
  ctx.beginPath();
  ctx.moveTo(x - 42 * s, y); ctx.lineTo(x - 26 * s, y - 34 * s);
  ctx.lineTo(x + 6 * s, y - 48 * s); ctx.lineTo(x + 38 * s, y - 22 * s);
  ctx.lineTo(x + 44 * s, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#aeb8c6";
  ctx.beginPath();
  ctx.moveTo(x - 26 * s, y - 34 * s); ctx.lineTo(x + 6 * s, y - 48 * s);
  ctx.lineTo(x + 12 * s, y - 18 * s); ctx.lineTo(x - 14 * s, y - 12 * s);
  ctx.closePath(); ctx.fill();
}

function drawBanner(ctx, x, y, s) {
  ctx.fillStyle = "#4a2c14";
  ctx.fillRect(x - 4 * s, y - 150 * s, 8 * s, 150 * s);
  const colors = ["#e8641b", "#ffb703", "#2ec4b6", "#ef476f"];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = colors[i];
    const fy = y - (146 - i * 30) * s;
    ctx.beginPath();
    ctx.moveTo(x + 4 * s, fy);
    ctx.lineTo(x + 64 * s, fy + 11 * s);
    ctx.lineTo(x + 4 * s, fy + 24 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawArch(ctx, x, y, s, roadHalfPx) {
  const half = Math.max(roadHalfPx * 1.22, 90 * s);
  const top = y - 235 * s;
  ctx.fillStyle = "#7c2d12";
  ctx.fillRect(x - half - 12 * s, top, 24 * s, y - top);
  ctx.fillRect(x + half - 12 * s, top, 24 * s, y - top);
  ctx.fillStyle = "#9a3412";
  ctx.fillRect(x - half - 22 * s, top - 58 * s, (half + 22 * s) * 2, 62 * s);
  ctx.fillStyle = "#fff3d6";
  ctx.font = `900 ${Math.max(15, 34 * s)}px Trebuchet MS, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("KOPI KART GRAND PRIX", x, top - 16 * s);
  // Pennant string under the beam.
  const colors = ["#e8641b", "#ffb703", "#2ec4b6", "#ef476f", "#fff3d6"];
  for (let i = 0; i <= 12; i++) {
    const px = x - half + (2 * half * i) / 12;
    const sag = Math.sin((i / 12) * Math.PI) * 20 * s;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(px - 13 * s, top + 6 * s + sag);
    ctx.lineTo(px + 13 * s, top + 6 * s + sag);
    ctx.lineTo(px, top + 34 * s + sag);
    ctx.closePath(); ctx.fill();
  }
}

const SPRITE_DRAW = {
  coffeeTree: drawCoffeeTree, banana: drawBanana, pine: drawPine,
  lantern: drawLantern, signpost: drawSignpost, rock: drawRock, banner: drawBanner,
};

// Floating item crate: a spinning golden cube with a coffee bean face.
function drawItemBox(ctx, x, y, s, time, seed) {
  const bob = Math.sin(time * 2.6 + seed) * 7 * s;
  const cy = y - 52 * s + bob;
  const r = 30 * s;
  const squash = 0.72 + Math.abs(Math.sin(time * 2.2 + seed)) * 0.28;
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, r * 2.1);
  glow.addColorStop(0, "rgba(255,209,102,0.65)");
  glow.addColorStop(1, "rgba(255,209,102,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
  ctx.save();
  ctx.translate(x, cy);
  ctx.scale(squash, 1);
  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, "#ffe29a"); grad.addColorStop(0.5, "#ffb703"); grad.addColorStop(1, "#fb8500");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.28);
  ctx.fill();
  ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 4 * s; ctx.stroke();
  // Coffee bean emblem.
  ctx.fillStyle = "#5a2d0c";
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.42, r * 0.58, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffe29a"; ctx.lineWidth = 4.5 * s;
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, -r * 0.42);
  ctx.quadraticCurveTo(r * 0.3, 0, -r * 0.28, r * 0.42);
  ctx.stroke();
  ctx.restore();
}

// ---- karts, seen from behind -----------------------------------------
// A chunky rear view: fat rear tyres, spoiler, seat, helmeted driver,
// exhaust flames under boost and a lean into drifts and steering.

export function drawKart(ctx, kart, x, y, s, time) {
  const { body, trim, helmet } = kart.racer;
  const spinAngle = kart.spin > 0 ? Math.sin((1.15 - kart.spin) * 9) * 0.9 : 0;
  const lean = kart.steerVis * 0.10 + (kart.drift || 0) * 0.16 + spinAngle;
  const bounce = Math.abs(kart.speed) > 400 ? Math.sin(time * 26 + kart.wobble) * 1.6 * s : 0;

  ctx.save();
  ctx.translate(x, y + bounce);
  ctx.rotate(lean);

  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath(); ctx.ellipse(0, 4 * s, 62 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();

  // Boost flames from twin exhausts.
  if (kart.boost > 0 || kart.rocket > 0) {
    const flick = 0.8 + Math.sin(time * 47 + kart.wobble) * 0.35;
    for (const ex of [-26, 26]) {
      const grad = ctx.createLinearGradient(ex * s, -14 * s, ex * s, (34 + 30 * flick) * s);
      grad.addColorStop(0, "#fff3b0"); grad.addColorStop(0.45, "#ff9f1c"); grad.addColorStop(1, "rgba(239,71,111,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo((ex - 9) * s, -14 * s);
      ctx.lineTo((ex + 9) * s, -14 * s);
      ctx.lineTo(ex * s, (40 + 34 * flick) * s);
      ctx.closePath(); ctx.fill();
    }
  }

  // Rear tyres.
  for (const tx of [-52, 52]) {
    ctx.fillStyle = "#15171c";
    ctx.beginPath(); ctx.roundRect((tx - 17) * s, -44 * s, 34 * s, 46 * s, 10 * s); ctx.fill();
    ctx.fillStyle = "#2b2f36";
    ctx.beginPath(); ctx.roundRect((tx - 11) * s, -38 * s, 22 * s, 34 * s, 8 * s); ctx.fill();
    ctx.fillStyle = "#c8ccd4";
    ctx.beginPath(); ctx.arc(tx * s, -21 * s, 8.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(tx * s, -21 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
  }

  // Chassis and rear bodywork.
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-56 * s, -52 * s, 112 * s, 34 * s, 13 * s); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-56 * s, -52 * s, 112 * s, 11 * s, 6 * s); ctx.fill();
  // Number plate.
  ctx.fillStyle = "#fffdf5";
  ctx.beginPath(); ctx.roundRect(-19 * s, -42 * s, 38 * s, 24 * s, 5 * s); ctx.fill();
  ctx.fillStyle = "#22252b";
  ctx.font = `900 ${19 * s}px Trebuchet MS, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(String(kart.place || ""), 0, -24 * s);

  // Side pods.
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-72 * s, -40 * s, 24 * s, 22 * s, 8 * s); ctx.fill();
  ctx.beginPath(); ctx.roundRect(48 * s, -40 * s, 24 * s, 22 * s, 8 * s); ctx.fill();

  // Spoiler on two struts.
  ctx.fillStyle = "#22252b";
  ctx.fillRect(-34 * s, -88 * s, 7 * s, 38 * s);
  ctx.fillRect(27 * s, -88 * s, 7 * s, 38 * s);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-66 * s, -102 * s, 132 * s, 17 * s, 7 * s); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-66 * s, -102 * s, 132 * s, 6 * s, 3 * s); ctx.fill();

  // Seat back and driver torso.
  ctx.fillStyle = "#2b2f36";
  ctx.beginPath(); ctx.roundRect(-27 * s, -86 * s, 54 * s, 42 * s, 12 * s); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-21 * s, -82 * s, 42 * s, 34 * s, 10 * s); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-21 * s, -64 * s, 42 * s, 16 * s, 7 * s); ctx.fill();

  // Arms to the wheel.
  ctx.strokeStyle = body;
  ctx.lineWidth = 11 * s;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-19 * s, -74 * s); ctx.lineTo(-30 * s, -58 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(19 * s, -74 * s); ctx.lineTo(30 * s, -58 * s); ctx.stroke();

  // Helmet with visor stripe and a coffee-bean crest.
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(0, -102 * s, 24 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.ellipse(-8 * s, -112 * s, 9 * s, 6 * s, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-24 * s, -108 * s, 48 * s, 9 * s, 4 * s); ctx.fill();
  ctx.fillStyle = "#5a2d0c";
  ctx.beginPath(); ctx.ellipse(0, -118 * s, 6 * s, 8.5 * s, 0.5, 0, Math.PI * 2); ctx.fill();

  // Shield bubble.
  if (kart.shield > 0) {
    ctx.strokeStyle = "rgba(46,196,182,0.9)";
    ctx.lineWidth = 4 * s;
    ctx.fillStyle = "rgba(46,196,182,0.16)";
    ctx.beginPath(); ctx.ellipse(0, -58 * s, 82 * s, 72 * s, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  // Rocket casing flare.
  if (kart.rocket > 0) {
    ctx.strokeStyle = "rgba(239,71,111,0.85)";
    ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.ellipse(0, -56 * s, 78 * s, 66 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // Name tag for rivals (the player needs none).
  if (!kart.isPlayer && s > 0.34) {
    ctx.font = `700 ${Math.max(11, 15 * s)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = "center";
    const label = kart.racer.name;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = "rgba(20,12,6,0.62)";
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 150 * s, w, 22, 8); ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.fillText(label, x, y - 150 * s + 15);
  }
}

// ---- the world --------------------------------------------------------

export function renderWorld(ctx, state) {
  const { track, player, karts, projectiles, hazards, particles, time } = state;
  const baseSegment = segmentAt(track, player.z);
  const basePct = (wrapZ(track, player.z) % SEG_LEN) / SEG_LEN;
  const playerSegment = segmentAt(track, player.z + PLAYER_Z);
  const playerPct = ((player.z + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = playerSegment.p1.world.y +
    (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPct;

  drawSky(ctx, state.skyOffset, state.hillOffset, time);

  // Bucket karts, projectiles and hazards into their segments.
  for (const seg of track.segments) seg.karts.length = 0;
  for (const kart of karts) {
    if (!kart.isPlayer) segmentAt(track, kart.z).karts.push(kart);
  }

  let maxY = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePct);
  const n = track.segments.length;

  for (let i = 0; i < DRAW_DIST; i++) {
    const seg = track.segments[(baseSegment.index + i) % n];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(i / DRAW_DIST, 2) * 0.9;
    seg.clip = maxY;
    const camZ = wrapZ(track, player.z) - (seg.looped ? track.trackLength : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAMERA_H, camZ);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAMERA_H, camZ);
    x += dx;
    dx += seg.curve;
    seg.p1.world.x = 0; seg.p2.world.x = 0;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      seg.hidden = true;
      continue;
    }
    seg.hidden = false;
    drawSegment(ctx, seg, seg.fog);
    maxY = seg.p1.screen.y;
  }

  // Painter's order back to front for everything standing on the road.
  for (let i = DRAW_DIST - 1; i > 0; i--) {
    const seg = track.segments[(baseSegment.index + i) % n];
    if (seg.hidden) continue;
    const scale = seg.p1.screen.scale;
    const clipH = seg.clip;

    const drawClipped = (fn) => {
      if (clipH < H) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, clipH); ctx.clip();
        fn();
        ctx.restore();
      } else fn();
    };

    for (const sprite of seg.sprites) {
      const sx = seg.p1.screen.x + scale * sprite.offset * ROAD_W * W / 2;
      const sy = seg.p1.screen.y;
      const s = scale * 2500 * sprite.scale;
      if (sprite.kind === "arch") {
        drawClipped(() => drawArch(ctx, seg.p1.screen.x, sy, Math.max(0.2, s), seg.p1.screen.w));
      } else if (SPRITE_DRAW[sprite.kind]) {
        drawClipped(() => SPRITE_DRAW[sprite.kind](ctx, sx, sy, Math.max(0.05, s), time));
      }
    }

    if (seg.itemBox) {
      for (const lane of seg.itemBox.lanes) {
        if (lane.taken > 0) continue;
        const sx = seg.p1.screen.x + scale * lane.offset * ROAD_W * W / 2;
        const s = Math.max(0.05, scale * 1500);
        drawClipped(() => drawItemBox(ctx, sx, seg.p1.screen.y, s, time, seg.index + lane.offset * 7));
      }
    }

    for (const hazard of hazards) {
      if (segmentAt(track, hazard.z) !== seg) continue;
      const sx = seg.p1.screen.x + scale * hazard.x * ROAD_W * W / 2;
      const s = Math.max(0.04, scale * 1600);
      drawClipped(() => {
        ctx.fillStyle = "rgba(42,18,60,0.88)";
        ctx.beginPath(); ctx.ellipse(sx, seg.p1.screen.y, 52 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(150,90,220,0.75)";
        ctx.beginPath(); ctx.ellipse(sx - 14 * s, seg.p1.screen.y - 3 * s, 18 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
      });
    }

    for (const kart of seg.karts) {
      const pct = (wrapZ(track, kart.z) % SEG_LEN) / SEG_LEN;
      const kx = seg.p1.screen.x + scale * kart.x * ROAD_W * W / 2;
      const ky = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * pct;
      const s = Math.max(0.04, scale * 2100);
      drawClipped(() => drawKart(ctx, kart, kx, ky, s, time));
    }

    for (const proj of projectiles) {
      if (segmentAt(track, proj.z) !== seg) continue;
      const sx = seg.p1.screen.x + scale * proj.x * ROAD_W * W / 2;
      const s = Math.max(0.05, scale * 1700);
      drawClipped(() => {
        ctx.save();
        ctx.translate(sx, seg.p1.screen.y - 46 * s);
        ctx.rotate(time * 9);
        ctx.fillStyle = "#5a2d0c";
        ctx.beginPath(); ctx.ellipse(0, 0, 20 * s, 28 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ffe29a"; ctx.lineWidth = 5 * s;
        ctx.beginPath(); ctx.moveTo(-9 * s, -18 * s);
        ctx.quadraticCurveTo(12 * s, 0, -9 * s, 18 * s); ctx.stroke();
        ctx.restore();
      });
    }
  }

  // Particles (drift smoke, boost sparks, confetti) in screen space.
  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The player's own kart, big at the bottom centre.
  const speedRatio = Math.abs(player.speed) / 12000;
  const bobY = H - 26 + Math.sin(time * 22) * speedRatio * 3;
  const swayX = W / 2 - player.steerVis * 26;
  if (state.showPlayerKart !== false) {
    drawKart(ctx, player, swayX, bobY, 1.55, time);
  }

  // Speed streaks at boost pace.
  if (player.boost > 0 || player.rocket > 0) {
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + time * 2;
      const r1 = 300 + (i % 3) * 60, r2 = r1 + 90;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * r2, H / 2 + Math.sin(a) * r2 * 0.62);
      ctx.stroke();
    }
  }
}

export { PLAYER_Z };
