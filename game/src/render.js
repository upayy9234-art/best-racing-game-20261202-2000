// Canvas rendering: the dusk-lit circuit (grass, asphalt ribbon, kerbs,
// checkered start line), distinct car silhouettes, skid marks, dust and
// speed streaks, plus the minimap. The camera follows the player car.

import { ROAD_HALF_WIDTH } from './track.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function ribbonPath(ctx, track, offsetA, offsetB) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i <= s.length; i++) {
    const p = s[i % s.length];
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    const x = p.x + nx * offsetA, y = p.y + ny * offsetA;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = s.length; i >= 0; i--) {
    const p = s[i % s.length];
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    ctx.lineTo(p.x + nx * offsetB, p.y + ny * offsetB);
  }
  ctx.closePath();
}

function drawKerbs(ctx, track) {
  const s = track.samples;
  for (let i = 0; i < s.length; i += 4) {
    const p = s[i];
    const q = s[(i + 4) % s.length];
    ctx.fillStyle = (i / 4) % 2 === 0 ? '#e53935' : '#f5f5f5';
    for (const side of [-1, 1]) {
      const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
      const mx = -Math.sin(q.angle), my = Math.cos(q.angle);
      ctx.beginPath();
      ctx.moveTo(p.x + nx * side * ROAD_HALF_WIDTH, p.y + ny * side * ROAD_HALF_WIDTH);
      ctx.lineTo(q.x + mx * side * ROAD_HALF_WIDTH, q.y + my * side * ROAD_HALF_WIDTH);
      ctx.lineTo(q.x + mx * side * (ROAD_HALF_WIDTH + 9), q.y + my * side * (ROAD_HALF_WIDTH + 9));
      ctx.lineTo(p.x + nx * side * (ROAD_HALF_WIDTH + 9), p.y + ny * side * (ROAD_HALF_WIDTH + 9));
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
  const tx = Math.cos(s.angle), ty = Math.sin(s.angle);
  const cols = 10, rows = 3, cell = (ROAD_HALF_WIDTH * 2) / cols;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#111' : '#fff';
      const cx = s.x + nx * (-ROAD_HALF_WIDTH + c * cell) + tx * (r * cell - cell);
      const cy = s.y + ny * (-ROAD_HALF_WIDTH + c * cell) + ty * (r * cell - cell);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.angle);
      ctx.fillRect(0, 0, cell, cell);
      ctx.restore();
    }
  }
  // Gantry posts and banner over the line.
  ctx.fillStyle = '#26304d';
  for (const side of [-1, 1]) {
    ctx.fillRect(s.x + nx * side * (ROAD_HALF_WIDTH + 14) - 5, s.y + ny * side * (ROAD_HALF_WIDTH + 14) - 5, 10, 10);
  }
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle + Math.PI / 2);
  ctx.fillStyle = '#ffd75e';
  ctx.fillRect(-ROAD_HALF_WIDTH - 14, -8, (ROAD_HALF_WIDTH + 14) * 2, 16);
  ctx.fillStyle = '#1a1405';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEON HARBOR GP', 0, 5);
  ctx.restore();
}

