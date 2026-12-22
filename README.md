# Kopi Kart Grand Prix

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/mamamuda-wikwik/kopi-kart-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/mamamuda-wikwik/kopi-kart-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Eight karts, three laps, one smoking volcano. **Kopi Kart Grand Prix**
is an original kart racer on the Highland Loop, a coffee-country
circuit of terrace climbs, plantation sweepers and a hairpin that
punishes the greedy. You start last on the grid; item crates, drift
turbos and boost pads are how you take the cup home.

Built for the [make.fun "Make the best kart racer game" bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
It plays offline in a desktop browser from static files — no network
requests, no build step, no image or audio assets. Every kart, coffee
bush and banner is drawn in code; every sound is synthesised live
with WebAudio.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works just as well.

## Controls

- **Drive** — W / ↑ throttle, S / ↓ brake, A D / ← → steer. Holding
  the mouse steers toward it and accelerates.
- **Drift** — hold Shift / X while steering at speed. The charge bar
  fills gold, then cyan: release for a mini-turbo, or a super
  mini-turbo at full charge.
- **Item** — Space / E / click. Golden crates roll an item weighted
  by your position — leaders draw bamboo shields and coffee slicks,
  the trailing pack draws triple shots, homing roast beans and the
  rocket roast. Comebacks are always on.
- **P** pause · **M** mute · **R** restart · **Enter** confirm.

Hold the throttle as the countdown hits GO for a rocket start. Teal
boost pads sit on corner exits — the fast line threads them all, and
the minimap keeps the whole field honest.

## Screenshots

![Karts on the start grid under the arch](screenshots/1-grid.jpg)
![Boosting past rivals toward the item crates](screenshots/2-race.jpg)
![Final lap: shield up, roast bean flying](screenshots/3-item.jpg)
![Crossing first — results table](screenshots/4-finish.jpg)

## Layout

- `game/` — the playable game: `index.html`, `style.css`, and `src/`
  modules (`track.js` circuit, `karts.js` racers, `items.js` roulette
  and hazards, `render.js` pseudo-3D renderer, `hud.js` HUD and
  screens, `input.js`, `audio.js` synthesised sound, `main.js` race
  orchestration).
- `main.ts` — Node hand-in entrypoint: stages `game/` and
  `screenshots/` into the output directory and writes `dossier.json`
  via `vendor/makefun-game.ts`.
- `serve.ts` — tiny static server for play-testing.
- `shots.json` — deterministic screenshot staging
  (`?shot=grid|race|item|finish`).

## License

MIT — see [LICENSE](LICENSE).
