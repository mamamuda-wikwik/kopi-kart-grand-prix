// Pseudo-3D renderer: projected road segments, vector scenery and
// hand-drawn karts on one 1280x720 canvas. No images are loaded —
// every coffee bush, banner and kart is shapes, so the game works
// offline and screenshots stay crisp at any size.

import { SEG_LEN, ROAD_W, segmentAt } from "./track.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;
const CAM_HEIGHT = 1180;
const CAM_DEPTH = 0.84;
const DRAW_SEGMENTS = 150;
const FOG_DENSITY = 4.6;

const COLOURS = {
  grass: ["#5da84c", "#549c43"],
  road: ["#5d5d68", "#575761"],
  rumble: ["#d94f4f", "#f6efe2"],
  lane: "#f8f4e8",
  dirt: ["#8a6a45", "#7d603d"],
};

function project(point, camX, camY, camZ) {
  point.cam.x = point.world.x - camX;
  point.cam.y = point.world.y - camY;
  point.cam.z = point.world.z - camZ;
  point.scr.scale = CAM_DEPTH / Math.max(1, point.cam.z);
  point.scr.x = VIEW_W / 2 + point.scr.scale * point.cam.x * (VIEW_W / 2);
  point.scr.y = VIEW_H / 2 - point.scr.scale * point.cam.y * (VIEW_H / 2);
  point.scr.w = point.scr.scale * ROAD_W * (VIEW_W / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function wrapDelta(delta, length) {
  let d = delta % length;
  if (d < -length / 2) d += length;
  if (d > length / 2) d -= length;
  return d;
}

// ---- backdrop ------------------------------------------------------------

function drawBackdrop(ctx, skyShift, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  sky.addColorStop(0, "#7ec8ee");
  sky.addColorStop(0.55, "#bfe6f7");
  sky.addColorStop(1, "#fdf0d0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sun with a soft halo.
  const sunX = VIEW_W * 0.8 - skyShift * 18;
  const halo = ctx.createRadialGradient(sunX, 96, 8, sunX, 96, 120);
  halo.addColorStop(0, "rgba(255,236,170,0.95)");
  halo.addColorStop(1, "rgba(255,236,170,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 130, -30, 260, 260);
  ctx.fillStyle = "#ffe9a3";
  ctx.beginPath(); ctx.arc(sunX, 96, 34, 0, Math.PI * 2); ctx.fill();

  // Drifting clouds.
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 + time * (4 + i)) % (VIEW_W + 320)) - 160 - skyShift * (10 + i * 3);
    const cy = 44 + (i % 3) * 38;
    const s = 0.7 + (i % 4) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34 * s, cy + 5 * s, 42 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38 * s, cy + 6 * s, 38 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The volcano that watches over the circuit, plus layered ridges.
  const vx = VIEW_W * 0.3 - skyShift * 42;
  ctx.fillStyle = "#7d8aa0";
  ctx.beginPath();
  ctx.moveTo(vx - 330, 372); ctx.lineTo(vx - 62, 150); ctx.lineTo(vx + 62, 150);
  ctx.lineTo(vx + 330, 372); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#93a3ba";
  ctx.beginPath();
  ctx.moveTo(vx - 62, 150); ctx.lineTo(vx + 62, 150); ctx.lineTo(vx + 150, 372);
  ctx.lineTo(vx, 372); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#e8eef5";
  ctx.beginPath();
  ctx.moveTo(vx - 62, 150); ctx.lineTo(vx + 62, 150); ctx.lineTo(vx + 34, 196);
  ctx.lineTo(vx + 8, 178); ctx.lineTo(vx - 18, 198); ctx.lineTo(vx - 40, 180);
  ctx.closePath(); ctx.fill();
  // Smoke puffs from the crater.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 4; i++) {
    const t = (time * 0.14 + i * 0.25) % 1;
    ctx.beginPath();
    ctx.ellipse(vx + t * 46, 138 - t * 58, 15 + t * 30, 9 + t * 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ridge(ctx, 372, 46, "#6f9e63", skyShift * 70);
  ridge(ctx, 386, 34, "#59854f", skyShift * 120);
}

function ridge(ctx, baseY, amp, colour, shift) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= VIEW_W; x += 64) {
    const y = baseY - amp * (0.5 + 0.5 * Math.sin((x + shift) * 0.006)) - amp * 0.3 * Math.sin((x + shift) * 0.017);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, baseY + 60); ctx.lineTo(0, baseY + 60);
  ctx.closePath(); ctx.fill();
}

// ---- scenery sprites -----------------------------------------------------

function drawSprite(ctx, kind, x, y, w, variant) {
  const h = w; // sprites are authored in a square box, anchored bottom-centre
  ctx.save();
  ctx.translate(x, y);
  if (kind === "coffee") {
    ctx.fillStyle = "#5d4028";
    ctx.fillRect(-w * 0.03, -h * 0.34, w * 0.06, h * 0.34);
    const greens = ["#2f7a3d", "#37934a", "#2a6e37", "#41a355"];
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = greens[(variant + i) % greens.length];
      ctx.beginPath();
      ctx.ellipse(((i % 3) - 1) * w * 0.2, -h * (0.42 + Math.floor(i / 3) * 0.2),
        w * 0.27, h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#c0392b"; // ripe cherries
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + variant;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * w * 0.26, -h * 0.5 + Math.sin(a) * h * 0.16, Math.max(1.4, w * 0.022), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === "banana") {
    ctx.fillStyle = "#7a9a3d";
    ctx.fillRect(-w * 0.035, -h * 0.55, w * 0.07, h * 0.55);
    ctx.fillStyle = "#57a047";
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.9 + i * (Math.PI * 0.8 / 5);
      ctx.save();
      ctx.translate(0, -h * 0.55); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(w * 0.3, 0, w * 0.32, h * 0.07, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else if (kind === "pine") {
    ctx.fillStyle = "#5d4028";
    ctx.fillRect(-w * 0.04, -h * 0.22, w * 0.08, h * 0.22);
    ctx.fillStyle = "#27603a";
    for (let i = 0; i < 3; i++) {
      const tw = w * (0.62 - i * 0.16);
      const ty = -h * (0.18 + i * 0.26);
      ctx.beginPath();
      ctx.moveTo(-tw / 2, ty); ctx.lineTo(tw / 2, ty); ctx.lineTo(0, ty - h * 0.4);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === "hut") {
    ctx.fillStyle = "#c9a06c";
    ctx.fillRect(-w * 0.34, -h * 0.42, w * 0.68, h * 0.42);
    ctx.fillStyle = "#8a5a33";
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, -h * 0.42); ctx.lineTo(0, -h * 0.78); ctx.lineTo(w * 0.46, -h * 0.42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#4a2f1a";
    ctx.fillRect(-w * 0.1, -h * 0.3, w * 0.2, h * 0.3);
    ctx.fillStyle = "#ffe9a3";
    ctx.fillRect(w * 0.16, -h * 0.34, w * 0.12, h * 0.12);
  } else if (kind === "sign") {
    ctx.fillStyle = "#6b4a2a";
    ctx.fillRect(-w * 0.025, -h * 0.52, w * 0.05, h * 0.52);
    ctx.fillStyle = ["#d94f70", "#2a9d8f", "#e9c46a", "#3e7cb1"][variant % 4];
    roundRect(ctx, -w * 0.3, -h * 0.78, w * 0.6, h * 0.3, w * 0.05); ctx.fill();
    ctx.fillStyle = "#fff7e8";
    ctx.font = `bold ${Math.max(6, w * 0.13)}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(["KOPI", "GP →", "☕", "LAP"][variant % 4], 0, -h * 0.62);
  } else if (kind === "banner") {
    ctx.fillStyle = "#4a2f1a";
    ctx.fillRect(-w * 0.02, -h * 0.9, w * 0.04, h * 0.9);
    const cols = ["#d94f70", "#f6c453", "#2a9d8f"];
    ctx.fillStyle = cols[variant % 3];
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.9); ctx.lineTo(w * 0.44, -h * 0.8); ctx.lineTo(0, -h * 0.68);
    ctx.closePath(); ctx.fill();
  } else if (kind === "lamp") {
    ctx.fillStyle = "#3c3c46";
    ctx.fillRect(-w * 0.02, -h * 0.85, w * 0.04, h * 0.85);
    ctx.fillStyle = "#ffe9a3";
    ctx.beginPath(); ctx.arc(0, -h * 0.88, w * 0.07, 0, Math.PI * 2); ctx.fill();
  } else { // rock
    ctx.fillStyle = "#8d9299";
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, 0); ctx.lineTo(-w * 0.2, -h * 0.3); ctx.lineTo(w * 0.08, -h * 0.42);
    ctx.lineTo(w * 0.36, -h * 0.16); ctx.lineTo(w * 0.3, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#a7adb5";
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, -h * 0.3); ctx.lineTo(w * 0.08, -h * 0.42); ctx.lineTo(w * 0.12, -h * 0.1);
    ctx.lineTo(-w * 0.08, -h * 0.08); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- karts ---------------------------------------------------------------

export function drawKart(ctx, x, y, w, spec, opts = {}) {
  const h = w * 0.72;
  const lean = (opts.steer || 0) * 0.14;
  const spin = opts.spinTime > 0 ? Math.sin(opts.spinTime * 14) * 0.9 : 0;
  ctx.save();
  ctx.translate(x, y);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(lean + spin);
  if (opts.boost) {
    for (const fx of [-0.2, 0.2]) {
      const flame = ctx.createLinearGradient(0, -h * 0.18, 0, h * 0.34);
      flame.addColorStop(0, "#fff3b0"); flame.addColorStop(0.4, "#f6a83c"); flame.addColorStop(1, "rgba(217,79,79,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(w * fx - w * 0.07, -h * 0.16);
      ctx.lineTo(w * fx + w * 0.07, -h * 0.16);
      ctx.lineTo(w * fx, h * (0.16 + Math.random() * 0.07));
      ctx.closePath(); ctx.fill();
    }
  }
  // Rear wheels.
  ctx.fillStyle = "#22222a";
  for (const wx of [-0.46, 0.46]) {
    roundRect(ctx, w * wx - w * 0.11, -h * 0.34, w * 0.22, h * 0.36, w * 0.06); ctx.fill();
    ctx.fillStyle = "#c8ccd4";
    ctx.beginPath(); ctx.arc(w * wx, -h * 0.16, w * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#22222a";
  }
  // Body shell.
  ctx.fillStyle = spec.body;
  roundRect(ctx, -w * 0.42, -h * 0.52, w * 0.84, h * 0.42, w * 0.13); ctx.fill();
  ctx.fillStyle = spec.trim;
  roundRect(ctx, -w * 0.42, -h * 0.3, w * 0.84, h * 0.1, w * 0.04); ctx.fill();
  // Exhausts.
  ctx.fillStyle = "#9aa0ab";
  for (const ex of [-0.2, 0.2]) ctx.fillRect(w * ex - w * 0.045, -h * 0.2, w * 0.09, h * 0.1);
  // Seat back + driver torso.
  ctx.fillStyle = "#33333e";
  roundRect(ctx, -w * 0.24, -h * 0.78, w * 0.48, h * 0.34, w * 0.1); ctx.fill();
  ctx.fillStyle = spec.trim;
  roundRect(ctx, -w * 0.17, -h * 0.74, w * 0.34, h * 0.3, w * 0.09); ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = spec.trim;
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-w * 0.15, -h * 0.66); ctx.lineTo(-w * 0.27, -h * 0.5);
  ctx.moveTo(w * 0.15, -h * 0.66); ctx.lineTo(w * 0.27, -h * 0.5);
  ctx.stroke();
  // Helmet.
  ctx.fillStyle = spec.helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.86, w * 0.155, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = spec.body;
  ctx.beginPath(); ctx.arc(0, -h * 0.86, w * 0.155, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.ellipse(-w * 0.055, -h * 0.94, w * 0.04, h * 0.038, -0.5, 0, Math.PI * 2); ctx.fill();
  // Spoiler, tucked behind the seat so it never crosses the helmet.
  ctx.fillStyle = spec.body;
  roundRect(ctx, -w * 0.38, -h * 0.6, w * 0.76, h * 0.06, w * 0.03); ctx.fill();
  ctx.fillStyle = "#33333e";
  ctx.fillRect(-w * 0.3, -h * 0.6, w * 0.05, h * 0.12);
  ctx.fillRect(w * 0.25, -h * 0.6, w * 0.05, h * 0.12);

  if (opts.shield) {
    ctx.strokeStyle = "rgba(120,230,160,0.9)";
    ctx.lineWidth = Math.max(2, w * 0.025);
    ctx.fillStyle = "rgba(120,230,160,0.16)";
    ctx.beginPath(); ctx.ellipse(0, -h * 0.48, w * 0.62, h * 0.62, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  if (opts.nameTag && w > 46) {
    ctx.save();
    ctx.font = `bold ${Math.min(17, w * 0.16)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(20,10,4,0.55)";
    const tw = ctx.measureText(opts.nameTag).width + 14;
    roundRect(ctx, x - tw / 2, y - h * 1.32, tw, 22, 8); ctx.fill();
    ctx.fillStyle = "#fff7e8";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.nameTag, x, y - h * 1.32 + 12);
    ctx.restore();
  }
}

// ---- main scene ----------------------------------------------------------

export function drawScene(ctx, state) {
  const { track, player, racers, hazards, time, particles } = state;
  drawBackdrop(ctx, state.skyShift, time);

  const baseSeg = segmentAt(track, player.z);
  const basePct = (player.z % SEG_LEN) / SEG_LEN;
  const playerY = baseSeg.p1.world.y + (baseSeg.p2.world.y - baseSeg.p1.world.y) * basePct;
  const camZ = player.z - 920;
  const camX = player.x * ROAD_W * 0.8;
  const camY = CAM_HEIGHT + playerY;

  let maxY = VIEW_H;
  let xAcc = 0;
  let dxAcc = -(baseSeg.curve * basePct);
  const drawn = [];

  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.count];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_SEGMENTS, 2.2));
    seg.clip = maxY;
    const zOffset = seg.looped ? track.length : 0;

    const p1 = { world: { x: 0, y: seg.p1.world.y, z: seg.p1.world.z + zOffset }, cam: {}, scr: {} };
    const p2 = { world: { x: 0, y: seg.p2.world.y, z: seg.p2.world.z + zOffset }, cam: {}, scr: {} };
    // Reuse segment storage so sprite projection can read it later.
    seg.p1.cam = p1.cam; seg.p1.scr = p1.scr;
    seg.p2.cam = p2.cam; seg.p2.scr = p2.scr;

    project(p1, camX - xAcc, camY, camZ);
    project(p2, camX - xAcc - dxAcc, camY, camZ);
    xAcc += dxAcc;
    dxAcc += seg.curve;

    if (p1.cam.z <= CAM_DEPTH || p2.scr.y >= p1.scr.y || p2.scr.y >= maxY) continue;
    drawn.push(seg);

    const band = seg.band;
    ctx.fillStyle = COLOURS.grass[band];
    ctx.fillRect(0, p2.scr.y, VIEW_W, p1.scr.y - p2.scr.y);
    // Dirt shoulder.
    polygon(ctx,
      p1.scr.x - p1.scr.w * 1.22, p1.scr.y, p1.scr.x + p1.scr.w * 1.22, p1.scr.y,
      p2.scr.x + p2.scr.w * 1.22, p2.scr.y, p2.scr.x - p2.scr.w * 1.22, p2.scr.y,
      COLOURS.dirt[band]);
    // Rumble strips.
    polygon(ctx,
      p1.scr.x - p1.scr.w * 1.1, p1.scr.y, p1.scr.x + p1.scr.w * 1.1, p1.scr.y,
      p2.scr.x + p2.scr.w * 1.1, p2.scr.y, p2.scr.x - p2.scr.w * 1.1, p2.scr.y,
      COLOURS.rumble[band]);
    // Asphalt.
    polygon(ctx,
      p1.scr.x - p1.scr.w, p1.scr.y, p1.scr.x + p1.scr.w, p1.scr.y,
      p2.scr.x + p2.scr.w, p2.scr.y, p2.scr.x - p2.scr.w, p2.scr.y,
      seg.startLine ? "#4c4c55" : COLOURS.road[band]);

    if (seg.startLine) {
      const cells = 8;
      for (let c = 0; c < cells; c++) {
        const fx1 = -1 + (c / cells) * 2;
        const fx2 = -1 + ((c + 1) / cells) * 2;
        polygon(ctx,
          p1.scr.x + p1.scr.w * fx1, p1.scr.y, p1.scr.x + p1.scr.w * fx2, p1.scr.y,
          p2.scr.x + p2.scr.w * fx2, p2.scr.y, p2.scr.x + p2.scr.w * fx1, p2.scr.y,
          (c + seg.index) % 2 ? "#f6efe2" : "#26262e");
      }
    } else if (band === 0) {
      for (const laneX of [-1 / 3, 1 / 3]) {
        const lw1 = p1.scr.w * 0.018, lw2 = p2.scr.w * 0.018;
        polygon(ctx,
          p1.scr.x + p1.scr.w * laneX - lw1, p1.scr.y, p1.scr.x + p1.scr.w * laneX + lw1, p1.scr.y,
          p2.scr.x + p2.scr.w * laneX + lw2, p2.scr.y, p2.scr.x + p2.scr.w * laneX - lw2, p2.scr.y,
          COLOURS.lane);
      }
    }

    // Boost pads: glowing teal chevrons.
    for (const pad of seg.pads) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 7 + seg.index);
      ctx.fillStyle = `rgba(45,212,191,${pulse})`;
      polygon(ctx,
        p1.scr.x + p1.scr.w * (pad.x - 0.2), p1.scr.y,
        p1.scr.x + p1.scr.w * (pad.x + 0.2), p1.scr.y,
        p2.scr.x + p2.scr.w * (pad.x + 0.2), p2.scr.y,
        p2.scr.x + p2.scr.w * (pad.x - 0.2), p2.scr.y,
        ctx.fillStyle);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      const mx = (p1.scr.x + p1.scr.w * pad.x + p2.scr.x + p2.scr.w * pad.x) / 2;
      const my = (p1.scr.y + p2.scr.y) / 2;
      const mw = p1.scr.w * 0.16;
      ctx.beginPath();
      ctx.moveTo(mx - mw, my); ctx.lineTo(mx, my - (p1.scr.y - p2.scr.y) * 0.7);
      ctx.lineTo(mx + mw, my); ctx.lineTo(mx + mw * 0.55, my);
      ctx.lineTo(mx, my - (p1.scr.y - p2.scr.y) * 0.35); ctx.lineTo(mx - mw * 0.55, my);
      ctx.closePath(); ctx.fill();
    }

    maxY = p1.scr.y;
  }

  // Sprites, crates, hazards and rival karts, far to near.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    const scale = seg.p1.scr.scale;
    const clipY = seg.clip;

    const drawClipped = (fn) => {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, VIEW_W, clipY); ctx.clip();
      fn();
      ctx.restore();
    };

    for (const spr of seg.sprites) {
      const sx = seg.p1.scr.x + scale * spr.offset * ROAD_W * (VIEW_W / 2);
      const sw = scale * 1180 * (VIEW_W / 2) * spr.scale;
      if (sw < 3 || sx < -sw || sx > VIEW_W + sw) continue;
      drawClipped(() => drawSprite(ctx, spr.kind, sx, seg.p1.scr.y, sw, spr.variant));
    }

    if (seg.arch) {
      drawClipped(() => drawArch(ctx, seg, time));
    }

    for (const crate of seg.crates) {
      if (crate.taken > 0) continue;
      const cx = seg.p1.scr.x + seg.p1.scr.w * crate.x;
      const size = scale * 330 * (VIEW_W / 2);
      if (size < 4) continue;
      const bob = Math.sin(time * 3.2 + crate.spin) * size * 0.12;
      drawClipped(() => {
        ctx.save();
        ctx.translate(cx, seg.p1.scr.y - size * 0.62 + bob);
        ctx.rotate(Math.sin(time * 2 + crate.spin) * 0.14);
        const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
        grad.addColorStop(0, "#ffe29a"); grad.addColorStop(1, "#f0a832");
        ctx.fillStyle = grad;
        roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16); ctx.fill();
        ctx.strokeStyle = "#a96a12"; ctx.lineWidth = Math.max(1.5, size * 0.05); ctx.stroke();
        ctx.fillStyle = "#7a4a08";
        ctx.font = `bold ${size * 0.62}px sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("?", 0, size * 0.03);
        ctx.restore();
      });
    }
  }

  // Coffee slicks + homing beans (world objects, projected directly).
  for (const slick of hazards.slicks) {
    const dz = wrapDelta(slick.z - player.z, track.length);
    if (dz < 120 || dz > DRAW_SEGMENTS * SEG_LEN) continue;
    const segY = segmentAt(track, slick.z).p1.world.y;
    const pt = { world: { x: slick.x * ROAD_W, y: segY, z: player.z + dz }, cam: {}, scr: {} };
    project(pt, camX, camY, camZ);
    const w = pt.scr.scale * 620 * (VIEW_W / 2);
    ctx.fillStyle = "rgba(43,26,14,0.82)";
    ctx.beginPath(); ctx.ellipse(pt.scr.x, pt.scr.y, w / 2, w * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(150,100,55,0.6)";
    ctx.beginPath(); ctx.ellipse(pt.scr.x - w * 0.14, pt.scr.y - w * 0.03, w * 0.16, w * 0.045, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const bean of hazards.beans) {
    const dz = wrapDelta(bean.z - player.z, track.length);
    if (dz < 60 || dz > DRAW_SEGMENTS * SEG_LEN) continue;
    const segY = segmentAt(track, bean.z).p1.world.y + 260;
    const pt = { world: { x: bean.x * ROAD_W, y: segY, z: player.z + dz }, cam: {}, scr: {} };
    project(pt, camX, camY, camZ);
    const r = Math.max(3, pt.scr.scale * 200 * (VIEW_W / 2));
    ctx.fillStyle = "#5a2d16";
    ctx.beginPath(); ctx.ellipse(pt.scr.x, pt.scr.y, r * 0.8, r, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#2e1608"; ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.beginPath(); ctx.arc(pt.scr.x, pt.scr.y, r * 0.55, -0.7, 1.5); ctx.stroke();
  }

  // Rival karts, farthest first.
  const rivals = racers
    .filter((r) => !r.isPlayer)
    .map((r) => ({ r, dz: wrapDelta(r.z - player.z, track.length) }))
    .filter(({ dz }) => dz > -300 && dz < DRAW_SEGMENTS * SEG_LEN)
    .sort((a, b) => b.dz - a.dz);
  for (const { r, dz } of rivals) {
    const segY = segmentAt(track, r.z).p1.world.y;
    const pt = { world: { x: r.x * ROAD_W, y: segY, z: player.z + Math.max(160, dz) }, cam: {}, scr: {} };
    project(pt, camX, camY, camZ);
    const w = pt.scr.scale * 460 * (VIEW_W / 2);
    if (w < 6) continue;
    drawKart(ctx, pt.scr.x, pt.scr.y, w, r.spec, {
      steer: r.steerVis, spinTime: r.spinTime,
      shield: r.shieldTime > 0, boost: r.boostTime > 0,
      nameTag: dz < 9000 ? r.name : null,
    });
  }

  // The player's own kart, low and proud.
  const bounce = Math.sin(time * 26) * (player.speed > 0 ? 2.2 : 0.7);
  const playerScreenX = VIEW_W / 2 + player.x * 105 + player.steerVis * 16;
  drawKart(ctx, playerScreenX, VIEW_H - 58 + bounce, 252, player.spec, {
    steer: player.steerVis, spinTime: player.spinTime,
    shield: player.shieldTime > 0, boost: player.boostTime > 0,
  });

  // Screen-space particles (drift smoke, boost sparks, confetti).
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Distance fog wash at the horizon.
  const fog = ctx.createLinearGradient(0, VIEW_H * 0.3, 0, VIEW_H * 0.56);
  fog.addColorStop(0, "rgba(205,232,245,0.5)");
  fog.addColorStop(1, "rgba(205,232,245,0)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, VIEW_H * 0.3, VIEW_W, VIEW_H * 0.26);
}

function drawArch(ctx, seg, time) {
  const { x, y, w, scale } = seg.p1.scr;
  const postH = scale * 1750 * (VIEW_W / 2);
  if (postH < 24) return;
  for (const side of [-1, 1]) {
    const px = x + side * w * 1.24;
    ctx.fillStyle = "#7a4a21";
    ctx.fillRect(px - postH * 0.035, y - postH, postH * 0.07, postH);
    ctx.fillStyle = "#f6c453";
    ctx.beginPath(); ctx.arc(px, y - postH, postH * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  const bannerW = w * 2.62;
  const bannerH = postH * 0.24;
  const bx = x - bannerW / 2;
  const by = y - postH - bannerH * 0.32;
  const grad = ctx.createLinearGradient(bx, by, bx, by + bannerH);
  grad.addColorStop(0, "#a33d2a"); grad.addColorStop(1, "#7c2a1c");
  ctx.fillStyle = grad;
  roundRect(ctx, bx, by, bannerW, bannerH, bannerH * 0.18); ctx.fill();
  ctx.strokeStyle = "#f6c453"; ctx.lineWidth = Math.max(2, bannerH * 0.06); ctx.stroke();
  ctx.fillStyle = "#fff3d6";
  ctx.font = `bold ${bannerH * 0.52}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("☕ KOPI KART GRAND PRIX ☕", x, by + bannerH * 0.54);
  // Bunting triangles under the banner.
  const cols = ["#d94f70", "#f6c453", "#2a9d8f", "#3e7cb1"];
  const flags = 14;
  for (let i = 0; i < flags; i++) {
    const fx = bx + (i / flags) * bannerW;
    const sway = Math.sin(time * 3 + i) * bannerH * 0.05;
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath();
    ctx.moveTo(fx, by + bannerH);
    ctx.lineTo(fx + bannerW / flags, by + bannerH);
    ctx.lineTo(fx + bannerW / flags / 2 + sway, by + bannerH * 1.42);
    ctx.closePath(); ctx.fill();
  }
}
