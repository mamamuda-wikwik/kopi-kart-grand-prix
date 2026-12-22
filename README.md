# Kopi Kart Grand Prix

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/mamamuda-wikwik/kopi-kart-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/mamamuda-wikwik/kopi-kart-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer set on a highland coffee circuit beneath a smoking
volcano: eight karts on the grid, three laps, item crates that favour the
trailing pack, drift mini-turbos, boost pads, homing roast beans, coffee
slicks, bamboo shields and a rocket roast — all the way to a finish arch
you can cross first.

Built for the [make.fun "Make the best kart racer game" bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
It plays offline in a desktop browser from static files: no network
request, no build step, every sprite drawn in code and every sound
synthesised with WebAudio.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html`.

## Controls

- **Drive** — W / ↑ throttle, S / ↓ brake, A D / ← → steer; hold the
  mouse to steer toward it and accelerate.
- **Drift** — hold Shift / X while steering through a corner; release
  for a mini-turbo (hold longer for a super mini-turbo).
- **Item** — Space / E / click. Drive through a golden crate to roll:
  espresso boost, triple shot, bamboo shield, homing roast bean, coffee
  slick, or the rocket roast. Racers further back draw stronger items,
  so comebacks are always on.
- **P** pause · **M** mute · **R** restart · **Enter** confirm.

Hold the throttle through the countdown for a rocket start. Teal boost
pads on the asphalt give a free surge — the fast line threads them all.

## Screenshots

![Karts on the start grid under the arch](screenshots/1-grid.jpg)
![Boosting past rivals toward the item crates](screenshots/2-race.jpg)
![Final lap: shield up, roast bean flying](screenshots/3-item.jpg)
![Crossing first — results table](screenshots/4-finish.jpg)

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` modules:
  `track.js` circuit, `karts.js` racers, `items.js` roulette and effects,
  `render.js` pseudo-3D renderer, `hud.js` HUD and screens, `input.js`,
  `audio.js` synthesised sound, `main.js` race orchestration).
- `main.ts` — Node 22 hand-in entrypoint: copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json` via
  `vendor/makefun-game.ts`.
- `serve.ts` — tiny static server for play-testing.
- `shots.json` — deterministic screenshot staging (`?shot=grid|race|item|finish`).

## License

MIT — see [LICENSE](LICENSE).
