// Canvas rendering: the sheet, house, stones, sweepers and brush trail.
// The ice is pre-rendered once to an offscreen canvas; stones and effects
// are drawn per frame.

import { SHEET, TEAMS, VIEW } from './config.js';
import { distanceToButton, inHouse, stoneSpeed } from './physics.js';

const ICE = {
  deep: '#b9d6e4',
  light: '#e8f3f8',
  line: '#7fa8bd',
  hog: '#c24b3f',
  ringOuter: '#24506e',
  ringMid: '#f4efe4',
  ringInner: '#c24b3f',
  button: '#f7f3e8',
};

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function renderIce() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(20261229);

  // Arena floor around the sheet.
  const floor = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  floor.addColorStop(0, '#22303c');
  floor.addColorStop(1, '#16222c');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Boards and the ice itself.
  roundRect(ctx, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 18);
  ctx.fillStyle = '#31485a';
  ctx.fill();
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, ICE.light);
  ice.addColorStop(0.55, '#dceef6');
  ice.addColorStop(1, ICE.deep);
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.fillStyle = ice;
  ctx.fill();

  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.clip();

  // Pebble: thousands of frozen droplets catch the light.
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.left + rand() * (SHEET.right - SHEET.left);
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,160,185,0.20)';
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rand() * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Long skate scratches down the sheet.
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    const x = SHEET.left + rand() * 500;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 260 + rand() * 620, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  drawHouse(ctx);
  drawLines(ctx);
  ctx.restore();

  // Sheet lettering along the boards, like a club rink.
  ctx.fillStyle = 'rgba(214,231,240,0.75)';
  ctx.font = '600 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('H A R B O R   C U R L I N G   C L U B', SHEET.left + 6, SHEET.top - 22);
  ctx.textAlign = 'right';
  ctx.fillText('S H E E T   1', SHEET.right - 6, SHEET.top - 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(160,190,208,0.55)';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('hack', SHEET.hackX - 14, SHEET.bottom + 30);
  ctx.fillText('hog line', SHEET.hogX - 26, SHEET.bottom + 30);
  ctx.fillText('house', SHEET.teeX - 18, SHEET.bottom + 30);
  ctx.fillText('back line', SHEET.backX - 62, SHEET.bottom + 30);

  return canvas;
}

