// Ember Ridge Grand Prix — configuration: world size, the circuit's control
// points, the three selectable cars and the race rules. Everything the other
// modules need to agree on lives here, so a tweak lands in one place.
export const WORLD = { width: 1800, height: 1100 };

// The circuit, drawn clockwise from the start straight. A closed Catmull-Rom
// spline through these points gives the track its shape: a long start
// straight, a fast right-hand kink, a technical top section, an S-curve and
// a tight hairpin that rewards braking early. The list starts mid-straight,
// so sample 0 — the start/finish line — sits on the straight, and the
// bottom-left corner is rounded over three points, never a cusp.
export const TRACK_POINTS = [
  [700, 890],
  [1200, 885],
  [1560, 860],
  [1680, 760],
  [1690, 600],
  [1600, 470],
  [1420, 380],
  [1150, 340],
  [860, 350],
  [660, 410],
  [540, 520],
  [430, 610],
  [370, 730],
  [320, 810],
  [310, 865],
  [420, 888],
];

export const TRACK = {
  halfWidth: 58,
  kerbWidth: 10,
  samples: 720,
  gates: 8,
  lapsToWin: 3,
};

// Three cars that play differently: the balanced all-rounder, the fast but
// twitchy sprinter, and the grippy cornering car. Speeds are in px/s; the
// HUD converts them to km/h.
export const CARS = [
  {
    id: 'ember',
    name: 'Ember GT',
    colour: '#e5484d',
    dark: '#8f1d20',
    topSpeed: 560,
    accel: 330,
    brake: 620,
    grip: 3.4,
    turn: 2.9,
    blurb: 'Balanced all-rounder',
  },
  {
    id: 'comet',
    name: 'Comet S',
    colour: '#3e7bfa',
    dark: '#1d3f8f',
    topSpeed: 610,
    accel: 300,
    brake: 580,
    grip: 2.7,
    turn: 2.6,
    blurb: 'Fastest on the straight, loose in corners',
  },
  {
    id: 'moss',
    name: 'Moss R',
    colour: '#2f9e44',
    dark: '#14532d',
    topSpeed: 520,
    accel: 360,
    brake: 680,
    grip: 4.4,
    turn: 3.4,
    blurb: 'Grips hard, brakes latest',
  },
];

// Rivals drive the same three cars in different liveries.
export const RIVALS = [
  { name: 'Vex', car: 1, offset: -26 },
  { name: 'Juno', car: 2, offset: 22 },
  { name: 'Pip', car: 0, offset: 0, livery: { colour: '#f2c531', dark: '#8a6d1a' } },
];

export const PHYSICS = {
  step: 1 / 60,
  offTrackDrag: 1.9,
  offTrackTopSpeed: 190,
  grassDustEvery: 0.09,
  reverseTopSpeed: 140,
  driftGrip: 1.15,
  driftTurnBoost: 1.35,
  wallBounce: 0.35,
};

export const RACE = {
  countdownStepMs: 800,
  resetPenaltyMs: 3000,
  maxRaceMs: 10 * 60 * 1000,
};

export const VIEW = { width: 1280, height: 720 };
