// Sheet geometry and tuning constants for Hammer & House.
// The sheet is drawn top-down in canvas pixels: hack on the left, house on the right.

export const VIEW = { width: 1280, height: 560 };

export const SHEET = {
  left: 34,
  right: 1246,
  top: 64,
  bottom: 496,
  centerY: 280,
  hackX: 128,
  hogX: 436,
  teeX: 1052,
  backX: 1224,
  houseRadius: 150,
  stoneRadius: 21,
};

export const TEAMS = [
  {
    id: 'you',
    name: 'You',
    club: 'Harbor',
    handle: '#d94f3d',
    handleDark: '#a83a2c',
    accent: '#f2a65a',
  },
  {
    id: 'ai',
    name: 'Frost AI',
    club: 'Frost',
    handle: '#2e6fb7',
    handleDark: '#1f4f85',
    accent: '#7fc4e8',
  },
];

export const RULES = {
  stonesPerTeam: 6,
  endsInMatch: 4,
  freeGuardDeliveries: 4,
};

// Weight is the player's 0..100 dial; it maps to a release speed in px/s.
// The presets sit in the forgiving middle of the dial: a first-time player
// who calls Draw and aims at the broom should finish near the house.
export const WEIGHT = {
  minSpeed: 110,
  maxSpeed: 430,
  guard: 33,
  draw: 45,
  takeout: 76,
};

export const PHYSICS = {
  friction: 35, // px/s^2 on clean ice
  sweptFrictionFactor: 0.52,
  curlAccel: 3.6, // peak lateral acceleration from the turn, px/s^2
  sweptCurlFactor: 0.42,
  restitution: 0.93,
  stopSpeed: 4.5,
};

// A gentle S-curve: the dial is finer around guard/draw/take-out weights
// (where a point or two decides the shot) and coarser at the extremes.
function weightCurve(t) {
  return t + (0.12 / (2 * Math.PI)) * Math.sin(2 * Math.PI * t);
}

export function weightToSpeed(weight) {
  const t = Math.min(100, Math.max(0, weight)) / 100;
  return WEIGHT.minSpeed + (WEIGHT.maxSpeed - WEIGHT.minSpeed) * weightCurve(t);
}

export function speedToWeight(speed) {
  const target = Math.min(
    1,
    Math.max(0, (speed - WEIGHT.minSpeed) / (WEIGHT.maxSpeed - WEIGHT.minSpeed)),
  );
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (weightCurve(mid) < target) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 100;
}

// Rough stopping distance for a weight, used by the weight dial labels.
export function carryDistance(weight) {
  const v = weightToSpeed(weight);
  return (v * v) / (2 * PHYSICS.friction);
}
