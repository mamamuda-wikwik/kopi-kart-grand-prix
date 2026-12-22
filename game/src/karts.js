// The eight racers of the highland cup: names, liveries and temperaments.
// The player drives the copper-and-cream kart; seven rivals chase.

export const RACERS = [
  { name: "YOU",    driver: "Sari",   body: "#e8641b", trim: "#fff3d6", helmet: "#ffb703", skill: 1.0,  aggression: 0.5 },
  { name: "BIMO",   driver: "Bimo",   body: "#1d7a4f", trim: "#eafff2", helmet: "#f4f1de", skill: 0.985, aggression: 0.7 },
  { name: "LAKSMI", driver: "Laksmi", body: "#7b2d8b", trim: "#ffe6f7", helmet: "#ffd166", skill: 0.99,  aggression: 0.45 },
  { name: "Raka",   driver: "Raka",   body: "#1668b4", trim: "#e3f2ff", helmet: "#ef476f", skill: 0.975, aggression: 0.85 },
  { name: "TIA",    driver: "Tia",    body: "#d90429", trim: "#fff0f0", helmet: "#8ecae6", skill: 0.995, aggression: 0.6 },
  { name: "JOKO",   driver: "Joko",   body: "#f2b705", trim: "#4a2c00", helmet: "#2a9d8f", skill: 0.965, aggression: 0.35 },
  { name: "MAYA",   driver: "Maya",   body: "#06a77d", trim: "#eafffa", helmet: "#ff8fab", skill: 0.98,  aggression: 0.55 },
  { name: "DEWA",   driver: "Dewa",   body: "#3a0ca3", trim: "#e0e7ff", helmet: "#f72585", skill: 1.0,   aggression: 0.75 },
];

export const MAX_SPEED = 12000;      // world units per second, flat out
export const PLAYER_Z = 0;           // camera rides behind this offset

// Fresh kart state on the start grid: two columns, player in row three
// so the whole field is visible in the opening shot.
export function makeKart(racer, gridSlot, trackLength) {
  const column = gridSlot % 2 === 0 ? -0.42 : 0.42;
  const row = Math.floor(gridSlot / 2);
  return {
    racer,
    isPlayer: racer.name === "YOU",
    x: column,
    z: trackLength - (row + 1) * 1400 - 600,
    speed: 0,
    lap: 0,
    finished: false,
    finishTime: 0,
    place: gridSlot + 1,
    item: null,          // held item id, see items.js
    itemTimer: 0,        // roulette spin before the item lands
    boost: 0,            // seconds of boost remaining
    shield: 0,           // seconds of shield remaining
    spin: 0,             // seconds spent spun out
    drift: 0,            // -1 / 0 / 1 while drifting
    driftCharge: 0,      // builds the mini-turbo
    steerVis: 0,         // smoothed steering for the sprite lean
    wobble: Math.random() * Math.PI * 2,
    aiLane: column,
    aiThink: Math.random() * 0.5,
    offroad: false,
    lastLapTime: 0,
    bestLapTime: 0,
    lapStart: 0,
  };
}

// Grid order puts the player mid-pack: slot order maps racer -> position.
export const GRID_ORDER = [1, 4, 7, 2, 0, 5, 3, 6];

export function makeGrid(trackLength) {
  const karts = [];
  GRID_ORDER.forEach((racerIndex, slot) => {
    karts.push(makeKart(RACERS[racerIndex], slot, trackLength));
  });
  // The player kart is the one flagged isPlayer wherever it sits.
  const player = karts.find((k) => k.isPlayer);
  player.x = 0;
  return { karts, player };
}

// Rubber-banding keeps the pack honest: leaders ease off a touch,
// stragglers find a little extra pace, never enough to feel rigged.
export function aiTargetSpeed(kart, playerDistance, kartDistance, curveAhead) {
  const gap = kartDistance - playerDistance;
  let pace = kart.racer.skill;
  if (gap > 9000) pace -= 0.035;
  else if (gap < -9000) pace += 0.045;
  else if (gap < -4000) pace += 0.02;
  const corner = 1 - Math.min(0.34, Math.abs(curveAhead) * 0.045);
  return MAX_SPEED * pace * corner;
}
