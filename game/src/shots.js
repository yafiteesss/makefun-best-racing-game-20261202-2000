// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays
// the real race forward from a fresh grid, steered by the autopilot, so the
// frame is what a real race looks like and the same seed always gives the
// same frame. Nothing here is a mock-up: the scenes run the same stepRace,
// physics and AI as a human game.
import { curvatureAt } from './track.js';
import { SCREEN_FINISH, SCREEN_RACE, startRace, stepRace } from './race.js';
import { autopilotInput } from './ai.js';

const STEP_MS = 1000 / 60;

/** Step the race with the autopilot driving the player, for `seconds`. */
function fastForward(race, seconds) {
  const steps = Math.floor(seconds / (STEP_MS / 1000));
  for (let i = 0; i < steps; i += 1) {
    if (race.screen === SCREEN_FINISH) break;
    stepRace(race, STEP_MS, { throttle: 0, steer: 0, drift: false }, true);
  }
}

/** Is a rival within `px` of the player right now? */
function rivalNear(race, px) {
  const p = race.player.car;
  return race.racers.some(
    (r) => !r.isPlayer && Math.hypot(r.car.x - p.x, r.car.y - p.y) < px,
  );
}

/**
 * The race scene: run until the field is racing together — at least 10
 * seconds in, a rival within 320 px — or 45 seconds, whichever comes first.
 */
function stageRaceScene(race) {
  let t = 0;
  while (t < 45) {
    if (race.screen === SCREEN_FINISH) break;
    stepRace(race, STEP_MS, { throttle: 0, steer: 0, drift: false }, true);
    t += STEP_MS / 1000;
    if (race.raceMs >= 10000 && rivalNear(race, 320)) break;
  }
}

/**
 * The drift scene: run until the player is braking into a sharp corner at
 * speed, then hold the handbrake through it for about a second, so the
 * frame catches the slide and the rubber it leaves behind.
 */
function stageDriftScene(race) {
  let t = 0;
  while (t < 60) {
    if (race.screen === SCREEN_FINISH) break;
    stepRace(race, STEP_MS, { throttle: 0, steer: 0, drift: false }, true);
    t += STEP_MS / 1000;
    const bend = Math.abs(curvatureAt(race.player.car.sample));
    if (bend > 0.015 && race.player.car.speed > 200) break;
  }
  const cars = race.racers.map((r) => r.car);
  for (let i = 0; i < 55; i += 1) {
    if (race.screen === SCREEN_FINISH) break;
    const input = autopilotInput(race.player.car, cars);
    input.drift = true;
    stepRace(race, STEP_MS, input, false);
  }
}

/**
 * Set `race` to the named scene and return the camera mode it wants:
 * 'overview' shows the whole circuit, 'follow' chases the player.
 */
export function stageShot(name, race) {
  startRace(race);
  if (name === 'start') {
    // One red light left on the gantry, cars on the grid, the whole circuit
    // in view: the track, the cars, the lap counter, the speed and the
    // chequered line are all in the one frame.
    race.countdownMs = 2 * 800 + 100;
    race.countdownStep = 1;
    race.screen = 'countdown';
    return { camera: 'overview' };
  }
  // Every other scene runs the race for real before the shutter.
  race.screen = SCREEN_RACE;
  race.raceMs = 0;
  for (const racer of race.racers) racer.lapStartMs = 0;
  if (name === 'drift') {
    stageDriftScene(race);
    return { camera: 'follow' };
  }
  if (name === 'finish') {
    fastForward(race, 300);
    return { camera: 'follow' };
  }
  stageRaceScene(race);
  return { camera: 'follow' };
}

/** The scene list, mirrored in shots.json for the capture script. */
export const SHOTS = [
  { name: '1-start.jpg', shot: 'start' },
  { name: '2-race.jpg', shot: 'race' },
  { name: '3-drift.jpg', shot: 'drift' },
  { name: '4-finish.jpg', shot: 'finish' },
];
