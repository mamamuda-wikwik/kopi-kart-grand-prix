// Item-box roulette and effects. Trailing racers draw stronger help,
// leaders draw defence: comebacks are the whole point of the crates.

export const ITEMS = {
  espresso: { label: "ESPRESSO SHOT", icon: "cup",    color: "#ff9f1c", blurb: "Instant boost" },
  triple:   { label: "TRIPLE SHOT",   icon: "cups",   color: "#ffbf69", blurb: "Three boosts in a row" },
  shield:   { label: "BAMBOO SHIELD", icon: "shield", color: "#2ec4b6", blurb: "Blocks one hit" },
  bean:     { label: "ROAST BEAN",    icon: "bean",   color: "#9c6644", blurb: "Homing bean at the kart ahead" },
  slick:    { label: "COFFEE SLICK",  icon: "slick",  color: "#5a189a", blurb: "Drop a spin-out puddle" },
  rocket:   { label: "ROCKET ROAST",  icon: "rocket", color: "#ef476f", blurb: "Blast past the pack" },
};

const TABLE = [
  // [item, weight when leading, weight when last]
  ["espresso", 30, 18],
  ["shield", 26, 10],
  ["bean", 24, 22],
  ["slick", 20, 6],
  ["triple", 0, 24],
  ["rocket", 0, 20],
];

export function rollItem(place, fieldSize, rand = Math.random) {
  const t = fieldSize <= 1 ? 0 : (place - 1) / (fieldSize - 1);
  let total = 0;
  const weights = TABLE.map(([id, lead, last]) => {
    const w = lead + (last - lead) * t;
    total += w;
    return [id, w];
  });
  let pick = rand() * total;
  for (const [id, w] of weights) {
    pick -= w;
    if (pick <= 0) return id;
  }
  return "espresso";
}

// Projectiles and dropped hazards live in world space on the track.
export function makeProjectile(owner, target) {
  return {
    kind: "bean",
    owner,
    target,
    x: owner.x,
    z: owner.z + 500,
    speed: 15500,
    life: 6,
  };
}

export function makeSlick(owner) {
  return { kind: "slick", owner, x: owner.x, z: owner.z - 700, life: 25, armed: 1.2 };
}

// Apply a held item. Returns a short event string for the HUD ticker,
// or null when the item needs a second press (triple shot charges).
export function useItem(kart, ctx) {
  const id = kart.item;
  if (!id) return null;
  if (id === "triple" && kart.tripleLeft > 0) {
    kart.tripleLeft -= 1;
    kart.boost = Math.max(kart.boost, 1.1);
    if (kart.tripleLeft === 0) kart.item = null;
    return "TRIPLE SHOT!";
  }
  kart.item = null;
  switch (id) {
    case "espresso":
      kart.boost = Math.max(kart.boost, 1.6);
      return "ESPRESSO BOOST!";
    case "triple":
      kart.tripleLeft = 2;
      kart.item = "triple";
      kart.boost = Math.max(kart.boost, 1.1);
      return "TRIPLE SHOT!";
    case "shield":
      kart.shield = 9;
      return "SHIELD UP!";
    case "bean": {
      const target = ctx.kartAhead(kart);
      if (target) ctx.projectiles.push(makeProjectile(kart, target));
      else kart.boost = Math.max(kart.boost, 0.8);
      return "ROAST BEAN AWAY!";
    }
    case "slick":
      ctx.hazards.push(makeSlick(kart));
      return "SLICK DROPPED!";
    case "rocket":
      kart.boost = Math.max(kart.boost, 3.4);
      kart.rocket = 3.4;
      return "ROCKET ROAST!";
    default:
      return null;
  }
}

// A hit spins the kart once, unless a shield eats it. Rocket karts
// shrug hits off while they burn.
export function applyHit(kart) {
  if (kart.rocket > 0) return "shrugged";
  if (kart.shield > 0) {
    kart.shield = 0;
    return "blocked";
  }
  if (kart.spin > 0) return "already";
  kart.spin = 1.15;
  kart.speed *= 0.25;
  kart.boost = 0;
  return "spun";
}