function drawTireStacks(ctx, track) {
  const s = track.samples;
  for (let i = 0; i < s.length; i += 26) {
    const p = s[i];
    if (Math.abs(p.curve) < 0.16) continue;
    const side = p.curve > 0 ? -1 : 1; // outside of the bend
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    const x = p.x + nx * side * (ROAD_HALF_WIDTH + 26);
    const y = p.y + ny * side * (ROAD_HALF_WIDTH + 26);
    for (const [dx, dy, col] of [[0, 0, '#37474f'], [9, 4, '#eceff1'], [-8, 5, '#e53935']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawTrack(ctx, track) {
  // Grass with mowing stripes.
  ctx.fillStyle = '#2e7d32';
  ctx.fillRect(-1600, -1600, 3200, 3200);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = -1600; x < 1600; x += 160) ctx.fillRect(x, -1600, 80, 3200);
  // Runoff apron, kerbs, asphalt, edge lines, center dashes.
  ribbonPath(ctx, track, ROAD_HALF_WIDTH + 22, -ROAD_HALF_WIDTH - 22);
  ctx.fillStyle = '#8d6e63';
  ctx.fill();
  drawKerbs(ctx, track);
  ribbonPath(ctx, track, ROAD_HALF_WIDTH, -ROAD_HALF_WIDTH);
  ctx.fillStyle = '#3a4152';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const s = track.samples;
    for (let i = 0; i <= s.length; i++) {
      const p = s[i % s.length];
      const x = p.x - Math.sin(p.angle) * side * (ROAD_HALF_WIDTH - 4);
      const y = p.y + Math.cos(p.angle) * side * (ROAD_HALF_WIDTH - 4);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.beginPath();
  const s = track.samples;
  for (let i = 0; i <= s.length; i++) {
    const p = s[i % s.length];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  drawTireStacks(ctx, track);
  drawStartLine(ctx, track);
}

function drawCarBody(ctx, car) {
  const { shape, color, dark } = car.carClass;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14161c';
  const wheelTurn = car.steerVisual * 0.35;
  for (const [wx, wy, front] of [[13, -11, 1], [13, 11, 1], [-13, -11, 0], [-13, 11, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(wheelTurn);
    ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  if (shape === 'openwheel') {
    ctx.beginPath(); // slim nose, exposed cockpit, rear wing
    ctx.moveTo(24, 0); ctx.lineTo(8, -5); ctx.lineTo(-8, -6); ctx.lineTo(-16, -4);
    ctx.lineTo(-16, 4); ctx.lineTo(-8, 6); ctx.lineTo(8, 5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark;
    ctx.fillRect(-20, -11, 5, 22);
    ctx.fillRect(20, -10, 4, 20);
    ctx.fillStyle = '#20242e';
    ctx.beginPath(); ctx.ellipse(-2, 0, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (shape === 'gt') {
    ctx.beginPath(); // long sleek coupe
    ctx.moveTo(25, 0); ctx.quadraticCurveTo(18, -9, 4, -10); ctx.lineTo(-14, -9);
    ctx.quadraticCurveTo(-23, -6, -23, 0); ctx.quadraticCurveTo(-23, 6, -14, 9);
    ctx.lineTo(4, 10); ctx.quadraticCurveTo(18, 9, 25, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#20242e';
    ctx.beginPath(); ctx.ellipse(-3, 0, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-22, -9, 4, 18);
  } else {
    ctx.beginPath(); // stubby hatch
    ctx.moveTo(20, -8); ctx.lineTo(20, 8); ctx.lineTo(-19, 9); ctx.lineTo(-19, -9);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#20242e';
    ctx.fillRect(-10, -6, 15, 12);
    ctx.fillStyle = dark;
    ctx.fillRect(-20, -8, 3, 16);
  }
  // Racing stripe and number roundel.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-6, -1.6, 22, 3.2);
}

export function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  drawCarBody(ctx, car);
  ctx.restore();
  if (isPlayer) {
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 30);
    ctx.lineTo(car.x - 7, car.y - 40);
    ctx.lineTo(car.x + 7, car.y - 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(car.name, car.x, car.y - 20);
}

export function drawSkidMarks(ctx, marks) {
  ctx.strokeStyle = 'rgba(10,10,14,0.55)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const m of marks) {
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Speed streaks at the screen edges sell velocity without sound.
export function drawSpeedStreaks(ctx, speedRatio, time) {
  if (speedRatio < 0.55) return;
  ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.55) * 0.7})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const seed = (i * 137.5 + time * 900) % 720;
    const left = i % 2 === 0;
    const x = left ? 8 + (i * 53) % 90 : VIEW_W - 8 - (i * 53) % 90;
    const len = 30 + speedRatio * 60;
    ctx.beginPath();
    ctx.moveTo(x, seed);
    ctx.lineTo(x + (left ? len * 0.3 : -len * 0.3), seed + len);
    ctx.stroke();
  }
}

export function drawMinimap(ctx, track, racers, player) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const b = track.bounds;
  const pad = 14;
  const scale = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - pad * 2) / (b.maxY - b.minY));
  const ox = pad - b.minX * scale + (w - pad * 2 - (b.maxX - b.minX) * scale) / 2;
  const oy = pad - b.minY * scale + (h - pad * 2 - (b.maxY - b.minY) * scale) / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#cfd8ff';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const s = track.samples;
  for (let i = 0; i <= s.length; i++) {
    const p = s[i % s.length];
    const x = p.x * scale + ox, y = p.y * scale + oy;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Start tick.
  const s0 = s[0];
  ctx.fillStyle = '#ffd75e';
  ctx.fillRect(s0.x * scale + ox - 3, s0.y * scale + oy - 3, 6, 6);
  for (const r of racers) {
    ctx.fillStyle = r === player ? '#ffd75e' : r.carClass.color;
    ctx.beginPath();
    ctx.arc(r.x * scale + ox, r.y * scale + oy, r === player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
