// Boot and wiring: input, the frame loop, AI turns, the scoreboard DOM,
// and staged scenes for screenshots (?shot=cover|aim|end|last).

import { SHEET, TEAMS, VIEW, WEIGHT, weightToSpeed } from './config.js';
import { CurlingMatch, PHASE } from './game.js';
import { makeStone, previewPath } from './physics.js';
import { chooseShot, describeShot } from './ai.js';
import {
  drawAimPreview,
  drawBrushTrail,
  drawCountingRings,
  drawParticles,
  drawSkip,
  drawStone,
  drawSweeper,
  nearestStoneLabel,
  renderIce,
} from './render.js';
import { RinkAudio } from './audio.js';

const canvas = document.getElementById('sheet');
const ctx = canvas.getContext('2d');
const ice = renderIce();
const match = new CurlingMatch();
const audio = new RinkAudio();

const els = {
  message: document.getElementById('message'),
  weight: document.getElementById('weight'),
  weightValue: document.getElementById('weight-value'),
  deliver: document.getElementById('deliver'),
  sweep: document.getElementById('sweep'),
  banner: document.getElementById('banner'),
  bannerTitle: document.getElementById('banner-title'),
  bannerText: document.getElementById('banner-text'),
  bannerButton: document.getElementById('banner-button'),
  difficulty: document.getElementById('difficulty'),
  sound: document.getElementById('sound'),
  endLabel: document.getElementById('end-label'),
  hammerLabel: document.getElementById('hammer-label'),
  stonesLabel: document.getElementById('stones-label'),
  scoreHead: document.getElementById('score-head'),
  scoreRows: [document.getElementById('score-you'), document.getElementById('score-ai')],
};

const aim = {
  angle: 0, // radians from the hack, 0 = straight down the centre line
  angleTarget: 0, // where the pointer wants the line; angle eases toward it
  turn: 1,
  weight: WEIGHT.draw,
};

let sweeping = false;
let sweepPower = 0; // 0..1, ramps up while held and eases off on release
let aiTimer = null;
let brushTrail = [];
let particles = [];
let shake = 0;
let lastTime = performance.now();
let elapsed = 0;

function playerAiming() {
  return match.phase === PHASE.aiming && match.currentTeam === 0;
}

function currentPreview() {
  if (!playerAiming()) return null;
  return previewPath(match.stones, {
    team: 0,
    angle: aim.angle,
    speed: weightToSpeed(aim.weight),
    turn: aim.turn,
  });
}

function setWeight(weight) {
  aim.weight = Math.min(100, Math.max(0, Math.round(weight * 2) / 2));
  els.weight.value = String(aim.weight);
  els.weightValue.textContent =
    aim.weight % 1 === 0 ? String(aim.weight) : aim.weight.toFixed(1);
}

function setAimAngle(angle) {
  aim.angleTarget = Math.min(0.16, Math.max(-0.16, angle));
}

function spawnReleaseRing(team) {
  particles.push({
    ring: true,
    x: SHEET.hackX,
    y: SHEET.centerY,
    radius: SHEET.stoneRadius,
    color: TEAMS[team].handle,
    age: 0,
    life: 0.55,
  });
}

function spawnImpact(event) {
  const count = Math.round(6 + event.strength * 16);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 26 + Math.random() * (60 + event.strength * 130);
    particles.push({
      x: event.x,
      y: event.y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 18,
      radius: 1 + Math.random() * 2.2,
      color: Math.random() > 0.35 ? '#ffffff' : '#cfeaf8',
      age: 0,
      life: 0.35 + Math.random() * 0.4,
    });
  }
  shake = Math.min(3.2, shake + event.strength * 3);
}

function setTurn(turn) {
  aim.turn = turn;
  document.getElementById('turn-left').classList.toggle('active', turn === -1);
  document.getElementById('turn-right').classList.toggle('active', turn === 1);
}

