// Stone physics: sliding friction, curl from the turn, and stone-on-stone collisions.
// Pure functions over plain stone objects so the AI can simulate candidate shots.

import { PHYSICS, SHEET } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    turn: 0, // -1 or +1 while sliding, 0 at rest
    angle: Math.random() * Math.PI * 2, // handle orientation, for drawing
    spin: 0,
    inPlay: true,
    delivered: false,
    crossedHog: false,
    touchedStone: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.inPlay && stoneSpeed(s) > PHYSICS.stopSpeed);
}

// Advance every stone by dt seconds. `sweeping` is 0..1: how hard the
// sweepers are working on the delivered stone (it ramps up and eases off
// rather than switching instantly). Returns collision events.
export function stepStones(stones, dt, sweeping, deliveredId) {
  const sweepAmount = sweeping === true ? 1 : Math.min(1, Math.max(0, sweeping || 0));
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (!s.inPlay) continue;
      const speed = stoneSpeed(s);
      if (speed <= 0) continue;
      const isDelivered = s.id === deliveredId;
      const swept = isDelivered ? sweepAmount : 0;

      // Curl: lateral acceleration perpendicular to travel, growing as the
      // stone slows. Sweeping straightens the line.
      if (s.turn !== 0 && speed > PHYSICS.stopSpeed) {
        const grip = 1 - Math.min(1, speed / 520);
        const curl =
          PHYSICS.curlAccel *
          (0.35 + 0.95 * grip) *
          (1 - swept * (1 - PHYSICS.sweptCurlFactor));
        const px = -s.vy / speed;
        const py = s.vx / speed;
        s.vx += px * curl * s.turn * h;
        s.vy += py * curl * s.turn * h;
      }

      // Friction opposes travel; sweeping melts a film of water and cuts it.
      const friction =
        PHYSICS.friction * (1 - swept * (1 - PHYSICS.sweptFrictionFactor));
      const newSpeed = Math.max(0, speed - friction * h);
      if (newSpeed === 0) {
        s.vx = 0;
        s.vy = 0;
        s.turn = 0;
        s.spin = 0;
      } else {
        s.vx *= newSpeed / speed;
        s.vy *= newSpeed / speed;
      }

      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h;
      if (s.x > SHEET.hogX) s.crossedHog = true;
    }
    resolveCollisions(stones, events);
  }
  return events;
}

function resolveCollisions(stones, events) {
  const diameter = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= diameter) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap so stones never interpenetrate.
      const overlap = (diameter - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      // Equal masses: exchange the normal component of velocity, with loss.
      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal < 0) {
        const impulse = (-relNormal * (1 + PHYSICS.restitution)) / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        // A struck stone picks up a whisper of the shooter's turn.
        if (stoneSpeed(b) > 30 && b.turn === 0) b.turn = a.turn;
        if (stoneSpeed(a) > 30 && a.turn === 0) a.turn = b.turn;
        a.touchedStone = true;
        b.touchedStone = true;
        events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: Math.min(1, -relNormal / 320) });
      }
    }
  }
}

// Stones that leave the sheet, cross the back line, or stop short of the hog
// line without touching anything are removed from play.
export function removeOutOfPlay(stones, deliveredId) {
  const removed = [];
  for (const s of stones) {
    if (!s.inPlay) continue;
    const r = SHEET.stoneRadius;
    const offSide = s.y < SHEET.top + r * 0.4 || s.y > SHEET.bottom - r * 0.4;
    const pastBack = s.x - r > SHEET.backX;
    const shortOfHog =
      s.id === deliveredId && stoneSpeed(s) === 0 && !s.crossedHog && !s.touchedStone && s.delivered;
    if (offSide || pastBack || shortOfHog) {
      s.inPlay = false;
      s.vx = 0;
      s.vy = 0;
      removed.push(s);
    }
  }
  return removed;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centerY);
}

export function inHouse(stone) {
  return stone.inPlay && distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

// In the free guard zone: between hog line and tee line, outside the house.
export function inFreeGuardZone(stone) {
  return (
    stone.inPlay &&
    stone.x > SHEET.hogX &&
    stone.x < SHEET.teeX &&
    distanceToButton(stone) > SHEET.houseRadius + SHEET.stoneRadius
  );
}

// Score the house: the team with the closest stone counts every stone of
// theirs that sits closer than the opponent's best.
export function scoreHouse(stones) {
  const counting = stones.filter(inHouse).sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (counting.length === 0) return { team: -1, points: 0, counting: [] };
  const team = counting[0].team;
  const bestOther = counting.find((s) => s.team !== team);
  const limit = bestOther ? distanceToButton(bestOther) : Infinity;
  const scored = counting.filter((s) => s.team === team && distanceToButton(s) < limit);
  return { team, points: scored.length, counting: scored };
}

// Simulate a delivery on a clone and return the resting stones. The AI uses
// this to try candidate shots without touching the real game.
export function simulateShot(stones, shot) {
  const sim = cloneStones(stones);
  const stone = makeStone(shot.team, SHEET.hackX, SHEET.centerY);
  stone.delivered = true;
  stone.turn = shot.turn;
  stone.spin = shot.turn * 0.55;
  stone.vx = Math.cos(shot.angle) * shot.speed;
  stone.vy = Math.sin(shot.angle) * shot.speed;
  sim.push(stone);
  let guard = 0;
  while (anyMoving(sim) && guard++ < 60 * 30) {
    stepStones(sim, 1 / 60, 0, stone.id);
    removeOutOfPlay(sim, stone.id);
  }
  for (const s of sim) {
    s.vx = 0;
    s.vy = 0;
  }
  removeOutOfPlay(sim, stone.id);
  return sim;
}

// The dotted preview line for the player's aim: the same physics, sampled.
export function previewPath(stones, shot) {
  const sim = cloneStones(stones);
  const stone = makeStone(shot.team, SHEET.hackX, SHEET.centerY);
  stone.delivered = true;
  stone.turn = shot.turn;
  stone.vx = Math.cos(shot.angle) * shot.speed;
  stone.vy = Math.sin(shot.angle) * shot.speed;
  sim.push(stone);
  const points = [{ x: stone.x, y: stone.y }];
  let guard = 0;
  while (anyMoving(sim) && guard++ < 60 * 30) {
    stepStones(sim, 1 / 60, 0, stone.id);
    if (guard % 4 === 0) points.push({ x: stone.x, y: stone.y });
    if (stone.touchedStone) break;
  }
  points.push({ x: stone.x, y: stone.y });
  return {
    points,
    contact: stone.touchedStone,
    contactX: stone.x,
    contactY: stone.y,
    restX: stone.x,
    restY: stone.y,
  };
}
