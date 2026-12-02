// Everything the player sees: the circuit, the cars, the skid marks, the
// HUD and the menus, all drawn on one canvas. main.js owns the camera and
// hands render the buttons it drew, so clicks land where the art says.
import { CARS, TRACK, VIEW, WORLD } from './config.js';
import {
  CENTRELINE,
  curvatureAt,
  headingAt,
  nearestSample,
  pointAt,
} from './track.js';
import { formatTime, playerPosition, positions, toKmh } from './race.js';
import { makeRng, range } from './random.js';

const ASPHALT = '#3d4148';
const ASPHALT_INNER = '#464b54';
const GRASS = '#4a7c3a';
const GRASS_DARK = '#3f6d31';
const KERB_RED = '#d64545';
const KERB_WHITE = '#f2ede4';

/** Trees and grass speckles, placed once per seed, always off the road. */
function buildScenery(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const trees = [];
  let tries = 0;
  while (trees.length < 90 && tries < 3000) {
    tries += 1;
    const x = range(rng, 40, WORLD.width - 40);
    const y = range(rng, 40, WORLD.height - 40);
    if (nearestSample(x, y, 0).dist > TRACK.halfWidth + 55) {
      trees.push({ x, y, r: range(rng, 13, 22), shade: rng() });
    }
  }
  const speckles = [];
  for (let i = 0; i < 500; i += 1) {
    speckles.push({ x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height), r: range(rng, 1, 3) });
  }
  // Kerb blocks: red/white pairs on the outside of the sharp corners.
  const kerbs = [];
  for (let i = 0; i < CENTRELINE.length; i += 6) {
    if (Math.abs(curvatureAt(i)) > 0.045) {
      const side = curvatureAt(i) > 0 ? -1 : 1;
      kerbs.push({ i, side, red: (Math.floor(i / 6) % 2) === 0 });
    }
  }
  return { trees, speckles, kerbs };
}

let scenery = buildScenery(7);
let trackPath = null;

function getTrackPath() {
  if (trackPath) return trackPath;
  const path = new Path2D();
  path.moveTo(CENTRELINE[0][0], CENTRELINE[0][1]);
  for (let i = 1; i < CENTRELINE.length; i += 1) path.lineTo(CENTRELINE[i][0], CENTRELINE[i][1]);
  path.closePath();
  trackPath = path;
  return path;
}