function setCall(call) {
  document.querySelectorAll('#shot-call button').forEach((b) => {
    b.classList.toggle('active', b.dataset.call === call);
  });
  if (call === 'guard') setWeight(WEIGHT.guard);
  if (call === 'draw') setWeight(WEIGHT.draw);
  if (call === 'takeout') setWeight(WEIGHT.takeout);
}

function refreshScoreboard() {
  const head = ['<th class="team-name">End</th>'];
  for (let e = 1; e <= match.endsTotal; e++) {
    head.push(`<th class="${e === match.end ? 'current-end' : ''}">${e}</th>`);
  }
  head.push('<th>Total</th>');
  els.scoreHead.innerHTML = head.join('');
  for (let team = 0; team < 2; team++) {
    const cells = [
      `<th class="team-name"><i class="dot ${team === 0 ? 'you' : 'ai'}"></i>${team === 0 ? 'You · Harbor' : 'Frost AI'}${match.hammerTeam === team ? ' 🔨' : ''}</th>`,
    ];
    for (let e = 1; e <= match.endsTotal; e++) {
      const row = match.endScores[e - 1];
      const value = row ? String(row[team]) : '·';
      cells.push(`<td class="${e === match.end ? 'current-end' : ''}">${value}</td>`);
    }
    cells.push(`<td class="total">${match.scores[team]}</td>`);
    els.scoreRows[team].innerHTML = cells.join('');
  }
  els.endLabel.textContent = `End ${match.end} of ${match.endsTotal}`;
  els.hammerLabel.textContent = `Hammer: ${match.hammerTeam === 0 ? 'You' : 'Frost AI'} (last stone)`;
  els.stonesLabel.textContent = `Stones left: you ${match.stonesLeft(0)} · Frost ${match.stonesLeft(1)}`;
  els.message.textContent = match.message;
  els.deliver.hidden = !playerAiming();
  els.sweep.hidden = match.phase !== PHASE.sliding;
}

function showBanner() {
  if (match.phase === PHASE.endBreak) {
    const r = match.lastEndResult;
    els.bannerTitle.textContent =
      r.team === -1 ? 'Blank end' : `${TEAMS[r.team].club} scores ${r.points}`;
    els.bannerText.textContent = `After end ${r.end}: You ${match.scores[0]} — ${match.scores[1]} Frost. Hammer with ${match.hammerTeam === 0 ? 'you' : 'Frost'}.`;
    els.bannerButton.textContent = `Start end ${match.end + 1}`;
    els.banner.hidden = false;
  } else if (match.phase === PHASE.matchOver) {
    els.bannerTitle.textContent = match.winner === 0 ? 'You win the match' : 'Frost wins the match';
    els.bannerText.textContent = `Final score: You ${match.scores[0]} — ${match.scores[1]} Frost, over ${match.end} ends.`;
    els.bannerButton.textContent = 'Play again';
    els.banner.hidden = false;
  } else {
    els.banner.hidden = true;
  }
}

function afterShotSettles() {
  refreshScoreboard();
  showBanner();
  if (
    (match.phase === PHASE.endBreak || match.phase === PHASE.matchOver) &&
    match.lastEndResult &&
    match.lastEndResult.team === 0
  ) {
    audio.chime(match.lastEndResult.points);
  }
  if (match.phase === PHASE.aiming && match.currentTeam === 1) scheduleAi();
}

function scheduleAi() {
  clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    if (match.phase !== PHASE.aiming || match.currentTeam !== 1) return;
    const skill = Number(els.difficulty.value);
    const shot = chooseShot(match.stones, 1, match.stonesLeft(1), match.hammerTeam, skill);
    match.message = `${describeShot(shot)}…`;
    refreshScoreboard();
    aiTimer = setTimeout(() => {
      if (match.phase !== PHASE.aiming || match.currentTeam !== 1) return;
      audio.ensure();
      audio.release();
      match.deliver(shot.angle, shot.speed, shot.turn);
      spawnReleaseRing(1);
      refreshScoreboard();
    }, 650);
  }, 700);
}

