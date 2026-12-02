// Neon Harbor Grand Prix — race loop and state machine.
// States: menu -> countdown (start lights) -> racing -> finished, with pause.
// Lap counting watches each racer cross the start line; standings come from
// total race distance so the field stays readable at a glance.

import { aiInput, makeField, stepCar } from './cars.js';
import { countdownBeep, ensureAudio, finishJingle, toggleMute, updateEngine } from './audio.js';
import { buildPickers, setLights, showMessage, showResults, showScreen, tickMessage, updateHud } from './hud.js';
import { clearPresses, consumePress, driveInput, installInput } from './input.js';
import { drawCar, drawMinimap, drawParticles, drawSkidMarks, drawSpeedStreaks, drawTrack, VIEW_H, VIEW_W } from './render.js';
import { applyShot } from './shots.js';
import { gridSlot, getTrack, sampleAt } from './track.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');

const race = {
  state: 'menu',
  trackId: 'harbor',
  carId: 'sprinter',
  track: null,
  racers: [],
  player: null,
  time: 0,
  countdownT: 0,
  lightsLit: 0,
  skidMarks: [],
  particles: [],
  finishShown: false,
  camera: { x: 0, y: 0 },
};

function raceDistance(car) {
  if (!car.started) return car.progress - race.track.length;
  return (car.lap - 1) * race.track.length + car.progress;
}

function standings() {
  return [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceDistance(b) - raceDistance(a);
  });
}

function setupRace() {
  race.track = getTrack(race.trackId);
  race.racers = makeField(race.carId);
  race.player = race.racers[0];
  // Grid order: player starts last, rivals ahead — a race to win, not to keep.
  const order = [...race.racers.slice(1), race.player];
  order.forEach((car, slot) => {
    const g = gridSlot(race.track, slot);
    car.x = g.x; car.y = g.y; car.angle = g.angle;
    car.sampleIndex = g.sampleIndex;
    car.progress = race.track.samples[g.sampleIndex].dist;
    car.started = false;
    car.lap = 1;
    car.lapTimes = [];
    car.finished = false;
  });
  race.time = 0;
  race.countdownT = 0;
  race.lightsLit = 0;
  race.skidMarks = [];
  race.particles = [];
  race.finishShown = false;
  race.camera = { x: race.player.x, y: race.player.y };
}

function startCountdown() {
  setupRace();
  race.state = 'countdown';
  showScreen('race');
  setLights(0, false);
  clearPresses();
}

