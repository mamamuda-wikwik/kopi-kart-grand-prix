// The eight racers of the highland cup. You drive the copper kart;
// seven rivals each have a livery, a cruising pace and a temperament
// (how aggressively they change lanes and how much they fear corners).

export const ROSTER = [
  { name: "YOU", body: "#e07b39", trim: "#fff3d6", helmet: "#f6c453", pace: 1.0, nerve: 0.9, player: true },
  { name: "SARI", body: "#d94f70", trim: "#ffe3ec", helmet: "#ffffff", pace: 0.985, nerve: 0.85 },
  { name: "BIMO", body: "#3e7cb1", trim: "#dcefff", helmet: "#ffd166", pace: 0.972, nerve: 0.7 },
  { name: "DEWI", body: "#7b5ea7", trim: "#eadcff", helmet: "#f6c453", pace: 0.96, nerve: 0.95 },
  { name: "AGUS", body: "#4c956c", trim: "#e2f5e9", helmet: "#ffffff", pace: 0.948, nerve: 0.6 },
  { name: "RINA", body: "#e9c46a", trim: "#fff6da", helmet: "#d94f70", pace: 0.936, nerve: 0.8 },
  { name: "JOKO", body: "#bc4749", trim: "#ffe8e8", helmet: "#2b2d42", pace: 0.922, nerve: 0.55 },
  { name: "MAYA", body: "#2a9d8f", trim: "#dcfffa", helmet: "#ffffff", pace: 0.91, nerve: 0.75 },
];

export const TOTAL_LAPS = 3;

// Fresh race state for every kart. Grid slots stagger two abreast
// behind the start line; the player starts last and earns the win.
export function makeRacers(trackLength) {
  return ROSTER.map((spec, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -0.42 : 0.42;
    // Player (index 0) goes to the back row; rivals fill from the front.
    const gridRow = spec.player ? 3 : Math.floor((i - 1) / 2);
    const gridCol = spec.player ? 0.42 : (i - 1) % 2 === 0 ? -0.42 : 0.42;
    void row; void col;
    return {
      spec,
      name: spec.name,
      isPlayer: !!spec.player,
      x: gridCol, // lateral position, -1..1 is the asphalt
      z: trackLength - 900 - gridRow * 520, // just behind the line
      lap: 1,
      speed: 0,
      steerVis: 0, // visual lean, -1..1
      drift: 0, // drift charge 0..1 while sliding
      drifting: false,
      boostTime: 0,
      spinTime: 0, // >0 while spun out by an item
      shieldTime: 0,
      item: null,
      roulette: 0,
      finished: false,
      finishTime: 0,
      laneTarget: gridCol,
      laneTimer: 1 + i * 0.7,
      wobble: i * 1.37,
      progress: 0, // lap * trackLength + z, for ranking
      place: i + 1,
    };
  });
}

export function rankRacers(racers, trackLength) {
  for (const r of racers) {
    r.progress = (r.lap - 1) * trackLength + r.z + (r.finished ? trackLength * 10 - r.finishTime : 0);
  }
  const order = [...racers].sort((a, b) => b.progress - a.progress);
  order.forEach((r, idx) => { r.place = idx + 1; });
  return order;
}