function deliverPlayerStone() {
  if (!playerAiming()) return;
  audio.ensure();
  audio.release();
  // Deliver on the line the player sees, not a half-eased one.
  aim.angle = aim.angleTarget;
  match.deliver(aim.angle, weightToSpeed(aim.weight), aim.turn);
  spawnReleaseRing(0);
  match.message = 'Stone away — hold to sweep it home.';
  refreshScoreboard();
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  // Aim eases toward the pointer so the preview glides instead of jittering.
  const ease = 1 - Math.exp(-dt * 14);
  aim.angle += (aim.angleTarget - aim.angle) * ease;
  if (Math.abs(aim.angleTarget - aim.angle) < 0.00004) aim.angle = aim.angleTarget;

  // Sweeping builds and fades like real brushwork, not a switch.
  const sweepTarget = sweeping && match.phase === PHASE.sliding ? 1 : 0;
  const sweepRate = sweepTarget > sweepPower ? 5.5 : 3.2;
  sweepPower += Math.sign(sweepTarget - sweepPower) * Math.min(
    Math.abs(sweepTarget - sweepPower),
    sweepRate * dt,
  );
  els.sweep.classList.toggle('sweeping', sweepPower > 0.35);

  const wasSliding = match.phase === PHASE.sliding;
  const events = match.update(dt, sweepPower);
  for (const e of events) {
    if (e.type === 'hit') {
      audio.clack(e.strength);
      spawnImpact(e);
    }
  }
  if (wasSliding && match.phase !== PHASE.sliding) afterShotSettles();

  for (const p of particles) {
    p.age += dt;
    if (p.ring) p.radius += dt * 120;
    else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.vx *= 1 - dt * 2.2;
    }
  }
  particles = particles.filter((p) => p.age < p.life);
  shake = Math.max(0, shake - dt * 9);

  const delivered = match.deliveredStone();
  if (delivered && sweepPower > 0.25 && match.deliveredSpeed() > 24) {
    const speed = match.deliveredSpeed();
    brushTrail.push({
      x: delivered.x + (delivered.vx / speed) * 30,
      y: delivered.y + (delivered.vy / speed) * 30,
      dx: delivered.vx / speed,
      dy: delivered.vy / speed,
      age: 0,
      spray: [
        [(Math.random() - 0.5) * 44, (Math.random() - 0.5) * 30],
        [(Math.random() - 0.5) * 44, (Math.random() - 0.5) * 30],
        [(Math.random() - 0.5) * 44, (Math.random() - 0.5) * 30],
      ],
    });
  }
  for (const mark of brushTrail) mark.age += dt;
  brushTrail = brushTrail.filter((m) => m.age < 2.6);

  audio.update(match.deliveredSpeed(), match.phase === PHASE.sliding ? sweepPower : 0);
  draw();
  requestAnimationFrame(frame);
}

function draw() {
  ctx.save();
  if (shake > 0.05) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  ctx.drawImage(ice, 0, 0, VIEW.width, VIEW.height);
  drawBrushTrail(ctx, brushTrail);

  const preview = currentPreview();
  if (preview) drawAimPreview(ctx, preview, 0, elapsed);

  // The skip of the throwing team stands in the house with the target broom.
  if (match.phase === PHASE.aiming || match.phase === PHASE.sliding) {
    const targetY = SHEET.centerY + Math.tan(aim.angle) * (SHEET.teeX - SHEET.hackX);
    drawSkip(ctx, match.currentTeam, match.currentTeam === 0 ? targetY : SHEET.centerY);
  }

  drawCountingRings(ctx, match.stones, match.countingIds(), elapsed);
  const delivered = match.deliveredStone();
  for (const stone of match.stones) {
    if (stone.inPlay) drawStone(ctx, stone, delivered && stone.id === delivered.id);
  }
  if (delivered && sweepPower > 0.2) drawSweeper(ctx, delivered, elapsed, delivered.team);
  if (playerAiming()) {
    // The stone waiting in the hack.
    drawStone(ctx, { x: SHEET.hackX, y: SHEET.centerY, team: 0, angle: aim.turn * 0.5 }, true);
  }
  drawParticles(ctx, particles);
  nearestStoneLabel(ctx, match.stones);
  ctx.restore();
}

