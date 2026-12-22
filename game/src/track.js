// Highland coffee-country circuit: a closed loop of road segments.
// Each segment carries its curve, height, roadside scenery, item boxes
// and boost pads so the renderer and the race logic read one truth.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per red/white rumble band
export const ROAD_W = 2100;          // half-width of the asphalt
export const LANES = 3;
export const TOTAL_LAPS = 3;

const LENGTH = { short: 28, medium: 52, long: 84 };
const CURVE = { easy: 2, medium: 4, hard: 6 };
const HILL = { low: 18, medium: 42, high: 74 };

// The lap, told as a drive: start straight past the drying racks, a
// sweeping right through the coffee terraces, the volcano hairpin, the
// bamboo S-bends, the roastery straight with its shortcut of boost pads,
// then the long climb home to the finish arch.
const COURSE = [
  { n: LENGTH.long,   curve: 0,            hill: 0 },
  { n: LENGTH.medium, curve: CURVE.easy,   hill: HILL.low },
  { n: LENGTH.long,   curve: CURVE.medium, hill: HILL.medium },
  { n: LENGTH.short,  curve: 0,            hill: -HILL.low },
  { n: LENGTH.medium, curve: -CURVE.hard,  hill: HILL.low },
  { n: LENGTH.short,  curve: -CURVE.easy,  hill: 0 },
  { n: LENGTH.long,   curve: 0,            hill: HILL.high },
  { n: LENGTH.medium, curve: CURVE.hard,   hill: -HILL.medium },
  { n: LENGTH.short,  curve: CURVE.easy,   hill: 0 },
  { n: LENGTH.medium, curve: -CURVE.medium, hill: HILL.low },
  { n: LENGTH.long,   curve: -CURVE.easy,  hill: -HILL.high },
  { n: LENGTH.short,  curve: 0,            hill: 0 },
  { n: LENGTH.medium, curve: CURVE.medium, hill: HILL.medium },
  { n: LENGTH.medium, curve: -CURVE.hard,  hill: -HILL.low },
  { n: LENGTH.long,   curve: CURVE.easy,   hill: HILL.low },
  { n: LENGTH.short,  curve: 0,            hill: -HILL.medium },
  { n: LENGTH.medium, curve: -CURVE.medium, hill: 0 },
  { n: LENGTH.long,   curve: 0,            hill: 0 },
];

const SCENERY_KINDS = [
  "coffeeTree", "coffeeTree", "banana", "pine", "signpost",
  "coffeeTree", "rock", "lantern", "banana", "pine",
];

// Small deterministic generator so every load grows the same hillside.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function easeInOut(a, b, t) {
  return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
}

export function buildTrack() {
  const segments = [];
  const rand = seeded(20261222);
  let y = 0;

  const push = (curve, y1, y2) => {
    const i = segments.length;
    segments.push({
      index: i,
      curve,
      p1: { world: { x: 0, y: y1, z: i * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: y2, z: (i + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [],
      karts: [],
      itemBox: null,
      boostPad: null,
      fog: 0,
      color: Math.floor(i / RUMBLE) % 2 === 0 ? "light" : "dark",
    });
  };

  for (const leg of COURSE) {
    const startY = y;
    const endY = y + leg.hill * SEG_LEN * 0.55;
    const enter = Math.floor(leg.n * 0.3);
    const leave = Math.floor(leg.n * 0.3);
    const hold = leg.n - enter - leave;
    for (let n = 0; n < enter; n++) {
      const t = n / enter;
      push(easeInOut(0, leg.curve, t), easeInOut(startY, endY, n / leg.n), easeInOut(startY, endY, (n + 1) / leg.n));
    }
    for (let n = 0; n < hold; n++) {
      const k = enter + n;
      push(leg.curve, easeInOut(startY, endY, k / leg.n), easeInOut(startY, endY, (k + 1) / leg.n));
    }
    for (let n = 0; n < leave; n++) {
      const k = enter + hold + n;
      push(easeInOut(leg.curve, 0, n / leave), easeInOut(startY, endY, k / leg.n), easeInOut(startY, endY, (k + 1) / leg.n));
    }
    y = endY;
  }

  // Close the loop smoothly back to the start height.
  const tail = 40;
  for (let n = 0; n < tail; n++) {
    push(0, easeInOut(y, 0, n / tail), easeInOut(y, 0, (n + 1) / tail));
  }

  const total = segments.length;
  const trackLength = total * SEG_LEN;

  // Roadside dressing: coffee rows, bananas, pines, lanterns, rocks.
  for (let i = 8; i < total; i++) {
    const seg = segments[i];
    if (i % 2 === 0) {
      const kind = SCENERY_KINDS[Math.floor(rand() * SCENERY_KINDS.length)];
      seg.sprites.push({ kind, offset: -(1.6 + rand() * 2.6), scale: 0.8 + rand() * 0.7 });
    }
    if (i % 3 === 1) {
      const kind = SCENERY_KINDS[Math.floor(rand() * SCENERY_KINDS.length)];
      seg.sprites.push({ kind, offset: 1.6 + rand() * 2.6, scale: 0.8 + rand() * 0.7 });
    }
    if (i % 47 === 0) seg.sprites.push({ kind: "banner", offset: -1.25, scale: 1 });
    if (i % 47 === 23) seg.sprites.push({ kind: "banner", offset: 1.25, scale: 1 });
  }

  // Start/finish gantry dressing on the first segments.
  segments[2].sprites.push({ kind: "arch", offset: 0, scale: 1 });
  segments[0].color = "start";
  segments[1].color = "start";

  // Item boxes: floating crates in rows of three, respawning after use.
  const itemRows = [70, 150, 235, 330, 430, 545, 655, 770, 880, 990];
  for (const at of itemRows) {
    for (const lane of [-0.55, 0, 0.55]) {
      const seg = segments[at % total];
      if (!seg.itemBox) seg.itemBox = { lanes: [], respawn: 0 };
      seg.itemBox.lanes.push({ offset: lane, taken: 0 });
    }
  }

  // Boost pads: glowing chevrons, a tempting line through the fast bits.
  const padRuns = [[118, 0.4], [286, -0.4], [402, 0], [512, 0.45], [700, -0.45], [838, 0.3], [955, 0]];
  for (const [at, lane] of padRuns) {
    for (let k = 0; k < 4; k++) segments[(at + k) % total].boostPad = lane;
  }

  // Minimap outline: integrate heading from the curves into a closed loop.
  const outline = [];
  let heading = -Math.PI / 2;
  let mx = 0, mz = 0;
  for (const seg of segments) {
    heading += seg.curve * 0.014;
    mx += Math.cos(heading);
    mz += Math.sin(heading);
    outline.push({ x: mx, y: mz });
  }
  // Blend the tail back to the origin so the loop reads closed.
  const last = outline[outline.length - 1];
  for (let i = 0; i < outline.length; i++) {
    const t = i / outline.length;
    outline[i].x -= last.x * t;
    outline[i].y -= last.y * t;
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of outline) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }

  return { segments, trackLength, outline, bounds: { minX, maxX, minY, maxY } };
}

export function segmentAt(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

export function wrapZ(track, z) {
  const L = track.trackLength;
  return ((z % L) + L) % L;
}

// How far along the whole race a kart is: lap first, then track position.
export function raceDistance(track, kart) {
  return kart.lap * track.trackLength + wrapZ(track, kart.z);
}
