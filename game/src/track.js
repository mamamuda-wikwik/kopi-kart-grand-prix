// The Highland Loop: a closed pseudo-3D circuit through coffee country.
// The track is a ring of short road segments. Each segment knows its
// curve, its height at both ends, what grows beside it, and whether it
// carries item crates or a boost pad — one source of truth shared by
// the renderer and the race logic.

export const SEG_LEN = 200; // world units per segment
export const ROAD_W = 2050; // half-width of the asphalt
export const RUMBLE_EVERY = 3; // segments per red/white rumble band

// Tiny deterministic generator so scenery is identical on every load
// (and in every screenshot) without storing a giant table.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// [enter, hold, leave, curve, climb] — eased in/out like a real circuit
// designer would lay out corners and hills.
const LAYOUT = [
  [26, 26, 26, 0, 0], // start straight under the arch
  [30, 30, 30, 1.6, 14], // gentle right, climbing past the terraces
  [24, 24, 24, 0, -10], // breather straight, dropping
  [34, 34, 34, -2.6, 6], // long left sweeper
  [22, 22, 22, 0, 22], // steep climb to the ridge
  [28, 28, 28, 3.4, -4], // tight right hairpin-ish bend
  [26, 26, 26, -1.2, -18], // falling left
  [20, 20, 20, 0, 0], // village straight, crates here
  [36, 36, 36, 2.2, 10], // fast right through the plantation
  [24, 24, 24, -3.8, 0], // hardest left on the loop
  [28, 28, 28, 0, -14], // downhill run
  [30, 30, 30, 1.1, 4], // last kink back to the arch
];

const SCENERY = ["coffee", "coffee", "banana", "pine", "sign", "hut", "rock", "lamp"];

export function buildTrack() {
  const segments = [];
  const rand = seededRandom(20261223);
  let height = 0;

  const pushSegment = (curve, y) => {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      band: Math.floor(n / RUMBLE_EVERY) % 2,
      p1: { world: { x: 0, y: height, z: n * SEG_LEN }, cam: {}, scr: {} },
      p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, cam: {}, scr: {} },
      sprites: [],
      crates: [],
      pads: [],
      arch: false,
      startLine: false,
      fog: 0,
      clip: 0,
      looped: false,
    });
    height = y;
  };

  const addRoad = (enter, hold, leave, curve, climb) => {
    const startY = height;
    const endY = startY + climb * SEG_LEN * 0.55;
    const total = enter + hold + leave;
    for (let i = 0; i < enter; i++) {
      const t = i / enter;
      pushSegment(curve * t * t, startY + (endY - startY) * (i / total));
    }
    for (let i = 0; i < hold; i++) {
      pushSegment(curve, startY + (endY - startY) * ((enter + i) / total));
    }
    for (let i = 0; i < leave; i++) {
      const t = 1 - i / leave;
      pushSegment(curve * t * t, startY + (endY - startY) * ((enter + hold + i) / total));
    }
  };

  for (const [enter, hold, leave, curve, climb] of LAYOUT) {
    addRoad(enter, hold, leave, curve, climb);
  }

  // Close the loop vertically: ease the last stretch back to height 0 so
  // the wrap from final segment to first has no cliff.
  const tail = 40;
  for (let i = 0; i < tail; i++) {
    const seg = segments[segments.length - tail + i];
    const t = (i + 1) / tail;
    seg.p2.world.y *= 1 - t * t;
    if (i + 1 < tail) segments[segments.length - tail + i + 1].p1.world.y = seg.p2.world.y;
  }
  segments[segments.length - 1].p2.world.y = 0;

  const count = segments.length;

  // Roadside dressing, denser on straights, sparse in the fast bends.
  for (let i = 0; i < count; i++) {
    const seg = segments[i];
    if (i < 8) continue; // keep the grid clear
    const density = Math.abs(seg.curve) > 3 ? 0.45 : 0.8;
    for (const side of [-1, 1]) {
      if (rand() < density) {
        seg.sprites.push({
          kind: SCENERY[Math.floor(rand() * SCENERY.length)],
          offset: side * (1.7 + rand() * 2.6),
          scale: 0.8 + rand() * 0.7,
          variant: Math.floor(rand() * 4),
        });
      }
    }
    if (i % 17 === 0) {
      seg.sprites.push({ kind: "banner", offset: i % 34 === 0 ? -2.1 : 2.1, scale: 1, variant: i % 3 });
    }
  }

  // Item crate rows: five across the road at four points on the lap.
  for (const frac of [0.16, 0.42, 0.66, 0.88]) {
    const seg = segments[Math.floor(count * frac)];
    for (const laneX of [-0.72, -0.36, 0, 0.36, 0.72]) {
      seg.crates.push({ x: laneX, taken: 0, spin: rand() * Math.PI * 2 });
    }
  }

  // Boost pads sit on corner exits where the fast line wants to be.
  for (const frac of [0.09, 0.3, 0.55, 0.78, 0.96]) {
    const seg = segments[Math.floor(count * frac)];
    seg.pads.push({ x: frac < 0.5 ? -0.45 : 0.45 });
    segments[(seg.index + 1) % count].pads.push({ x: frac < 0.5 ? -0.45 : 0.45 });
  }

  segments[2].arch = true;
  segments[3].startLine = true;
  segments[4].startLine = true;

  return { segments, count, length: count * SEG_LEN };
}

export function segmentAt(track, z) {
  const wrapped = ((z % track.length) + track.length) % track.length;
  return track.segments[Math.floor(wrapped / SEG_LEN) % track.count];
}

// A top-down outline for the minimap, integrated from segment curves.
// The loop does not close perfectly in plan view, so the points are
// recentred and scaled into a unit box; it reads as the circuit shape.
export function minimapOutline(track) {
  let heading = -Math.PI / 2;
  let x = 0;
  let y = 0;
  const pts = [];
  for (const seg of track.segments) {
    heading += seg.curve * 0.0105;
    x += Math.cos(heading);
    y += Math.sin(heading);
    pts.push({ x, y });
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  // Stretch each axis to fill the minimap box: the plan-view loop is
  // long and narrow, and a faithful aspect would waste the panel.
  const spanX = (maxX - minX) || 1;
  const spanY = (maxY - minY) || 1;
  return pts.map((p) => ({
    x: 0.06 + 0.88 * ((p.x - minX) / spanX),
    y: 0.06 + 0.88 * ((p.y - minY) / spanY),
  }));
}