// ---- Input ---------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

canvas.addEventListener('pointermove', (event) => {
  if (!playerAiming()) return;
  const p = canvasPoint(event);
  const angle = Math.atan2(p.y - SHEET.centerY, Math.max(60, p.x - SHEET.hackX));
  // Hold Shift for a fine-adjust gear when threading a guard.
  if (event.shiftKey) setAimAngle(aim.angleTarget + (angle - aim.angleTarget) * 0.22);
  else setAimAngle(angle);
});

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  if (playerAiming()) {
    deliverPlayerStone();
  } else if (match.phase === PHASE.sliding) {
    sweeping = true;
    canvas.setPointerCapture(event.pointerId);
  }
});

window.addEventListener('pointerup', () => {
  sweeping = false;
});

els.weight.addEventListener('input', () => setWeight(Number(els.weight.value)));
document.querySelectorAll('#shot-call button').forEach((b) => {
  b.addEventListener('click', () => setCall(b.dataset.call));
});
document.getElementById('turn-left').addEventListener('click', () => setTurn(-1));
document.getElementById('turn-right').addEventListener('click', () => setTurn(1));
els.deliver.addEventListener('click', deliverPlayerStone);
els.sweep.addEventListener('pointerdown', () => {
  audio.ensure();
  sweeping = true;
});
els.sweep.addEventListener('pointerup', () => {
  sweeping = false;
});
els.bannerButton.addEventListener('click', () => {
  audio.ensure();
  if (match.phase === PHASE.endBreak) {
    match.nextEnd();
    brushTrail = [];
    refreshScoreboard();
    showBanner();
    if (match.currentTeam === 1) scheduleAi();
  } else if (match.phase === PHASE.matchOver) {
    restart();
  }
});
document.getElementById('restart').addEventListener('click', restart);
els.sound.addEventListener('click', () => {
  audio.ensure();
  els.sound.textContent = audio.toggleMute() ? 'Sound off' : 'Sound on';
});

function restart() {
  clearTimeout(aiTimer);
  match.reset();
  brushTrail = [];
  sweeping = false;
  setCall('draw');
  setTurn(1);
  aim.angle = 0;
  aim.angleTarget = 0;
  particles = [];
  sweepPower = 0;
  refreshScoreboard();
  showBanner();
}

window.addEventListener('keydown', (event) => {
  if (event.repeat && event.code !== 'Space') {
    // Arrow keys may repeat for fine aim; other keys may not.
    if (!event.code.startsWith('Arrow')) return;
  }
  switch (event.code) {
    case 'ArrowLeft':
      setAimAngle(aim.angleTarget - (event.shiftKey ? 0.0006 : 0.0022));
      event.preventDefault();
      break;
    case 'ArrowRight':
      setAimAngle(aim.angleTarget + (event.shiftKey ? 0.0006 : 0.0022));
      event.preventDefault();
      break;
    case 'ArrowUp':
      setWeight(aim.weight + (event.shiftKey ? 0.5 : 1));
      event.preventDefault();
      break;
    case 'ArrowDown':
      setWeight(aim.weight - (event.shiftKey ? 0.5 : 1));
      event.preventDefault();
      break;
    case 'KeyZ':
      setTurn(-1);
      break;
    case 'KeyX':
      setTurn(1);
      break;
    case 'Digit1':
      setCall('guard');
      break;
    case 'Digit2':
      setCall('draw');
      break;
    case 'Digit3':
      setCall('takeout');
      break;
    case 'Space':
      audio.ensure();
      if (playerAiming()) deliverPlayerStone();
      else if (match.phase === PHASE.sliding) sweeping = true;
      event.preventDefault();
      break;
    case 'KeyM':
      els.sound.click();
      break;
    case 'KeyR':
      restart();
      break;
    default:
      break;
  }
});

window.addEventListener('keyup', (event) => {
  if (event.code === 'Space') sweeping = false;
});

