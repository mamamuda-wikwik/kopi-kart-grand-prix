"use strict";
// Coffee-highland circuit: segment list with curve + hill per stretch.
window.KopiTrack = (() => {
  const SEG = 200; // segment length (world units)
  function build() {
    const segs = [];
    const add = (n, curve, hill) => {
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 1 : i / (n - 1);
        segs.push({ curve: curve * Math.sin(t * Math.PI * 0.5 + (curve ? 0 : 0)) * (i < 4 ? i / 4 : 1), hill: hill * Math.sin(t * Math.PI), sprites: [], crates: [], pads: [] });
      }
    };
    // layout: straights, sweepers, hairpins, climbs — a full loop
    add(28, 0, 0); add(24, 1.6, 14); add(18, 0, -10); add(26, -2.4, 0);
    add(16, 0, 22); add(24, 3.2, -8); add(20, -1.2, 0); add(22, 0, -18);
    add(26, -3.6, 10); add(18, 1.0, 0); add(20, 0, 16); add(24, 2.6, -14);
    add(16, -2.0, 0); add(22, 0, 0);
    // smooth curve transitions
    for (let i = 0; i < segs.length; i++) {
      const a = segs[(i - 1 + segs.length) % segs.length].curve, b = segs[i].curve, c = segs[(i + 1) % segs.length].curve;
      segs[i].curve = (a + b * 2 + c) / 4;
    }
    // roadside dressing, deterministic
    let seed = 1234567;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    segs.forEach((s, i) => {
      if (i % 3 === 0) s.sprites.push({ kind: rnd() < 0.62 ? "tree" : "sign", side: rnd() < 0.5 ? -1 : 1, off: 1.7 + rnd() * 1.6, scale: 0.8 + rnd() * 0.7 });
      if (i % 7 === 3) s.sprites.push({ kind: "banner", side: rnd() < 0.5 ? -1 : 1, off: 2.3, scale: 1 });
      if (i % 23 === 11) s.crates.push(-0.55, 0, 0.55);
      if (i % 31 === 17) s.pads.push(rnd() < 0.5 ? -0.45 : 0.45);
      if (i === 6 || i === 7) s.sprites.push({ kind: "arch", side: 0, off: 0, scale: 1 });
    });
    return { segments: segs, segLen: SEG, length: segs.length * SEG };
  }
  return { build };
})();
