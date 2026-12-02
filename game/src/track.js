// The circuit: a closed Catmull-Rom spline through the control points in
// config.js, sampled into a dense centreline. Everything that needs to know
// where the road is — physics, lap counting, the AI racing line, the minimap
// — reads the samples here, never the raw control points.
import { TRACK, TRACK_POINTS } from './config.js';

/** One Catmull-Rom segment between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed spline into TRACK.samples evenly spaced centre points. */
function sampleCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const per = TRACK.samples / n;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k += 1) out.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  return out;
}

export const CENTRELINE = sampleCentreline();

/** Heading (radians) of the centreline at sample `i` (any integer, wraps). */
export function headingAt(i) {
  const n = CENTRELINE.length;
  const idx = ((i % n) + n) % n;
  const a = CENTRELINE[(idx - 1 + n) % n];
  const b = CENTRELINE[(idx + 1) % n];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** Curvature at sample `i`: how sharply the road bends, in radians per sample. */
export function curvatureAt(i) {
  const n = CENTRELINE.length;
  let d = headingAt((i + 4) % n) - headingAt((i - 4 + n) % n);
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d / 8;
}

/**
 * The nearest centreline sample to (x, y), searching outward from a hint so
 * a car is never snapped across the track. Returns { index, dist } where
 * dist is the distance from the centreline in px.
 */
export function nearestSample(x, y, hint = 0) {
  const n = CENTRELINE.length;
  let best = hint % n;
  let bestD = Infinity;
  // Coarse sweep first (every 8th sample), then refine around the winner.
  for (let i = 0; i < n; i += 8) {
    const dx = CENTRELINE[i][0] - x;
    const dy = CENTRELINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  for (let k = -10; k <= 10; k += 1) {
    const i = (best + k + n) % n;
    const dx = CENTRELINE[i][0] - x;
    const dy = CENTRELINE[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** True when (x, y) is on the asphalt (within the track half-width). */
export function onTrack(x, y, hint = 0) {
  return nearestSample(x, y, hint).dist <= TRACK.halfWidth;
}

/** The start/finish line sits at sample 0; gates split the lap evenly. */
export function gateIndex(gate) {
  return Math.floor((gate * CENTRELINE.length) / TRACK.gates) % CENTRELINE.length;
}

/**
 * Signed progress of sample `index` past `from`, in samples, wrapping the
 * lap: positive means forward along the track, negative means backwards.
 */
export function progressDelta(from, index) {
  const n = CENTRELINE.length;
  let d = (index - from + n) % n;
  if (d > n / 2) d -= n;
  return d;
}

/** A point on the centreline offset sideways by `side` px (positive = left). */
export function pointAt(index, side = 0) {
  const p = CENTRELINE[((index % CENTRELINE.length) + CENTRELINE.length) % CENTRELINE.length];
  const h = headingAt(index);
  return [p[0] + Math.cos(h + Math.PI / 2) * side, p[1] + Math.sin(h + Math.PI / 2) * side];
}