// ---- Staged scenes for screenshots ---------------------------------------
// ?shot=cover|aim|end|last puts a real mid-game position on the sheet so the
// entry screenshots show the game itself, brush trail and all.

function place(team, x, y, angle = 0.6) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.crossedHog = true;
  stone.angle = angle;
  match.stones.push(stone);
  return stone;
}

function stageScene(name) {
  const cy = SHEET.centerY;
  const tee = SHEET.teeX;
  if (name === 'cover') {
    match.end = 3;
    match.scores = [3, 2];
    match.endScores = [[2, 0], [1, 2]];
    match.hammerTeam = 0;
    match.thrown = [4, 5];
    place(1, tee - 26, cy - 18, 0.4);
    place(0, tee + 52, cy + 44, 1.9);
    place(1, tee - 118, cy + 66, 2.6);
    place(0, tee - 252, cy - 8, 0.9); // centre guard
    place(1, tee - 330, cy + 92, 1.2);
    place(0, tee + 96, cy - 58, 2.2);
    const sliding = place(0, 700, cy - 34, 0.8);
    sliding.vx = 240;
    sliding.vy = 14;
    sliding.turn = 1;
    match.deliveredId = sliding.id;
    match.phase = PHASE.sliding;
    match.message = 'Sweep! Your draw is curling toward the button — hold to sweep it home.';
    sweeping = true;
    sweepPower = 1;
    for (let i = 0; i < 26; i++) {
      brushTrail.push({
        x: 700 - i * 17 + 30,
        y: cy - 34 - i * 1.1,
        dx: 1,
        dy: 0.06,
        age: i * 0.07,
        spray: [[-8, -12], [6, 10], [14, -4]],
      });
    }
  } else if (name === 'aim') {
    match.end = 2;
    match.scores = [2, 0];
    match.endScores = [[2, 0]];
    match.hammerTeam = 1;
    match.thrown = [3, 3];
    place(1, tee - 12, cy + 10, 0.5);
    place(0, tee - 262, cy - 78, 1.4);
    place(1, tee + 70, cy - 52, 2.4);
    place(0, tee - 96, cy + 84, 0.2);
    aim.angle = -0.032;
    aim.angleTarget = -0.032;
    setWeight(WEIGHT.draw + 2);
    setTurn(1);
    match.message = 'Draw weight, out-turn: curl it around the guard and sit on the button.';
  } else if (name === 'end') {
    match.end = 4;
    match.scores = [5, 4];
    match.endScores = [[2, 0], [0, 3], [3, 1]];
    match.hammerTeam = 0;
    match.thrown = [5, 6];
    place(0, tee - 8, cy - 6, 0.7);
    place(0, tee + 58, cy + 30, 2.0);
    place(1, tee - 84, cy + 52, 1.1);
    place(0, tee - 246, cy - 84, 2.8);
    place(1, tee + 108, cy - 70, 0.3);
    place(1, tee - 150, cy - 96, 1.7);
    aim.angle = 0.012;
    aim.angleTarget = 0.012;
    setWeight(WEIGHT.draw);
    match.message = 'Last stone of the match, hammer in hand: one more counter wins it.';
  } else if (name === 'last') {
    match.end = 4;
    match.scores = [4, 5];
    match.endScores = [[1, 2], [3, 0], [0, 3]];
    match.hammerTeam = 0;
    match.thrown = [5, 6];
    place(1, tee - 18, cy + 14, 0.9);
    place(1, tee + 64, cy - 38, 2.3);
    place(0, tee - 104, cy - 62, 1.5);
    place(0, tee - 258, cy + 86, 0.4);
    setCall('takeout');
    aim.angle = -0.006;
    aim.angleTarget = -0.006;
    match.message = 'Frost sits two. Take-out weight: clear the shot rock and roll to the button.';
  }
  refreshScoreboard();
  showBanner();
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageScene(shot);
else refreshScoreboard();
setWeight(aim.weight);
setTurn(aim.turn);
requestAnimationFrame(frame);
