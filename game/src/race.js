// The race itself: the state machine (title → countdown → racing → finish),
// lap counting through the gates, timing, positions and the reset rule. It
// owns no drawing and no input; main.js feeds it steps and render.js reads it.
import { CARS, RACE, RIVALS, TRACK } from './config.js';
import { CENTRELINE, gateIndex, headingAt, pointAt, progressDelta } from './track.js';
import { makeCar, resetCarToTrack, stepCar } from './physics.js';
import { autopilotInput, rivalInput } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

/** Format milliseconds as M:SS.mmm. */
export function formatTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Speed in km/h for the HUD: 560 px/s reads as 201 km/h at the top end. */
export function toKmh(pxPerSecond) {
  return Math.round((pxPerSecond * 3600) / 10000);
}

function makeRacer(def, name, isPlayer, sample, side, livery = null) {
  return {
    name,
    isPlayer,
    car: makeCar(livery ? { ...def, colour: livery.colour, dark: livery.dark } : def, sample, side),
    lap: 1,
    nextGate: 1,
    lapStartMs: 0,
    lastLapMs: null,
    bestLapMs: null,
    laps: [],
    finished: false,
    finishMs: null,
    progress: 0,
    offTrackMs: 0,
    lastSample: sample,
  };
}

/** A fresh race: the player picks a car, three rivals take the other seats. */
export function makeRace(carIndex = 0, seed = 7) {
  const playerDef = CARS[carIndex % CARS.length];
  const player = makeRacer(playerDef, 'YOU', true, -14, -24);
  const rivals = RIVALS.map((rival, i) => {
    const def = CARS[rival.car % CARS.length];
    const side = i === 0 ? 24 : i === 1 ? -24 : 24;
    const back = 14 + Math.floor(i / 2) * 34;
    return {
      ...makeRacer(def, rival.name, false, -back, side, rival.livery ?? null),
      offset: rival.offset,
    };
  });
  return {
    seed,
    screen: SCREEN_TITLE,
    carIndex,
    player,
    racers: [player, ...rivals],
    countdownMs: 0,
    countdownStep: 3,
    raceMs: 0,
    message: '',
    messageMs: 0,
    marks: [],
    dust: [],
    winner: null,
  };
}

/** Line the cars up on the grid and start the lights. */
export function startRace(race) {
  const gridRows = [
    { sample: -16, side: -26 },
    { sample: -16, side: 26 },
    { sample: -52, side: -26 },
    { sample: -52, side: 26 },
  ];
  race.racers.forEach((racer, i) => {
    const spot = gridRows[i % gridRows.length];
    const s = (CENTRELINE.length + spot.sample) % CENTRELINE.length;
    const [x, y] = pointAt(s, spot.side);
    racer.car.x = x;
    racer.car.y = y;
    racer.car.sample = s;
    racer.car.angle = headingAt(s);
    racer.car.vx = 0;
    racer.car.vy = 0;
    racer.car.speed = 0;
    racer.lastSample = s;
    racer.lap = 1;
    racer.nextGate = 1;
    racer.laps = [];
    racer.lastLapMs = null;
    racer.bestLapMs = null;
    racer.finished = false;
    racer.finishMs = null;
    racer.lapStartMs = 0;
    racer.progress = 0;
    racer.offTrackMs = 0;
  });
  race.marks = [];
  race.dust = [];
  race.raceMs = 0;
  race.countdownMs = 0;
  race.countdownStep = 3;
  race.screen = SCREEN_COUNTDOWN;
  race.message = '';
  race.winner = null;
}

/** Advance the countdown lights; returns true on the step that says GO. */
function stepCountdown(race, dtMs) {
  race.countdownMs += dtMs;
  const step = Math.floor(race.countdownMs / RACE.countdownStepMs);
  race.countdownStep = Math.max(0, 3 - step);
  if (race.countdownMs >= RACE.countdownStepMs * 4) {
    race.screen = SCREEN_RACE;
    race.raceMs = 0;
    for (const racer of race.racers) racer.lapStartMs = 0;
    race.message = 'GO!';
    race.messageMs = 900;
    return true;
  }
  return false;
}

/**
 * Cross a gate or the line. A crossing is a step that moves the car's sample
 * from just behind a gate to just past it, going forward. Returns 'lap' when
 * the start line completes a lap.
 */
