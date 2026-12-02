// Ember Ridge Grand Prix — bootstrap and game loop. A fixed 60 Hz step
// keeps the race identical for a given seed; the camera chases the player,
// and ?shot=<scene>&seed=<n> stages a deterministic screenshot scene
// instead of the title screen (see src/shots.js).
import { VIEW, WORLD } from './config.js';
import {
  SCREEN_COUNTDOWN,
  SCREEN_FINISH,
  SCREEN_PAUSED,
  SCREEN_RACE,
  SCREEN_TITLE,
  makeRace,
  playerPosition,
  resetPlayer,
  startRace,
  stepRace,
} from './race.js';
import { drawFrame, setSeed } from './render.js';
import { driveInput, installInput, pressed } from './input.js';
import {
  countdownBeep,
  engineSound,
  finishFanfare,
  lapChime,
  skidSound,
  unlockAudio,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) || 7;
setSeed(seed);

let race = makeRace(0, seed);
let buttons = [];
let camera = { x: WORLD.width / 2, y: WORLD.height / 2, zoom: 1.15, overview: false };
let lastBeepStep = -1;
let staged = null;

if (params.get('shot')) {
  staged = stageShot(params.get('shot'), race);
  camera.overview = staged.camera === 'overview';
  if (!camera.overview) {
    camera.x = race.player.car.x;
    camera.y = race.player.car.y;
  }
  console.log(
    `[shot] ${params.get('shot')} screen=${race.screen} lap=${race.player.lap} ` +
      `pos=${playerPosition(race)} speed=${Math.round(race.player.car.speed)} ` +
      `raceMs=${Math.round(race.raceMs)} finished=${race.player.finished}`,
  );
}

// Debug handles: the capture script reads the race state through them.
window.__race = race;
window.__position = () => playerPosition(race);

function onClick(x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  unlockAudio();
}

function handleButton(id) {
  unlockAudio();
  if (id === 'start' || id === 'again' || id === 'restart') {
    startRace(race);
    lastBeepStep = -1;
  } else if (id === 'change-car') {
    race = makeRace(race.carIndex, seed);
    window.__race = race;
  } else if (id.startsWith('car-')) {
    const index = Number(id.slice(4));
    race = makeRace(index, seed);
    window.__race = race;
  }
}

installInput(canvas, onClick);

function updateCamera() {
  if (camera.overview) return;
  const target = race.player.car;
  camera.x += (target.x - camera.x) * 0.12;
  camera.y += (target.y - camera.y) * 0.12;
  const halfW = VIEW.width / 2 / camera.zoom;
  const halfH = VIEW.height / 2 / camera.zoom;
  camera.x = Math.max(-120 + halfW, Math.min(WORLD.width + 120 - halfW, camera.x));
  camera.y = Math.max(-120 + halfH, Math.min(WORLD.height + 120 - halfH, camera.y));
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtMs = Math.min(50, now - (frame.last ?? now));
  frame.last = now;

  if (!staged) {
    // Keyboard shortcuts.
    if (pressed('pause') && (race.screen === SCREEN_RACE || race.screen === SCREEN_PAUSED)) {
      race.screen = race.screen === SCREEN_RACE ? SCREEN_PAUSED : SCREEN_RACE;
    }
    if (pressed('confirm') && race.screen === SCREEN_TITLE) {
      startRace(race);
      lastBeepStep = -1;
    }
    if (pressed('reset') && race.screen === SCREEN_RACE && race.player.offTrackMs > 800) {
      resetPlayer(race);
    }
    const input = driveInput();
    const events = stepRace(race, dtMs, input, false);
    for (const event of events) {
      if (event === 'lap') lapChime();
      if (event === 'finish') finishFanfare();
    }
    if (race.screen === SCREEN_COUNTDOWN && race.countdownStep !== lastBeepStep) {
      lastBeepStep = race.countdownStep;
      countdownBeep(race.countdownStep);
    }
    const racing = race.screen === SCREEN_RACE || race.screen === SCREEN_COUNTDOWN;
    engineSound(race.player.car.speed, racing);
    skidSound(race.player.car.drifting ? 1 : 0);
  }

  updateCamera();
  buttons = drawFrame(ctx, race, camera);
}

requestAnimationFrame(frame);
