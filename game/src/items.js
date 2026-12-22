// Item crates and what falls out of them. The roulette is weighted by
// race position: leaders draw defence, the trailing pack draws the
// heavy artillery, so a race is never decided on lap one.

export const ITEMS = {
  espresso: { label: "ESPRESSO", glyph: "☕", colour: "#b5651d", blurb: "instant boost" },
  triple: { label: "TRIPLE SHOT", glyph: "☕☕☕", colour: "#8a4b12", blurb: "three boosts in a row" },
  shield: { label: "BAMBOO SHIELD", glyph: "🛡", colour: "#4c956c", blurb: "blocks one hit" },
  bean: { label: "ROAST BEAN", glyph: "●", colour: "#6f1d1b", blurb: "homing bean, spins a rival" },
  slick: { label: "COFFEE SLICK", glyph: "◍", colour: "#3b2314", blurb: "drop a slippery puddle" },
  rocket: { label: "ROCKET ROAST", glyph: "🚀", colour: "#d94f70", blurb: "huge boost, auto-steer" },
};

// Weight tables by place band: [espresso, triple, shield, bean, slick, rocket]
const KEYS = ["espresso", "triple", "shield", "bean", "slick", "rocket"];
const WEIGHTS = [
  [18, 4, 34, 16, 26, 0], // 1st: mostly defence
  [26, 10, 22, 24, 16, 2], // 2nd-3rd
  [24, 18, 12, 28, 8, 10], // midfield
  [16, 22, 6, 24, 2, 30], // trailing: comebacks live here
];

export function rollItem(place, rand = Math.random) {
  const band = place <= 1 ? 0 : place <= 3 ? 1 : place <= 5 ? 2 : 3;
  const weights = WEIGHTS[band];
  const total = weights.reduce((a, b) => a + b, 0);
  let pick = rand() * total;
  for (let i = 0; i < KEYS.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return KEYS[i];
  }
  return "espresso";
}

// Projectiles and puddles currently live on the circuit.
export function makeHazards() {
  return { beans: [], slicks: [] };
}

// A bean homes toward the nearest racer ahead of its owner.
export function launchBean(hazards, owner, trackLength) {
  hazards.beans.push({
    owner,
    z: owner.z + 300,
    lap: owner.lap,
    x: owner.x,
    speed: 1.55, // multiple of top speed
    life: 6,
    trackLength,
  });
}

export function dropSlick(hazards, owner) {
  hazards.slicks.push({ z: owner.z - 260, lap: owner.lap, x: owner.x, life: 25 });
}

// Spin a racer out unless their bamboo shield eats the hit.
// Returns "shielded" | "spun" so the caller can play the right sound.
export function applyHit(racer) {
  if (racer.shieldTime > 0) {
    racer.shieldTime = 0;
    return "shielded";
  }
  if (racer.spinTime <= 0) racer.spinTime = 1.6;
  return "spun";
}