function crossStartLine(car) {
  if (car.finished) return;
  if (!car.started) {
    car.started = true;
    car.lapStart = race.time;
    return;
  }
  car.lapTimes.push(race.time - car.lapStart);
  car.lapStart = race.time;
  car.lap += 1;
  if (car.lap > TOTAL_LAPS && !car.finished) {
    car.finished = true;
    car.finishTime = race.time;
    if (car.isPlayer) {
      showMessage('FINISH!', 3);
      finishJingle();
    }
  } else if (car.isPlayer) {
    showMessage(car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`, 2);
  }
}

function updateProgress(car, prevProgress) {
  const len = race.track.length;
  if (prevProgress > len * 0.75 && car.progress < len * 0.25) crossStartLine(car);
}

function resolveCollisions() {
  const racers = race.racers;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 30 * 30 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (30 - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const damp = 0.92;
      a.vx *= damp; a.vy *= damp; b.vx *= damp; b.vy *= damp;
    }
  }
}

function spawnEffects(car, dt) {
  if (car.drifting || car.scraping) {
    const bx = car.x - Math.cos(car.angle) * 12;
    const by = car.y - Math.sin(car.angle) * 12;
    race.skidMarks.push({ x1: bx, y1: by, x2: bx - car.vx * dt, y2: by - car.vy * dt });
    if (race.skidMarks.length > 900) race.skidMarks.splice(0, race.skidMarks.length - 900);
  }
  if (car.offRoad && Math.abs(car.speed) > 60 && Math.random() < 0.7) {
    race.particles.push({
      x: car.x - Math.cos(car.angle) * 14, y: car.y - Math.sin(car.angle) * 14,
      vx: -car.vx * 0.25 + (Math.random() - 0.5) * 30, vy: -car.vy * 0.25 + (Math.random() - 0.5) * 30,
      life: 0.8, size: 4 + Math.random() * 5, color: '#c9a86a',
    });
  }
  if (car.scraping && Math.random() < 0.8) {
    race.particles.push({
      x: car.x, y: car.y,
      vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
      life: 0.35, size: 2.5, color: '#ffd75e',
    });
  }
}

function stepRace(dt) {
  race.time += dt;
  const playerInput = driveInput();
  for (const car of race.racers) {
    const prevProgress = car.progress;
    const input = car.isPlayer ? playerInput : aiInput(car, race.track, race.time);
    stepCar(car, input, dt, race.track);
    updateProgress(car, prevProgress);
    spawnEffects(car, dt);
  }
  resolveCollisions();
  for (const p of race.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4;
  }
  race.particles = race.particles.filter((p) => p.life > 0);

  const board = standings();
  updateHud(race.player, board.indexOf(race.player) + 1, race.racers.length, race.time, TOTAL_LAPS);
  tickMessage(dt);
  const speedRatio = Math.abs(race.player.speed) / race.player.carClass.topSpeed;
  updateEngine(speedRatio, race.player.drifting, true);

  if (race.player.finished && !race.finishShown) {
    race.finishShown = true;
    race.state = 'finished';
    for (const r of race.racers) {
      if (!r.finished) r.progressGap = Math.max((raceDistance(race.player) - raceDistance(r)) / 130, 0.1);
    }
    showResults(board, race.player);
    showScreen('results');
    updateEngine(0, false, false);
  }
}

function stepCountdown(dt) {
  race.countdownT += dt;
  const lit = Math.min(Math.floor(race.countdownT / 0.65), 5);
  if (lit > race.lightsLit) {
    race.lightsLit = lit;
    countdownBeep(false);
  }
  setLights(lit, false);
  if (race.countdownT > 3.6) {
    setLights(0, true);
    countdownBeep(true);
    showMessage('GO!', 1.2);
    race.state = 'racing';
    setTimeout(() => setLights(0, false), 700);
  }
  const board = standings();
  updateHud(race.player, board.indexOf(race.player) + 1, race.racers.length, 0, TOTAL_LAPS);
}

function resetPlayerToTrack() {
  const car = race.player;
  const s = sampleAt(race.track, car.progress);
  car.x = s.x; car.y = s.y; car.angle = s.angle;
  car.vx = 0; car.vy = 0;
}

function render() {
  const p = race.player;
  const lookX = p.x + p.vx * 0.35;
  const lookY = p.y + p.vy * 0.35;
  race.camera.x += (lookX - race.camera.x) * 0.08;
  race.camera.y += (lookY - race.camera.y) * 0.08;
  ctx.save();
  ctx.translate(VIEW_W / 2 - race.camera.x, VIEW_H / 2 - race.camera.y);
  drawTrack(ctx, race.track);
  drawSkidMarks(ctx, race.skidMarks);
  for (const car of race.racers) if (!car.isPlayer) drawCar(ctx, car, false);
  drawCar(ctx, p, true);
  drawParticles(ctx, race.particles);
  ctx.restore();
  drawSpeedStreaks(ctx, Math.abs(p.speed) / p.carClass.topSpeed, race.time);
  drawMinimap(minimapCtx, race.track, race.racers, p);
}

let lastTimestamp = 0;
function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = Math.min((timestamp - lastTimestamp) / 1000 || 0.016, 0.05);
  lastTimestamp = timestamp;
  if (consumePress('m')) toggleMute();
  if (race.state === 'countdown') stepCountdown(dt);
  else if (race.state === 'racing') {
    if (consumePress('p')) { race.state = 'paused'; showScreen('paused'); updateEngine(0, false, false); }
    else {
      if (consumePress('r')) resetPlayerToTrack();
      stepRace(dt);
    }
  } else if (race.state === 'paused') {
    if (consumePress('p')) { race.state = 'racing'; showScreen('race'); }
  }
  if (race.state !== 'menu') render();
}

function refreshPickers() {
  buildPickers(race.trackId, race.carId, (kind, id) => {
    if (kind === 'track') race.trackId = id; else race.carId = id;
    refreshPickers();
  });
}

function boot() {
  installInput();
  setupRace();
  refreshPickers();
  showScreen('menu');
  document.getElementById('start-race').addEventListener('click', () => { ensureAudio(); startCountdown(); });
  document.getElementById('race-again').addEventListener('click', () => { ensureAudio(); startCountdown(); });
  document.getElementById('back-menu').addEventListener('click', () => { race.state = 'menu'; showScreen('menu'); });
  document.getElementById('resume').addEventListener('click', () => { race.state = 'racing'; showScreen('race'); });
  document.getElementById('quit-menu').addEventListener('click', () => { race.state = 'menu'; showScreen('menu'); updateEngine(0, false, false); });

  const params = new URLSearchParams(window.location.search);
  if (params.has('shot')) {
    setupRace();
    applyShot(race, params.get('shot'));
    if (race.state === 'menu') showScreen('menu');
    else {
      showScreen('race');
      if (race.state === 'countdown') setLights(4, false);
      if (race.state === 'finished') {
        for (const r of race.racers) {
          if (!r.finished) r.progressGap = Math.max((raceDistance(race.player) - raceDistance(r)) / 130, 0.1);
        }
        showResults(standings(), race.player);
        showScreen('results');
      }
      const board = standings();
      updateHud(race.player, board.indexOf(race.player) + 1, race.racers.length, race.time, TOTAL_LAPS);
      race.camera = { x: race.player.x, y: race.player.y };
      render();
    }
  }
  if (params.has('selftest')) runSelfTest();
  requestAnimationFrame(frame);
}

// Headless logic checks (?selftest): AI completes laps, physics stays finite,
// steering turns the car, and crossing the line advances the lap counter.
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const trackParam = new URLSearchParams(window.location.search).get('track');
  if (trackParam) race.trackId = trackParam;
  setupRace();
  race.state = 'racing';
  const dt = 1 / 60;
  for (let t = 0; t < 60 * 240 && !race.racers.every((r) => r.finished); t++) {
    race.time += dt;
    for (const car of race.racers) {
      const prev = car.progress;
      stepCar(car, aiInput(car, race.track, race.time), dt, race.track);
      updateProgress(car, prev);
    }
    resolveCollisions();
  }
  check('all racers finish 3 laps', race.racers.every((r) => r.finished));
  check('positions stay finite', race.racers.every((r) => isFinite(r.x) && isFinite(r.y)));
  check('lap times recorded', race.racers.every((r) => r.lapTimes.length === TOTAL_LAPS));
  setupRace();
  const car = race.player;
  const startAngle = car.angle;
  for (let t = 0; t < 120; t++) stepCar(car, { throttle: 1, steer: 1, handbrake: false }, dt, race.track);
  check('steering turns the car', Math.abs(car.angle - startAngle) > 0.3);
  check('throttle builds speed', car.speed > 60);
  const el = document.createElement('pre');
  el.id = 'selftest-output';
  el.textContent = results.join('\n');
  document.body.appendChild(el);
}

boot();