function drawHouse(ctx) {
  const { teeX, centerY, houseRadius } = SHEET;
  const rings = [
    [houseRadius, ICE.ringOuter],
    [houseRadius * 0.67, ICE.ringMid],
    [houseRadius * 0.34, ICE.ringInner],
    [houseRadius * 0.11, ICE.button],
  ];
  for (const [r, color] of rings) {
    ctx.beginPath();
    ctx.arc(teeX, centerY, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  // A soft sheen so the painted rings still read as ice.
  const sheen = ctx.createRadialGradient(teeX - 60, centerY - 70, 20, teeX, centerY, houseRadius);
  sheen.addColorStop(0, 'rgba(255,255,255,0.30)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.arc(teeX, centerY, houseRadius, 0, Math.PI * 2);
  ctx.fillStyle = sheen;
  ctx.fill();
}

function drawLines(ctx) {
  const { top, bottom, centerY } = SHEET;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(90,130,155,0.65)';
  line(ctx, SHEET.left, centerY, SHEET.right, centerY); // centre line
  line(ctx, SHEET.teeX, top, SHEET.teeX, bottom); // tee line
  ctx.strokeStyle = ICE.hog;
  ctx.lineWidth = 5;
  line(ctx, SHEET.hogX, top, SHEET.hogX, bottom); // hog line
  line(ctx, SHEET.backX, top, SHEET.backX, bottom); // back line
  // Hack: the foothold the delivery starts from.
  ctx.fillStyle = '#33424f';
  roundRect(ctx, SHEET.hackX - 26, centerY - 7, 34, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#54697a';
  roundRect(ctx, SHEET.hackX - 22, centerY - 4, 26, 8, 3);
  ctx.fill();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One granite stone seen from above: polished running band, speckled body,
// coloured handle that rotates as the stone turns.
export function drawStone(ctx, stone, highlight) {
  const r = SHEET.stoneRadius;
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(stone.x, stone.y);
  // Shadow
  ctx.beginPath();
  ctx.ellipse(3, 5, r * 0.98, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,75,0.28)';
  ctx.fill();
  // Granite body
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
  body.addColorStop(0, '#8d99a4');
  body.addColorStop(0.65, '#5d6a75');
  body.addColorStop(1, '#3c464f');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(20,32,42,0.55)';
  ctx.stroke();
  // Speckle, fixed to the stone so rotation shows.
  ctx.save();
  ctx.rotate(stone.angle);
  ctx.fillStyle = 'rgba(230,238,244,0.5)';
  const speckles = [[-9, -6], [7, -11], [12, 4], [-13, 5], [2, 12], [-4, -14], [14, -6]];
  for (const [sx, sy] of speckles) {
    ctx.beginPath();
    ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Polished top and handle
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  const top = ctx.createRadialGradient(-4, -5, 2, 0, 0, r * 0.68);
  top.addColorStop(0, '#aeb9c2');
  top.addColorStop(1, '#78858f');
  ctx.fillStyle = top;
  ctx.fill();
  ctx.save();
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -r * 0.52, -4.5, r * 1.04, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -r * 0.52, -4.5, r * 1.04, 6, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = team.accent;
  ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,214,120,0.95)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// The dotted line of the called shot, with a ring where it should finish.
export function drawAimPreview(ctx, preview, team) {
  if (!preview || preview.points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = TEAMS[team].handle;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(preview.points[0].x, preview.points[0].y);
  for (const p of preview.points.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(preview.restX, preview.restY, SHEET.stoneRadius, 0, Math.PI * 2);
  ctx.strokeStyle = TEAMS[team].handle;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(preview.restX, preview.restY, 3, 0, Math.PI * 2);
  ctx.fillStyle = TEAMS[team].handle;
  ctx.fill();
  ctx.restore();
}

// Brush trail: pale swept streaks and ice spray left in front of the stone.
export function drawBrushTrail(ctx, trail) {
  ctx.save();
  for (const mark of trail) {
    const fade = Math.max(0, 1 - mark.age / 2.6);
    if (fade <= 0) continue;
    ctx.globalAlpha = fade * 0.5;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mark.x - mark.dx * 16, mark.y - mark.dy * 16);
    ctx.lineTo(mark.x + mark.dx * 16, mark.y + mark.dy * 16);
    ctx.stroke();
    ctx.globalAlpha = fade * 0.35;
    ctx.fillStyle = '#eaf6fc';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(mark.x + mark.spray[i][0], mark.y + mark.spray[i][1], 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// A sweeper beside the moving stone, broom working across its path.
export function drawSweeper(ctx, stone, time, team) {
  const speed = stoneSpeed(stone);
  if (speed < 12) return;
  const dirx = stone.vx / speed;
  const diry = stone.vy / speed;
  const side = 1;
  const px = -diry * side;
  const py = dirx * side;
  const bx = stone.x + dirx * 34 + px * 30;
  const by = stone.y + diry * 34 + py * 30;
  const scrub = Math.sin(time * 26) * 13;
  ctx.save();
  // Broom head scrubbing the ice ahead of the stone.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx - diry * 16 + dirx * scrub * 0.4, by + dirx * 16 + diry * scrub * 0.4);
  ctx.lineTo(bx + diry * 16 + dirx * scrub * 0.4, by - dirx * 16 + diry * scrub * 0.4);
  ctx.stroke();
  ctx.strokeStyle = TEAMS[team].handle;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + px * 30 - dirx * 12, by + py * 30 - diry * 12);
  ctx.stroke();
  // Sweeper figure, seen from above: shoulders and cap.
  const fx = bx + px * 40 - dirx * 16;
  const fy = by + py * 40 - diry * 16;
  ctx.beginPath();
  ctx.ellipse(fx + 2, fy + 4, 13, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,75,0.25)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(fx, fy, 13, 11, Math.atan2(diry, dirx), 0, Math.PI * 2);
  ctx.fillStyle = TEAMS[team].handleDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(fx, fy, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c39a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(fx, fy, 6.5, Math.PI * 0.9, Math.PI * 1.9);
  ctx.fillStyle = TEAMS[team].handle;
  ctx.fill();
  ctx.restore();
}

// The skip standing in the house, broom down as the target.
export function drawSkip(ctx, team, targetY) {
  const x = SHEET.teeX + 96;
  const y = Math.min(SHEET.bottom - 40, Math.max(SHEET.top + 40, targetY));
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 5, 13, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,75,0.25)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, 13, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = TEAMS[team].handleDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c39a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 6.5, Math.PI * 0.9, Math.PI * 1.9);
  ctx.fillStyle = TEAMS[team].handle;
  ctx.fill();
  // Broom held out toward the hack as the aiming target.
  ctx.strokeStyle = TEAMS[team].handle;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 8, y);
  ctx.lineTo(x - 44, y);
  ctx.stroke();
  ctx.strokeStyle = '#f4efe4';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x - 48, y - 13);
  ctx.lineTo(x - 48, y + 13);
  ctx.stroke();
  ctx.restore();
}

// Rings around the stones that are currently counting.
export function drawCountingRings(ctx, stones, countingIds) {
  ctx.save();
  for (const s of stones) {
    if (!s.inPlay || !countingIds.has(s.id)) continue;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHEET.stoneRadius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,196,64,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
}

export function nearestStoneLabel(ctx, stones) {
  const inHouseStones = stones.filter(inHouse).sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (inHouseStones.length === 0) return;
  const shot = inHouseStones[0];
  ctx.save();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = `shot rock · ${TEAMS[shot.team].club}`;
  const w = ctx.measureText(label).width + 16;
  const x = Math.min(VIEW.width - w / 2 - 8, Math.max(w / 2 + 8, shot.x));
  const y = Math.max(26, shot.y - SHEET.stoneRadius - 26);
  roundRect(ctx, x - w / 2, y - 13, w, 22, 11);
  ctx.fillStyle = 'rgba(22,38,50,0.82)';
  ctx.fill();
  ctx.fillStyle = '#ffd678';
  ctx.fillText(label, x, y + 3);
  ctx.restore();
}
