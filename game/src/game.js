// Match state and rules: ends, hammer, delivery order, free guard zone,
// scoring and the win. Rendering and input live elsewhere.

import { RULES, SHEET } from './config.js';
import {
  anyMoving,
  cloneStones,
  inFreeGuardZone,
  makeStone,
  removeOutOfPlay,
  scoreHouse,
  stepStones,
  stoneSpeed,
} from './physics.js';

export const PHASE = {
  aiming: 'aiming',
  sliding: 'sliding',
  endBreak: 'endBreak',
  matchOver: 'matchOver',
};

export class CurlingMatch {
  constructor() {
    this.reset();
  }

  reset() {
    this.end = 1;
    this.endsTotal = RULES.endsInMatch;
    this.scores = [0, 0];
    this.endScores = []; // per end: [you, ai] or null while unplayed
    this.hammerTeam = 1; // Frost holds hammer first; you throw first stone
    this.stones = [];
    this.thrown = [0, 0];
    this.phase = PHASE.aiming;
    this.deliveredId = null;
    this.snapshotBeforeShot = null;
    this.guardsBeforeShot = [];
    this.lastEndResult = null;
    this.winner = -1;
    this.message = 'Your stone. Call the shot, set the weight, let it go.';
  }

  get currentTeam() {
    const total = this.thrown[0] + this.thrown[1];
    const firstTeam = 1 - this.hammerTeam;
    return total % 2 === 0 ? firstTeam : this.hammerTeam;
  }

  stonesLeft(team) {
    return RULES.stonesPerTeam - this.thrown[team];
  }

  get endComplete() {
    return this.thrown[0] >= RULES.stonesPerTeam && this.thrown[1] >= RULES.stonesPerTeam;
  }

  // Release a stone for the current team.
  deliver(angle, speed, turn) {
    const team = this.currentTeam;
    this.snapshotBeforeShot = cloneStones(this.stones);
    const deliveryNumber = this.thrown[0] + this.thrown[1] + 1;
    this.guardsBeforeShot =
      deliveryNumber <= RULES.freeGuardDeliveries
        ? this.stones.filter((s) => s.team !== team && inFreeGuardZone(s)).map((s) => s.id)
        : [];
    const stone = makeStone(team, SHEET.hackX, SHEET.centerY);
    stone.delivered = true;
    stone.turn = turn;
    stone.spin = turn * 0.55;
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    this.stones.push(stone);
    this.thrown[team]++;
    this.deliveredId = stone.id;
    this.phase = PHASE.sliding;
    return stone;
  }

  // Advance the slide. Returns collision events for sound and effects.
  update(dt, sweeping) {
    if (this.phase !== PHASE.sliding) return [];
    const events = stepStones(this.stones, dt, sweeping, this.deliveredId);
    removeOutOfPlay(this.stones, this.deliveredId);
    if (!anyMoving(this.stones)) this.settleShot();
    return events;
  }

  deliveredStone() {
    return this.stones.find((s) => s.id === this.deliveredId) || null;
  }

  settleShot() {
    for (const s of this.stones) {
      s.vx = 0;
      s.vy = 0;
      s.turn = 0;
      s.spin = 0;
    }
    removeOutOfPlay(this.stones, this.deliveredId);

    // Free guard zone: an opponent guard removed during the first four
    // deliveries is restored and the delivered stone is taken off.
    const violated = this.guardsBeforeShot.some((id) => {
      const now = this.stones.find((s) => s.id === id);
      return !now || !now.inPlay;
    });
    if (violated && this.snapshotBeforeShot) {
      this.stones = this.snapshotBeforeShot;
      this.message = 'Free guard zone: that guard goes back, and the shooter comes off.';
    }

    this.deliveredId = null;
    if (this.endComplete) {
      this.finishEnd();
    } else {
      this.phase = PHASE.aiming;
      const team = this.currentTeam;
      this.message =
        team === 0
          ? `${this.stonesLeft(0)} stones left for you. ${this.hammerTeam === 0 ? 'You hold the hammer.' : 'Frost holds the hammer.'}`
          : 'Frost to play…';
    }
  }

  finishEnd() {
    const result = scoreHouse(this.stones);
    const row = [0, 0];
    if (result.team !== -1) {
      row[result.team] = result.points;
      this.scores[result.team] += result.points;
      // The scoring team gives up the hammer; a blank end keeps it.
      this.hammerTeam = 1 - result.team;
    }
    this.endScores[this.end - 1] = row;
    this.lastEndResult = { end: this.end, ...result };

    const played = this.end;
    const decided =
      played >= this.endsTotal && this.scores[0] !== this.scores[1];
    if (decided) {
      this.winner = this.scores[0] > this.scores[1] ? 0 : 1;
      this.phase = PHASE.matchOver;
      this.message =
        this.winner === 0
          ? `You take the match ${this.scores[0]}–${this.scores[1]}. The club trophy is yours.`
          : `Frost takes it ${this.scores[1]}–${this.scores[0]}. Shake hands and run it back.`;
    } else {
      this.phase = PHASE.endBreak;
      if (played >= this.endsTotal) this.endsTotal++; // tied: extra end
      this.message =
        result.team === -1
          ? `Blank end. Hammer stays with ${this.hammerTeam === 0 ? 'you' : 'Frost'}.`
          : `${result.team === 0 ? 'You score' : 'Frost scores'} ${result.points} in end ${played}.`;
    }
  }

  nextEnd() {
    this.end++;
    this.stones = [];
    this.thrown = [0, 0];
    this.deliveredId = null;
    this.phase = PHASE.aiming;
    this.message = `End ${this.end}. ${this.hammerTeam === 0 ? 'You hold the hammer — last stone is yours.' : 'Frost holds the hammer.'}`;
  }

  countingIds() {
    return new Set(scoreHouse(this.stones).counting.map((s) => s.id));
  }

  liveScore() {
    return scoreHouse(this.stones);
  }

  deliveredSpeed() {
    const stone = this.deliveredStone();
    return stone ? stoneSpeed(stone) : 0;
  }
}
