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

  // Arena floor around the sheet, lit from above like a club rink.
  const floor = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  floor.addColorStop(0, '#2a3d4e');
  floor.addColorStop(0.55, '#1d2c3a');
  floor.addColorStop(1, '#131f2a');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const arenaGlow = ctx.createRadialGradient(VIEW.width / 2, -80, 60, VIEW.width / 2, -80, 980);
  arenaGlow.addColorStop(0, 'rgba(150,200,230,0.20)');
  arenaGlow.addColorStop(1, 'rgba(150,200,230,0)');
  ctx.fillStyle = arenaGlow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Boards and the ice itself.
  roundRect(ctx, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 18);
  const boards = ctx.createLinearGradient(0, SHEET.top - 14, 0, SHEET.bottom + 14);
  boards.addColorStop(0, '#425d73');
  boards.addColorStop(0.5, '#31485a');
  boards.addColorStop(1, '#243747');
  ctx.fillStyle = boards;
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,200,120,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, ICE.light);
  ice.addColorStop(0.45, '#e2f1f8');
  ice.addColorStop(0.78, '#cfe6f1');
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

  // Overhead light pools: two soft sheens drifting down the sheet, and a
  // gentle vignette so the house end carries the visual weight.
  for (const [lx, alpha] of [[360, 0.10], [820, 0.13]]) {
    const pool = ctx.createRadialGradient(lx, SHEET.top - 60, 30, lx, SHEET.top - 60, 560);
    pool.addColorStop(0, `rgba(255,255,255,${alpha})`);
    pool.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  }

  drawHouse(ctx);
  drawLines(ctx);

  const vignette = ctx.createRadialGradient(
    SHEET.teeX - 120, SHEET.centerY, 320,
    SHEET.teeX - 120, SHEET.centerY, 980,
  );
  vignette.addColorStop(0, 'rgba(40,80,110,0)');
  vignette.addColorStop(1, 'rgba(40,80,110,0.14)');
  ctx.fillStyle = vignette;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  ctx.restore();

  // Inner edge light where ice meets boards.
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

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
    [houseRadius, '#2c5a7d', '#1d425f'],
    [houseRadius * 0.67, '#f8f3e7', '#e9e0cb'],
    [houseRadius * 0.34, '#cf5747', '#b03a2d'],
    [houseRadius * 0.11, '#fbf7ec', '#efe6d2'],
  ];
  for (const [r, light, deep] of rings) {
    const grad = ctx.createRadialGradient(teeX - r * 0.35, centerY - r * 0.4, r * 0.15, teeX, centerY, r);
    grad.addColorStop(0, light);
    grad.addColorStop(1, deep);
    ctx.beginPath();
    ctx.arc(teeX, centerY, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,85,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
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
  ctx.shadowColor = 'rgba(194,75,63,0.35)';
  ctx.shadowBlur = 5;
  line(ctx, SHEET.hogX, top, SHEET.hogX, bottom); // hog line
  line(ctx, SHEET.backX, top, SHEET.backX, bottom); // back line
  ctx.shadowBlur = 0;
  // Hack: the foothold the delivery starts from, brushed metal.
  const hackGrad = ctx.createLinearGradient(0, centerY - 7, 0, centerY + 7);
  hackGrad.addColorStop(0, '#5b7285');
  hackGrad.addColorStop(0.5, '#33424f');
  hackGrad.addColorStop(1, '#24313d');
  ctx.fillStyle = hackGrad;
  roundRect(ctx, SHEET.hackX - 26, centerY - 7, 34, 14, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, SHEET.hackX - 22, centerY - 5, 26, 3, 2);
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
  // Layered shadow: a soft ambient pool plus a tighter contact shadow.
  ctx.beginPath();
  ctx.ellipse(5, 8, r * 1.08, r * 0.96, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,75,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(3, 5, r * 0.98, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,75,0.30)';
  ctx.fill();
  // Granite body
  const body = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.12, 0, 0, r);
  body.addColorStop(0, '#9fb0bc');
  body.addColorStop(0.5, '#6b7a86');
  body.addColorStop(0.82, '#4a565f');
  body.addColorStop(1, '#333e47');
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
  const top = ctx.createRadialGradient(-5, -6, 2, 0, 0, r * 0.68);
  top.addColorStop(0, '#c3ced7');
  top.addColorStop(0.7, '#93a2ad');
  top.addColorStop(1, '#6d7c87');
  ctx.fillStyle = top;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Specular sweep across the polished band.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(-0.6);
  const spec = ctx.createLinearGradient(-r, 0, r, 0);
  spec.addColorStop(0, 'rgba(255,255,255,0)');
  spec.addColorStop(0.42, 'rgba(255,255,255,0.20)');
  spec.addColorStop(0.55, 'rgba(255,255,255,0.04)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
  ctx.save();
  ctx.rotate(stone.angle);
  ctx.fillStyle = 'rgba(20,35,48,0.35)';
  roundRect(ctx, -r * 0.52, -3, r * 1.04, 9, 4.5);
  ctx.fill();
  const handleGrad = ctx.createLinearGradient(0, -4.5, 0, 4.5);
  handleGrad.addColorStop(0, team.accent);
  handleGrad.addColorStop(0.45, team.handle);
  handleGrad.addColorStop(1, team.handleDark);
  ctx.fillStyle = handleGrad;
  roundRect(ctx, -r * 0.52, -4.5, r * 1.04, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  roundRect(ctx, -r * 0.46, -3.6, r * 0.92, 2.2, 1.1);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  const bolt = ctx.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, 4.6);
  bolt.addColorStop(0, '#ffffff');
  bolt.addColorStop(0.5, team.accent);
  bolt.addColorStop(1, team.handleDark);
  ctx.fillStyle = bolt;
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
// A pale underlay keeps it readable over the house rings; when the line
// meets a stone, the contact point gets its own marker.
export function drawAimPreview(ctx, preview, team, time = 0) {
  if (!preview || preview.points.length < 2) return;
  const color = TEAMS[team].handle;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [style, width, alpha] of [
    ['rgba(255,255,255,0.85)', 5.5, 0.55],
    [color, 3, 0.9],
  ]) {
    ctx.strokeStyle = style;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.setLineDash([1, 10]);
    ctx.beginPath();
    ctx.moveTo(preview.points[0].x, preview.points[0].y);
    for (const p of preview.points.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const pulse = 1 + Math.sin(time * 4) * 0.045;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.arc(preview.restX, preview.restY, SHEET.stoneRadius * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(preview.restX, preview.restY, SHEET.stoneRadius * pulse + 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(preview.restX, preview.restY, 3, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (preview.contact) {
    const cx = preview.contactX;
    const cy = preview.contactY;
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2.6;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + s * 7);
      ctx.lineTo(cx + 7, cy - s * 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Brush trail: pale swept streaks and ice spray left in front of the stone.
export function drawBrushTrail(ctx, trail) {
  ctx.save();
  for (const mark of trail) {
    const fade = Math.max(0, 1 - mark.age / 2.6);
    if (fade <= 0) continue;
    ctx.lineCap = 'round';
    // Melted sheen first, then the brighter scrubbed core.
    ctx.globalAlpha = fade * 0.28;
    ctx.strokeStyle = '#cfeaf8';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(mark.x - mark.dx * 17, mark.y - mark.dy * 17);
    ctx.lineTo(mark.x + mark.dx * 17, mark.y + mark.dy * 17);
    ctx.stroke();
    ctx.globalAlpha = fade * 0.55;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 12;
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
export function drawCountingRings(ctx, stones, countingIds, time = 0) {
  ctx.save();
  const glow = 0.75 + Math.sin(time * 3.2) * 0.2;
  for (const s of stones) {
    if (!s.inPlay || !countingIds.has(s.id)) continue;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHEET.stoneRadius + 6, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,196,64,${glow * 0.35})`;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHEET.stoneRadius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,205,84,${glow})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
}

// Ice chips kicked up by a collision, plus the release ring at the hack.
export function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    const fade = Math.max(0, 1 - p.age / p.life);
    if (fade <= 0) continue;
    if (p.ring) {
      ctx.globalAlpha = fade * 0.55;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.4 * fade + 0.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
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
