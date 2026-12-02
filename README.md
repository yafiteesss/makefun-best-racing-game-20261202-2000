# makefun-best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/yafiteesss/makefun-best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/yafiteesss/makefun-best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Ember Ridge Grand Prix** — a tiny top-down racing game that runs entirely from static files — no build step, no network requests, no libraries. Race 3 laps around the Ember Ridge circuit against three rivals.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Or open `game/index.html` directly.

# Ember Ridge Grand Prix

## How to play

- **Pick a car** on the title screen (click a card, or use the mouse):
  - **Ember GT** — balanced all-rounder
  - **Comet S** — fastest on the straight, loose in the corners
  - **Moss R** — grips hard, brakes latest
- **Drive** with `W A S D` or the arrow keys, **drift** with `Space`,
  **reset** to the road with `R` (+3s penalty), **pause** with `P`.
  The `START RACE` button (and the other buttons) work with the mouse too.
- **Win** by finishing 3 laps first. The lap counter, race time, best/last
  lap and speedometer are always on screen, with a live minimap of the
  whole circuit. Grass slows you down; the hairpin rewards braking early.

## What is in the race

- A closed circuit with a long start straight, a fast kink, a technical
  top section, an S-curve and a tight hairpin, drawn from a Catmull-Rom
  spline with kerbs, a chequered start line, a lake and trees.
- Arcade physics with a velocity vector: acceleration, braking, steering
  that sharpens at low speed, drift on the handbrake with skid marks,
  off-track drag and dust, and a reset rule.
- Three rivals on their own racing lines who brake for corners, dodge the
  car ahead and rubber-band gently, so the field stays close for the
  whole race — first place is usually decided by about a second.
- A countdown start with lights, live positions (P1–P4), lap timing, a
  final-lap call, and a results screen with every lap time.
- Synthesised WebAudio sound: an engine hum that rises with speed, beeps
  for the lights, a chime per lap and a fanfare at the finish. No audio
  files.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, and `src/`:
  - `config.js` — the circuit, the cars, the physics and race constants
  - `track.js` — the spline, centreline samples, gates and curvature
  - `physics.js` — the car model (velocity vector, grip, drift, grass)
  - `ai.js` — the rival drivers and the screenshot autopilot
  - `race.js` — the state machine, laps, timing and positions
  - `render.js` — canvas drawing: track, cars, HUD, menus, minimap
  - `input.js` — keyboard and mouse
  - `audio.js` — synthesised engine, beeps and skid noise
  - `shots.js` — the deterministic screenshot scenes (`?shot=…`)
  - `main.js` — bootstrap, fixed-step loop and camera
- `screenshots/` — 4 real renders of the game in headless Chromium:
  the countdown on the grid (cover), a lap-1 battle, a drift through the
  kink, and the finish screen.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.
- `serve.ts` — a tiny static server for local play (`node serve.ts`).
- `shots.json` — the four screenshot scenes and their URLs.

## Screenshots

The four scenes are staged by `src/shots.js`: each one plays the real
race forward with the autopilot from a fresh grid at a fixed seed, so the
same seed always gives the same frame. Capture them with headless
Chromium, e.g. by loading `http://localhost:8080/?shot=start&seed=7`
(and `race`, `drift`, `finish`) at 1280×720.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=tgs239he&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
