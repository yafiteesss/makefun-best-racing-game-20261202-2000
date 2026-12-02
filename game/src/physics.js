// Car physics: an arcade model with a velocity vector, so a car can slide.
// Steering turns the nose; grip pulls the velocity back in line with the
// nose. Grass drags, the handbrake (drift) loosens the grip and lays rubber.
import { PHYSICS, TRACK } from './config.js';
import { headingAt, nearestSample, pointAt } from './track.js';

/** A fresh car at centreline `sample` with lateral offset `side` (px). */
export function makeCar(def, sample, side) {
  const [x, y] = pointAt(sample, side);
  return {
    def,
    x,
    y,
    angle: headingAt(sample),
    vx: 0,
    vy: 0,
    speed: 0,
    sample,
    offTrack: false,
    drifting: false,
    steer: 0,
    throttle: 0,
    dustTimer: 0,
  };
}

/**
 * One physics step. `input` is { throttle: -1..1, steer: -1..1, drift }.
 * `marks` collects skid-mark segments and `dust` off-track dust puffs.
 */
export function stepCar(car, input, dt, marks, dust) {
  const def = car.def;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const sideX = -forwardY;
  const sideY = forwardX;
  const speedAlong = car.vx * forwardX + car.vy * forwardY;
  const speedSide = car.vx * sideX + car.vy * sideY;

  // Throttle and braking along the nose.
  let accel = 0;
  if (input.throttle > 0) accel = def.accel * input.throttle;
  else if (input.throttle < 0) accel = speedAlong > 20 ? -def.brake : def.accel * 0.55 * input.throttle;
  car.vx += forwardX * accel * dt;
  car.vy += forwardY * accel * dt;

  // Steering: sharper at low speed, gentler flat-out, stronger while drifting.
  const steerAuthority = 1 / (1 + Math.abs(speedAlong) / 420);
  const turnRate = def.turn * steerAuthority * (input.drift ? PHYSICS.driftTurnBoost : 1);
  const crawl = Math.min(1, Math.abs(speedAlong) / 60 + 0.25);
  car.angle += input.steer * turnRate * dt * Math.sign(speedAlong || 1) * crawl;

  // Grip: bleed off sideways velocity. Drifting loosens it, so the tail steps out.
  const grip = input.drift ? PHYSICS.driftGrip : def.grip;
  const keep = Math.max(0, 1 - grip * dt);
  const newAlong = car.vx * forwardX + car.vy * forwardY;
  const newSide = speedSide * keep;
  car.vx = forwardX * newAlong + sideX * newSide;
  car.vy = forwardY * newAlong + sideY * newSide;

  // Rolling drag, then a hard cap at the car's top speed.
  car.vx *= 1 - 0.35 * dt;
  car.vy *= 1 - 0.35 * dt;
  const top = car.offTrack ? PHYSICS.offTrackTopSpeed : def.topSpeed;
  const cap = input.throttle < 0 && speedAlong < 0 ? PHYSICS.reverseTopSpeed : top;
  const v = Math.hypot(car.vx, car.vy);
  if (v > cap) {
    car.vx *= cap / v;
    car.vy *= cap / v;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Where is the car relative to the road?
  const near = nearestSample(car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.dist > TRACK.halfWidth;
  if (car.offTrack) {
    car.vx *= 1 - PHYSICS.offTrackDrag * dt;
    car.vy *= 1 - PHYSICS.offTrackDrag * dt;
    car.dustTimer -= dt;
    if (car.dustTimer <= 0 && dust && car.speed > 60) {
      dust.push({ x: car.x, y: car.y, life: 0.5, max: 0.5 });
      car.dustTimer = PHYSICS.grassDustEvery;
    }
  }

  // Drifting lays rubber while the car slides sideways at speed.
  car.drifting = input.drift && Math.abs(speedSide) > 60 && car.speed > 120;
  if (car.drifting && marks) {
    const bx = car.x - forwardX * 12;
    const by = car.y - forwardY * 12;
    marks.push({
      x1: bx + sideX * 7,
      y1: by + sideY * 7,
      x2: bx - sideX * 7,
      y2: by - sideY * 7,
      life: 6,
    });
  }
  car.steer = input.steer;
  car.throttle = input.throttle;
}

/** Snap a car back onto the road at its nearest centreline point, stopped. */
export function resetCarToTrack(car) {
  const near = nearestSample(car.x, car.y, car.sample);
  const [x, y] = pointAt(near.index, 0);
  car.x = x;
  car.y = y;
  car.sample = near.index;
  car.angle = headingAt(near.index);
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.offTrack = false;
}
