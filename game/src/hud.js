// HUD and screens: position, lap counter, lap times, speed readout,
// countdown lights, the track/car pickers and the results table.

import { CAR_CLASSES } from './cars.js';
import { getTrack, listTracks } from './track.js';

const $ = (id) => document.getElementById(id);

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function showScreen(name) {
  for (const id of ['menu', 'results', 'paused']) $(id).classList.toggle('hidden', id !== name);
  $('hud').classList.toggle('hidden', name !== 'race');
}

export function updateHud(player, position, fieldSize, raceTime, totalLaps) {
  $('hud-position').textContent = `POS ${position}/${fieldSize}`;
  $('hud-lap').textContent = player.finished ? 'FINISH' : `LAP ${Math.min(player.lap, totalLaps)}/${totalLaps}`;
  $('speed-value').textContent = String(Math.round(Math.abs(player.speed) * 0.9));
  const lines = [`Race ${formatTime(raceTime)}`];
  if (player.lapTimes.length > 0) {
    lines.push(`Last lap ${formatTime(player.lapTimes[player.lapTimes.length - 1])}`);
    lines.push(`Best lap ${formatTime(Math.min(...player.lapTimes))}`);
  }
  $('hud-times').textContent = lines.join('\n');
}

let messageTimer = 0;
export function showMessage(text, seconds = 2.2) {
  $('hud-message').textContent = text;
  messageTimer = seconds;
}

export function tickMessage(dt) {
  if (messageTimer <= 0) return;
  messageTimer -= dt;
  if (messageTimer <= 0) $('hud-message').textContent = '';
}

// lit = number of red lights on (0..5); go = all green.
export function setLights(lit, go) {
  const lights = $('lights');
  lights.classList.toggle('hidden', lit === 0 && !go);
  [...lights.children].forEach((el, i) => {
    el.className = 'light' + (go ? ' go' : i < lit ? ' on' : '');
  });
}

function drawTrackPreview(canvas, trackId) {
  const track = getTrack(trackId);
  const ctx = canvas.getContext('2d');
  const b = track.bounds;
  const scale = Math.min(canvas.width / (b.maxX - b.minX), canvas.height / (b.maxY - b.minY)) * 0.92;
  const ox = canvas.width / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = canvas.height / 2 - ((b.minY + b.maxY) / 2) * scale;
  ctx.strokeStyle = '#cfd8ff';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const s = track.samples;
  for (let i = 0; i <= s.length; i++) {
    const p = s[i % s.length];
    if (i === 0) ctx.moveTo(p.x * scale + ox, p.y * scale + oy);
    else ctx.lineTo(p.x * scale + ox, p.y * scale + oy);
  }
  ctx.stroke();
}

export function buildPickers(selectedTrack, selectedCar, onPick) {
  const trackHost = $('track-cards');
  trackHost.innerHTML = '';
  for (const t of listTracks()) {
    const card = document.createElement('div');
    card.className = 'card' + (t.id === selectedTrack ? ' selected' : '');
    card.innerHTML = `<div class="card-name">${t.name}</div>`;
    const preview = document.createElement('canvas');
    preview.width = 180; preview.height = 110;
    card.appendChild(preview);
    drawTrackPreview(preview, t.id);
    const desc = document.createElement('div');
    desc.className = 'card-desc';
    desc.textContent = t.desc;
    card.appendChild(desc);
    card.addEventListener('click', () => onPick('track', t.id));
    trackHost.appendChild(card);
  }
  const carHost = $('car-cards');
  carHost.innerHTML = '';
  for (const c of CAR_CLASSES) {
    const card = document.createElement('div');
    card.className = 'card' + (c.id === selectedCar ? ' selected' : '');
    card.innerHTML = `<div class="card-name" style="color:${c.color}">${c.name}</div>
      <div class="card-desc">${c.desc}<br>Top speed ${Math.round(c.topSpeed * 0.9)} km/h &middot; Grip ${c.grip.toFixed(1)}</div>`;
    card.addEventListener('click', () => onPick('car', c.id));
    carHost.appendChild(card);
  }
}

export function showResults(standings, player) {
  const place = standings.indexOf(player) + 1;
  $('results-title').textContent = place === 1 ? 'You win the Grand Prix!' : `Finished P${place}`;
  const rows = standings.map((r, i) => {
    const time = r.finished ? formatTime(r.finishTime) : `+${(r.progressGap || 0).toFixed(1)}s`;
    const best = r.lapTimes.length ? formatTime(Math.min(...r.lapTimes)) : '--';
    return `<tr class="${r.isPlayer ? 'player' : ''}"><td>${i + 1}</td><td>${r.name}</td><td>${r.carClass.name}</td><td>${time}</td><td>${best}</td></tr>`;
  }).join('');
  $('results-table').innerHTML = `<tr><th>#</th><th>Driver</th><th>Car</th><th>Time</th><th>Best lap</th></tr>${rows}`;
}