export function setSeed(seed) {
  scenery = buildScenery(seed);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawScenery(ctx) {
  ctx.fillStyle = GRASS;
  ctx.fillRect(-200, -200, WORLD.width + 400, WORLD.height + 400);
  ctx.fillStyle = GRASS_DARK;
  for (const s of scenery.speckles) {
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  // Infield lake and grandstand give the circuit a shape you remember.
  ctx.fillStyle = '#3f6f8e';
  ctx.beginPath();
  ctx.ellipse(1050, 620, 150, 80, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c4f66';
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawTrack(ctx) {
  const path = getTrackPath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Shoulder, then asphalt, then a lighter inner band.
  ctx.strokeStyle = '#2c2f35';
  ctx.lineWidth = TRACK.halfWidth * 2 + 14;
  ctx.stroke(path);
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke(path);
  ctx.strokeStyle = ASPHALT_INNER;
  ctx.lineWidth = TRACK.halfWidth * 2 - 18;
  ctx.stroke(path);
  // Edge lines.
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 3;
  ctx.stroke(path);
  // Centre dashes.
  ctx.save();
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(232, 230, 223, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke(path);
  ctx.restore();
  // Kerbs on the sharp corners.
  for (const k of scenery.kerbs) {
    const [x, y] = pointAt(k.i, k.side * (TRACK.halfWidth + 4));
    const h = headingAt(k.i);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    ctx.fillStyle = k.red ? KERB_RED : KERB_WHITE;
    ctx.fillRect(-8, -7, 16, 14);
    ctx.restore();
  }
  // Start/finish: a checkered band across the road at sample 0.
  const [sx, sy] = CENTRELINE[0];
  const sh = headingAt(0);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sh);
  const cell = 9;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 13; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#f5f2ea';
      ctx.fillRect(-cell, -TRACK.halfWidth + col * ((TRACK.halfWidth * 2) / 13), cell * 2, (TRACK.halfWidth * 2) / 13 + 0.5);
    }
  }
  ctx.restore();
  // Trees stand on the grass, never on the road.
  for (const t of scenery.trees) {
    ctx.fillStyle = t.shade > 0.5 ? '#2e5d23' : '#356b28';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMarks(ctx, race) {
  ctx.lineCap = 'round';
  for (const m of race.marks) {
    ctx.strokeStyle = `rgba(20, 20, 22, ${Math.min(0.55, m.life / 6)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  for (const d of race.dust) {
    ctx.fillStyle = `rgba(200, 190, 150, ${(d.life / d.max) * 0.5})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 10 + (1 - d.life / d.max) * 14, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car, isPlayer, label) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 20, 11, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Wheels.
  ctx.fillStyle = '#151517';
  ctx.fillRect(-13, -11, 9, 5);
  ctx.fillRect(-13, 6, 9, 5);
  ctx.fillRect(7, -11, 9, 5);
  ctx.fillRect(7, 6, 9, 5);
  // Body.
  ctx.fillStyle = car.def.dark;
  roundRect(ctx, -19, -10, 38, 20, 5);
  ctx.fill();
  ctx.fillStyle = car.def.colour;
  roundRect(ctx, -18, -9, 36, 18, 5);
  ctx.fill();
  // Cockpit and nose stripe.
  ctx.fillStyle = '#20242c';
  roundRect(ctx, -4, -6, 12, 12, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(10, -2, 6, 4);
  // Rear wing.
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(-20, -11, 4, 22);
  // Number on the roof for the rivals, a white ring for the player.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, -1, 0);
  ctx.restore();
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 30);
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawSpeedLines(ctx, race) {
  const speed = race.player.car.speed;
  if (speed < 380) return;
  const alpha = Math.min(0.35, (speed - 380) / 600);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = 2;
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + race.raceMs / 900;
    const r1 = 300 + ((i * 37) % 120);
    const r2 = r1 + 26 + speed / 22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(12, 14, 18, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, race) {
  const w = 208;
  const h = 128;
  const x = VIEW.width - w - 16;
  const y = VIEW.height - h - 16;
  panel(ctx, x, y, w, h, 0.78);
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  CENTRELINE.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px * sx, py * sy);
    else ctx.lineTo(px * sx, py * sy);
  });
  ctx.closePath();
  ctx.strokeStyle = '#c8ccd4';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#3d4148';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (const racer of race.racers) {
    ctx.fillStyle = racer.car.def.colour;
    ctx.beginPath();
    ctx.arc(racer.car.x * sx, racer.car.y * sy, racer.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (racer.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.fillStyle = '#cfd3da';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('EMBER RIDGE', x + 8, y + 14);
}

function drawHud(ctx, race) {
  const player = race.player;
  const pos = playerPosition(race);
  // Lap panel, top left.
  panel(ctx, 16, 14, 250, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(player.lap, TRACK.lapsToWin)}/${TRACK.lapsToWin}`, 30, 50);
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`P${pos}`, 196, 50);
  ctx.fillStyle = '#b9bec7';
  ctx.font = '14px sans-serif';
  ctx.fillText(`BEST ${formatTime(player.bestLapMs)}`, 30, 74);
  ctx.fillText(`LAST ${formatTime(player.lastLapMs)}`, 30, 92);
  // Time panel, top centre.
  panel(ctx, VIEW.width / 2 - 130, 14, 260, 56);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(race.raceMs), VIEW.width / 2, 52);
  // Speed panel, top right.
  panel(ctx, VIEW.width - 206, 14, 190, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(toKmh(player.car.speed)), VIEW.width - 62, 58);
  ctx.fillStyle = '#b9bec7';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('km/h', VIEW.width - 54, 58);
  ctx.fillStyle = player.car.offTrack ? '#ff9d5c' : '#7ee787';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(player.car.offTrack ? 'OFF TRACK' : 'ON TRACK', VIEW.width - 30, 88);
  drawMinimap(ctx, race);
  // Centre messages.
  if (race.message) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 6;
    ctx.strokeText(race.message, VIEW.width / 2, 190);
    ctx.fillText(race.message, VIEW.width / 2, 190);
  }
  if (race.player.offTrackMs > 800) {
    ctx.fillStyle = '#ffb454';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — press R to reset (+3s)', VIEW.width / 2, VIEW.height - 24);
  }
}

function drawCountdown(ctx, race) {
  const lights = [1, 2, 3];
  const cx = VIEW.width / 2;
  const cy = 220;
  panel(ctx, cx - 150, cy - 46, 300, 92, 0.85);
  lights.forEach((n) => {
    // The lights build up like a real gantry: one, then two, then three.
    const lit = race.countdownStep === 0 || n <= 4 - race.countdownStep;
    ctx.fillStyle = race.countdownStep === 0 ? '#37d67a' : lit ? '#ff4d4d' : '#3a1515';
    ctx.beginPath();
    ctx.arc(cx - 90 + (n - 1) * 90, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(race.countdownStep === 0 ? 'GO!' : `RACE STARTS IN ${race.countdownStep}`, cx, cy + 84);
}

function button(ctx, rect, label, primary = false) {
  ctx.fillStyle = primary ? '#e5484d' : 'rgba(255,255,255,0.12)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = primary ? '#ff8a8a' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawTitle(ctx, race, buttons) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER RIDGE', VIEW.width / 2, 108);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText('GRAND PRIX', VIEW.width / 2, 168);
  ctx.fillStyle = '#cfd3da';
  ctx.font = '18px sans-serif';
  ctx.fillText('3 laps · 4 cars · one ridge road — brake late, drift the hairpin, mind the grass', VIEW.width / 2, 204);
  // Car select cards.
  const cardW = 300;
  const gap = 24;
  const total = cardW * 3 + gap * 2;
  const x0 = (VIEW.width - total) / 2;
  CARS.forEach((car, i) => {
    const x = x0 + i * (cardW + gap);
    const y = 240;
    const selected = race.carIndex === i;
    ctx.fillStyle = selected ? 'rgba(229, 72, 77, 0.25)' : 'rgba(12, 14, 18, 0.8)';
    roundRect(ctx, x, y, cardW, 190, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#e5484d' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    // Car silhouette.
    ctx.save();
    ctx.translate(x + cardW / 2, y + 62);
    ctx.fillStyle = car.dark;
    roundRect(ctx, -52, -16, 104, 32, 9);
    ctx.fill();
    ctx.fillStyle = car.colour;
    roundRect(ctx, -50, -14, 100, 28, 9);
    ctx.fill();
    ctx.fillStyle = '#20242c';
    roundRect(ctx, -12, -9, 26, 18, 4);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(car.name, x + cardW / 2, y + 122);
    ctx.fillStyle = '#b9bec7';
    ctx.font = '14px sans-serif';
    ctx.fillText(car.blurb, x + cardW / 2, y + 146);
    ctx.font = '13px sans-serif';
    ctx.fillText(`Top ${toKmh(car.topSpeed)} km/h · Grip ${car.grip.toFixed(1)}`, x + cardW / 2, y + 170);
    buttons.push({ id: `car-${i}`, x, y, w: cardW, h: 190 });
  });
  const start = { x: VIEW.width / 2 - 150, y: 470, w: 300, h: 58 };
  button(ctx, start, 'START RACE  ▶', true);
  buttons.push({ id: 'start', ...start });
  ctx.fillStyle = '#9aa0aa';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Drive: W A S D or Arrow keys · Drift: Space · Reset: R · Pause: P · Click the buttons with the mouse', VIEW.width / 2, 566);
  ctx.fillText('Grass slows you down. The hairpin at the far end rewards braking early.', VIEW.width / 2, 590);
}

function drawFinish(ctx, race, buttons) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const pos = playerPosition(race);
  const w = 560;
  const x = (VIEW.width - w) / 2;
  const y = 100;
  panel(ctx, x, y, w, 470, 0.92);
  const won = pos === 1;
  ctx.fillStyle = won ? '#ffd43b' : '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'YOU WIN!' : `FINISH — P${pos}`, VIEW.width / 2, y + 58);
  ctx.fillStyle = '#cfd3da';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Total time ${formatTime(race.player.finishMs)} · Best lap ${formatTime(race.player.bestLapMs)}`, VIEW.width / 2, y + 88);
  const order = positions(race);
  ctx.font = '17px monospace';
  ctx.textAlign = 'left';
  order.forEach((racer, i) => {
    const rowY = y + 132 + i * 34;
    ctx.fillStyle = racer.isPlayer ? '#ffd43b' : '#e8eaee';
    ctx.fillText(`P${i + 1}`, x + 28, rowY);
    ctx.fillText(racer.isPlayer ? 'YOU' : racer.name.toUpperCase(), x + 90, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(racer.finished ? formatTime(racer.finishMs) : 'DNF', x + w - 150, rowY);
    ctx.fillText(racer.bestLapMs == null ? '—' : formatTime(racer.bestLapMs), x + w - 28, rowY);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#9aa0aa';
  ctx.font = '14px sans-serif';
  ctx.fillText('Your laps:', x + 28, y + 296);
  race.player.laps.forEach((lap, i) => {
    ctx.fillStyle = lap === race.player.bestLapMs ? '#7ee787' : '#cfd3da';
    ctx.fillText(`Lap ${i + 1}  ${formatTime(lap)}`, x + 28, y + 322 + i * 22);
  });
  const again = { x: VIEW.width / 2 - 240, y: y + 396, w: 220, h: 52 };
  const change = { x: VIEW.width / 2 + 20, y: y + 396, w: 220, h: 52 };
  button(ctx, again, 'RACE AGAIN', true);
  button(ctx, change, 'CHANGE CAR');
  buttons.push({ id: 'again', ...again }, { id: 'change-car', ...change });
}

function drawPaused(ctx, race, buttons) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.width / 2, 300);
  ctx.fillStyle = '#cfd3da';
  ctx.font = '18px sans-serif';
  ctx.fillText('Press P to resume, or restart from the grid', VIEW.width / 2, 340);
  const restart = { x: VIEW.width / 2 - 120, y: 380, w: 240, h: 52 };
  button(ctx, restart, 'RESTART RACE', true);
  buttons.push({ id: 'restart', ...restart });
}

/**
 * Draw one frame. `camera` is { x, y, zoom, overview } in world pixels.
 * Returns the buttons drawn this frame, for click handling.
 */
export function drawFrame(ctx, race, camera) {
  const buttons = [];
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  if (camera.overview) {
    const zoom = Math.min(VIEW.width / WORLD.width, VIEW.height / WORLD.height) * 0.98;
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-WORLD.width / 2, -WORLD.height / 2);
  } else {
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
  }
  drawScenery(ctx);
  drawTrack(ctx);
  drawMarks(ctx, race);
  // Rivals first, player on top.
  const order = [...race.racers].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer));
  order.forEach((racer) => {
    const number = String(race.racers.indexOf(racer) + 1);
    drawCar(ctx, racer.car, racer.isPlayer, number);
  });
  ctx.restore();
  if (race.screen === 'race' || race.screen === 'paused' || race.screen === 'countdown') {
    drawSpeedLines(ctx, race);
    drawHud(ctx, race);
    if (race.screen === 'countdown') drawCountdown(ctx, race);
    if (race.screen === 'paused') drawPaused(ctx, race, buttons);
  } else if (race.screen === 'title') {
    drawHud(ctx, race);
    drawTitle(ctx, race, buttons);
  } else if (race.screen === 'finish') {
    drawHud(ctx, race);
    drawFinish(ctx, race, buttons);
  }
  return buttons;
}
