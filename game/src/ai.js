// The Frost AI skip: it tries candidate draws, guards and take-outs through
// the real physics, scores the resulting house, and calls the best shot.

import { SHEET, WEIGHT, weightToSpeed } from './config.js';
import {
  distanceToButton,
  inFreeGuardZone,
  inHouse,
  scoreHouse,
  simulateShot,
} from './physics.js';

// How good a resting position is for `team`, beyond the raw score: shot rock
// and guards in front of it are worth something, exposed stones less.
function evaluate(stones, team) {
  const result = scoreHouse(stones);
  let value = 0;
  if (result.team === team) value += result.points * 100;
  else if (result.team !== -1) value -= result.points * 100;

  for (const s of stones) {
    if (!s.inPlay) continue;
    const d = distanceToButton(s);
    const sign = s.team === team ? 1 : -1;
    if (inHouse(s)) value += sign * Math.max(0, 46 - d * 0.24);
    else if (inFreeGuardZone(s)) value += sign * 9;
    else if (s.x > SHEET.hogX) value += sign * 2;
  }
  // Sitting shot rock with a guard in front is the classic strong position.
  const shotRock = stones
    .filter(inHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
  if (shotRock && shotRock.team === team) {
    const guarded = stones.some(
      (s) => s.team === team && inFreeGuardZone(s) && Math.abs(s.y - shotRock.y) < 70,
    );
    if (guarded) value += 26;
  }
  return value;
}

function angleTo(x, y) {
  return Math.atan2(y - SHEET.centerY, x - SHEET.hackX);
}

// Candidate shots: draws to spots in the house, guards in front of it, and
// take-outs on the opponent's counting stones, each with both turns.
function candidates(stones, team, stonesLeft, hammerTeam) {
  const list = [];
  const tee = SHEET.teeX;
  const cy = SHEET.centerY;
  const drawSpots = [
    [tee, cy],
    [tee - 58, cy],
    [tee + 44, cy - 40],
    [tee + 44, cy + 40],
    [tee - 30, cy - 74],
    [tee - 30, cy + 74],
    [tee - 108, cy - 46],
    [tee - 108, cy + 46],
  ];
  for (const [x, y] of drawSpots) {
    for (const turn of [-1, 1]) {
      for (const w of [WEIGHT.draw - 4, WEIGHT.draw, WEIGHT.draw + 4]) {
        list.push({ kind: 'draw', angle: angleTo(x, y - turn * 26), speed: weightToSpeed(w), turn });
      }
    }
  }
  const guardSpots = [
    [tee - 238, cy],
    [tee - 238, cy - 64],
    [tee - 238, cy + 64],
    [tee - 318, cy],
  ];
  for (const [x, y] of guardSpots) {
    for (const turn of [-1, 1]) {
      list.push({ kind: 'guard', angle: angleTo(x, y - turn * 18), speed: weightToSpeed(WEIGHT.guard + 3), turn });
    }
  }
  const targets = stones
    .filter((s) => s.team !== team && s.inPlay && s.x > SHEET.hogX)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))
    .slice(0, 4);
  for (const t of targets) {
    for (const turn of [-1, 1]) {
      for (const w of [WEIGHT.takeout - 6, WEIGHT.takeout, WEIGHT.takeout + 8]) {
        // Aim a touch wide of the target so the curl brings the stone onto it.
        list.push({
          kind: 'takeout',
          angle: angleTo(t.x, t.y - turn * 30),
          speed: weightToSpeed(w),
          turn,
        });
      }
    }
  }
  // With hammer and stones running out, a blank can be worth more than one.
  if (hammerTeam === team && stonesLeft <= 2) {
    list.push({ kind: 'blank', angle: angleTo(tee, cy), speed: weightToSpeed(96), turn: 1 });
  }
  return list;
}

// Pick a shot. `skill` 0..1: higher means sharper calls and less error.
// At the default League level the skip is beatable: it usually finds a good
// line, but sometimes settles for a merely decent one and throws it with a
// human amount of wobble, so a careful player can out-play it.
export function chooseShot(stones, team, stonesLeft, hammerTeam, skill, random = Math.random) {
  const options = candidates(stones, team, stonesLeft, hammerTeam);
  const scored = [];
  for (const option of options) {
    const resting = simulateShot(stones, { ...option, team });
    let value = evaluate(resting, team);
    // Prefer keeping the house clean when we do not have hammer.
    if (hammerTeam !== team) value += option.kind === 'takeout' ? 6 : 0;
    if (hammerTeam === team && stonesLeft > 2) value += option.kind === 'guard' ? 5 : 0;
    scored.push({ ...option, value });
  }
  scored.sort((a, b) => b.value - a.value);
  let best = scored[0];
  // Judgment: weaker skips sometimes talk themselves into the second or
  // third idea instead of the best one.
  const settleChance = (1 - skill) * 0.38;
  if (scored.length > 2 && random() < settleChance) {
    const pool = scored.slice(1, Math.min(5, scored.length));
    best = pool[Math.floor(random() * pool.length)];
  }
  // Execution error: the skip calls it, the thrower is human.
  const wobble = (1 - skill) * 0.016;
  best = { ...best };
  best.angle += (random() * 2 - 1) * wobble;
  best.speed *= 1 + (random() * 2 - 1) * (1 - skill) * 0.065;
  return best;
}

export function describeShot(shot) {
  if (shot.kind === 'takeout') return 'Frost calls the take-out';
  if (shot.kind === 'guard') return 'Frost puts up a guard';
  if (shot.kind === 'blank') return 'Frost plays for the blank';
  return 'Frost draws to the house';
}
