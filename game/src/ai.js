// The rival drivers and the screenshot autopilot. A rival chases a point
// ahead on the racing line, brakes for the corner it can see coming, and
// nudges sideways to stay off the car in front; a small rubber-band keeps
// the field close for a whole race without ever deciding it. When a car is
// off the road it aims straight back at the asphalt instead of the chord
// across a corner, so nobody cuts the hairpin over the grass.
import { CENTRELINE, curvatureAt, nearestSample, pointAt } from './track.js';

/** How fast a car may take the corner at sample `i`, from its curvature. */
export function cornerSpeed(car, i, pace = 1) {
  const bend = Math.abs(curvatureAt(i));
  // A gentle sweeper lets the car run near flat-out; the hairpin demands a crawl.
  const limit = (640 / (1 + bend * 110)) * pace;
  return Math.min(car.def.topSpeed, Math.max(140, limit));
}

/**
 * Steer + throttle for a car chasing the racing line. `target` is the
 * centreline sample to aim at, `offset` the car's lateral line in px,
 * `traffic` the other cars to keep off, and `pace` a speed multiplier.
 */
export function driveToward(car, target, offset, traffic, pace = 1) {
  const n = CENTRELINE.length;
  // A short lookahead through corners so the car follows the road, not the
  // chord across it; a long one on the straights for a stable line.
  const bendAhead = Math.abs(curvatureAt((target + 20) % n));
  const look = bendAhead > 0.012 ? 14 : 26;
  let aim;
  if (car.offTrack) {
    // Rejoin the road just ahead of the nearest point.
    const near = nearestSample(car.x, car.y, car.sample).index;
    aim = pointAt((near + 8) % n, 0);
  } else {
    aim = pointAt((target + look) % n, offset);
  }
  const dx = aim[0] - car.x;
  const dy = aim[1] - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  let steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Ease off the car ahead: drift to the side with more room.
  if (traffic) {
    for (const other of traffic) {
      if (other === car) continue;
      const ox = other.x - car.x;
      const oy = other.y - car.y;
      const ahead = ox * Math.cos(car.angle) + oy * Math.sin(car.angle);
      const side = -ox * Math.sin(car.angle) + oy * Math.cos(car.angle);
      if (ahead > 0 && ahead < 70 && Math.abs(side) < 40) {
        steer += side > 0 ? -0.35 : 0.35;
        steer = Math.max(-1, Math.min(1, steer));
      }
    }
  }

  const cornerAt = Math.min(
    cornerSpeed(car, (target + 12) % n, pace),
    cornerSpeed(car, (target + 26) % n, pace),
  );
  const throttle = car.offTrack ? 1 : car.speed < cornerAt ? 1 : -0.7;
  return { throttle, steer, drift: false };
}

/**
 * A rival's input for this step. The rubber-band compares the rival's lap
 * progress with the player's: a rival a long way behind gains pace, one a
 * long way ahead loses a little, so the field stays close.
 */
export function rivalInput(rival, player, others) {
  const n = CENTRELINE.length;
  const ahead = nearestSample(rival.car.x, rival.car.y, rival.car.sample).index;
  let gap = player.car.sample - rival.car.sample;
  if (gap > n / 2) gap -= n;
  if (gap < -n / 2) gap += n;
  const pace = 1 + Math.max(-0.12, Math.min(0.12, gap * 0.0003));
  return driveToward(rival.car, ahead, rival.offset, others, pace);
}

/**
 * The screenshot autopilot: drives the player car like a decent human — full
 * throttle on the straights, braking into corners, holding the racing line —
 * so staged scenes are frames a real race actually produces.
 */
export function autopilotInput(car, others) {
  const ahead = nearestSample(car.x, car.y, car.sample).index;
  return driveToward(car, ahead, 0, others);
}