function checkGates(racer, raceMs) {
  const n = CENTRELINE.length;
  const s = racer.car.sample;
  const last = racer.lastSample;
  const target = racer.nextGate < TRACK.gates ? gateIndex(racer.nextGate) : 0;
  const wasBehind = progressDelta(target, last);
  const nowPast = progressDelta(target, s);
  // A single step never moves a car a quarter lap, so a sign flip is a real crossing.
  if (wasBehind < 0 && nowPast >= 0 && Math.abs(nowPast) < n / 4) {
    if (racer.nextGate < TRACK.gates) {
      racer.nextGate += 1;
      return null;
    }
    const lapMs = raceMs - racer.lapStartMs;
    racer.laps.push(lapMs);
    racer.lastLapMs = lapMs;
    if (racer.bestLapMs == null || lapMs < racer.bestLapMs) racer.bestLapMs = lapMs;
    racer.lap += 1;
    racer.nextGate = 1;
    racer.lapStartMs = raceMs;
    return 'lap';
  }
  return null;
}

/** Rank the field: finishers by finish time, then by lap and progress. */
export function positions(race) {
  return [...race.racers].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return (a.finishMs ?? 0) - (b.finishMs ?? 0);
    if (a.lap !== b.lap) return b.lap - a.lap;
    if (a.nextGate !== b.nextGate) return b.nextGate - a.nextGate;
    return b.progress - a.progress;
  });
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

/**
 * One race step of `dtMs`. `input` is the player's { throttle, steer, drift }
 * (ignored outside the race screen) and `drivePlayer` hands the wheel to the
 * autopilot. Returns events: 'go' | 'lap' | 'finish' | 'show-finish'.
 */
export function stepRace(race, dtMs, input, drivePlayer = false) {
  const dt = dtMs / 1000;
  const events = [];
  if (race.screen === SCREEN_COUNTDOWN) {
    if (stepCountdown(race, dtMs)) events.push('go');
    return events;
  }
  if (race.screen !== SCREEN_RACE) return events;
  race.raceMs += dtMs;
  if (race.messageMs > 0) {
    race.messageMs -= dtMs;
    if (race.messageMs <= 0) race.message = '';
  }

  const cars = race.racers.map((r) => r.car);
  for (const racer of race.racers) {
    racer.lastSample = racer.car.sample;
    const drive = racer.isPlayer
      ? drivePlayer
        ? autopilotInput(racer.car, cars)
        : input
      : rivalInput(racer, race.player, cars);
    stepCar(racer.car, drive, dt, race.marks, race.dust);
    // Progress along the current lap, for the standings.
    const gateBase = gateIndex(Math.max(0, racer.nextGate - 1));
    racer.progress =
      ((racer.car.sample - gateBase + CENTRELINE.length) % CENTRELINE.length) +
      (racer.nextGate - 1) * (CENTRELINE.length / TRACK.gates);
    const lapEvent = checkGates(racer, race.raceMs);
    if (lapEvent === 'lap') {
      if (racer.isPlayer) {
        events.push('lap');
        if (racer.lap === TRACK.lapsToWin) {
          race.message = 'FINAL LAP';
          race.messageMs = 1600;
        }
      }
      if (racer.lap > TRACK.lapsToWin && !racer.finished) {
        racer.finished = true;
        racer.finishMs = race.raceMs;
        if (racer.isPlayer) events.push('finish');
      }
    }
    // Off-track and barely moving: the R key can reset the car.
    if (racer.isPlayer) {
      if (racer.car.offTrack && racer.car.speed < 40) racer.offTrackMs += dtMs;
      else racer.offTrackMs = 0;
    }
  }

  // Fade old marks and dust.
  for (let i = race.marks.length - 1; i >= 0; i -= 1) {
    race.marks[i].life -= dt;
    if (race.marks[i].life <= 0) race.marks.splice(i, 1);
  }
  for (let i = race.dust.length - 1; i >= 0; i -= 1) {
    race.dust[i].life -= dt;
    if (race.dust[i].life <= 0) race.dust.splice(i, 1);
  }
  if (race.marks.length > 400) race.marks.splice(0, race.marks.length - 400);

  if (race.player.finished && race.screen === SCREEN_RACE) {
    race.screen = SCREEN_FINISH;
    race.winner = positions(race)[0];
    events.push('show-finish');
  }
  if (race.raceMs > RACE.maxRaceMs && race.screen === SCREEN_RACE) {
    race.screen = SCREEN_FINISH;
    race.winner = positions(race)[0];
  }
  return events;
}

/** Reset the player to the road with a 3-second time penalty. */
export function resetPlayer(race) {
  const player = race.player;
  resetCarToTrack(player.car);
  player.lapStartMs += RACE.resetPenaltyMs;
  race.message = 'RESET +3s';
  race.messageMs = 1200;
  return 'reset';
}
