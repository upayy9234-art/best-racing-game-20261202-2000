// Cars: three playable classes with different silhouettes and handling, the
// arcade physics step (grip, drift, off-road drag, kerb scrape), and the AI
// drivers that chase the racing line and brake for corners.

import { ROAD_HALF_WIDTH, nearestSample, sampleAt } from './track.js';

export const CAR_CLASSES = [
  {
    id: 'sprinter',
    name: 'Sprinter',
    desc: 'Open-wheel all-rounder. Balanced speed, grip and brakes.',
    topSpeed: 300, accel: 150, grip: 7.5, turn: 2.6, brake: 260,
    shape: 'openwheel', color: '#ffd75e', dark: '#8a6d1f',
  },
  {
    id: 'velocity',
    name: 'Velocity GT',
    desc: 'Sleek grand tourer. Fastest on straights, slides in hairpins.',
    topSpeed: 335, accel: 165, grip: 5.6, turn: 2.3, brake: 240,
    shape: 'gt', color: '#ff5d73', dark: '#8c2436',
  },
  {
    id: 'gripster',
    name: 'Gripster',
    desc: 'Stubby rally hatch. Slower top end, corners like it is glued.',
    topSpeed: 272, accel: 158, grip: 9.6, turn: 3.0, brake: 300,
    shape: 'hatch', color: '#4dd8ff', dark: '#1d6d8c',
  },
];

export const RIVAL_NAMES = ['Vex', 'Marla', 'Odo', 'Piotr', 'Sana'];
const RIVAL_COLORS = ['#b388ff', '#69f0ae', '#ffab40', '#f8bbd0', '#90caf9'];

export function makeRacer(carClass, name, isPlayer, skill) {
  return {
    carClass, name, isPlayer, skill,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    sampleIndex: 0, progress: 0, lateral: 0,
    lap: 1, lapStart: 0, lapTimes: [], finished: false, finishTime: 0,
    offRoad: false, drifting: false, scraping: false, speed: 0,
    steerVisual: 0, laneBias: (Math.random() - 0.5) * 18,
  };
}

export function makeField(playerClassId) {
  const playerClass = CAR_CLASSES.find((c) => c.id === playerClassId) || CAR_CLASSES[0];
  const field = [makeRacer(playerClass, 'You', true, 1)];
  for (let i = 0; i < RIVAL_NAMES.length; i++) {
    const cls = CAR_CLASSES[i % CAR_CLASSES.length];
    const rival = makeRacer(
      { ...cls, color: RIVAL_COLORS[i], dark: cls.dark },
      RIVAL_NAMES[i], false, 0.9 + i * 0.035,
    );
    field.push(rival);
  }
  return field;
}

// One physics step. `input` = { throttle: -1..1, steer: -1..1, handbrake }.
export function stepCar(car, input, dt, track) {
  const spec = car.carClass;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx; // right vector
  let vForward = car.vx * fx + car.vy * fy;
  let vLateral = car.vx * rx + car.vy * ry;

  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  car.offRoad = Math.abs(near.lateral) > ROAD_HALF_WIDTH;
  const onKerb = !car.offRoad && Math.abs(near.lateral) > ROAD_HALF_WIDTH - 9;

  // Steering: sharper at low speed, calmer at top speed.
  const speedRatio = Math.min(Math.abs(vForward) / spec.topSpeed, 1);
  const steerRate = spec.turn * (1.15 - 0.55 * speedRatio);
  if (Math.abs(vForward) > 4) {
    car.angle += input.steer * steerRate * dt * Math.sign(vForward);
  }
  car.steerVisual = input.steer;

  // Engine and brakes.
  if (input.throttle > 0) {
    vForward += spec.accel * input.throttle * dt * (1 - Math.max(vForward, 0) / (spec.topSpeed * 1.15));
  } else if (input.throttle < 0) {
    if (vForward > 6) vForward += spec.brake * input.throttle * dt;
    else vForward += spec.accel * 0.55 * input.throttle * dt; // reverse
  }
  // Rolling drag, much stronger off the asphalt.
  const drag = car.offRoad ? 1.5 : 0.25;
  vForward -= vForward * drag * dt;
  if (car.offRoad) vForward = Math.max(Math.min(vForward, spec.topSpeed * 0.42), -60);

  // Grip: lateral velocity bleeds off; the handbrake loosens it into a drift.
  const grip = input.handbrake ? spec.grip * 0.22 : spec.grip;
  vLateral -= vLateral * Math.min(grip * dt, 1);
  car.drifting = Math.abs(vLateral) > 42;
  if (input.handbrake) vForward -= vForward * 0.9 * dt;

  // Kerb scrape: running the edge at speed scrubs speed and shakes the car.
  car.scraping = onKerb && Math.abs(vForward) > 150;
  if (car.scraping) vForward -= vForward * 0.35 * dt;

  // Rebuild velocity in the (possibly turned) car frame and integrate.
  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  const nrx = -nfy, nry = nfx;
  car.vx = nfx * vForward + nrx * vLateral;
  car.vy = nfy * vForward + nry * vLateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = vForward;

  // Race progress: distance along the loop, laps handled by the race logic.
  car.progress = near.dist;
  return car;
}

// AI driver: aim at a point ahead on the racing line (biased to the inside of
// the next corner), and lift off / brake when the road ahead bends sharply.
export function aiInput(car, track, raceTime) {
  const spec = car.carClass;
  const lookAhead = 60 + Math.abs(car.speed) * 0.55;
  const target = sampleAt(track, car.progress + lookAhead);
  // Racing line: drift toward the inside of the upcoming turn.
  const inside = Math.max(-1, Math.min(1, -target.curve * 6));
  const lane = inside * (ROAD_HALF_WIDTH - 16) + car.laneBias;
  const tx = target.x - Math.sin(target.angle) * lane;
  const ty = target.y + Math.cos(target.angle) * lane;

  let want = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, want * 2.4));

  // Corner speed from the sharpest bend in the next stretch of road.
  let sharpest = 0;
  for (let d = 30; d < 260; d += 30) {
    sharpest = Math.max(sharpest, Math.abs(sampleAt(track, car.progress + d).curve));
  }
  const cornerSpeed = spec.topSpeed * car.skill * (1 - Math.min(sharpest * 1.15, 0.62));
  // Mild rubber-banding keeps the field close without making it unfair.
  const throttle = car.speed < cornerSpeed ? 1 : -0.7;
  return { throttle, steer, handbrake: false, cornerSpeed, raceTime };
}
