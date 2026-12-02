// Deterministic screenshot scenes (?shot=race|grid|finish|menu&seed=1):
// each one parks the field in a fixed, readable moment of the race so the
// maker can capture real renders of the game's own code.

import { sampleAt } from './track.js';

function placeAt(car, track, dist, lateral, speed) {
  const s = sampleAt(track, dist);
  car.x = s.x - Math.sin(s.angle) * lateral;
  car.y = s.y + Math.cos(s.angle) * lateral;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * speed;
  car.vy = Math.sin(s.angle) * speed;
  car.speed = speed;
  car.sampleIndex = track.samples.indexOf(s);
  car.progress = s.dist;
  car.started = true;
  car.lap = 2;
}

// Mid-race pack fight just before the start/finish straight (the cover shot).
export function setupRaceShot(race) {
  const { track, racers } = race;
  const spots = [
    { d: -120, lat: -14, v: 262 }, // player, closing on the leader
    { d: -96, lat: 12, v: 255 },
    { d: -150, lat: 20, v: 248 },
    { d: -185, lat: -22, v: 240 },
    { d: -215, lat: 4, v: 236 },
    { d: -250, lat: -8, v: 228 },
  ];
  racers.forEach((car, i) => {
    const spot = spots[i % spots.length];
    placeAt(car, track, spot.d, spot.lat, spot.v);
    car.lapTimes = [58.4 + i * 1.3];
    car.lapStart = race.time - 41.2;
  });
  race.time = 99.6;
  race.state = 'racing';
}

// The grid under the gantry with four red lights lit.
export function setupGridShot(race) {
  race.state = 'countdown';
  race.countdownT = 2.4; // four lights lit
  race.time = 0;
}

// Player takes the flag; rivals trail across the line.
export function setupFinishShot(race) {
  const { track, racers } = race;
  const player = racers[0];
  placeAt(player, track, 30, 0, 210);
  player.lap = 3;
  player.lapTimes = [57.9, 56.8, 55.9];
  player.finished = true;
  player.finishTime = 170.6;
  racers.slice(1).forEach((car, i) => {
    placeAt(car, track, -40 - i * 55, i % 2 === 0 ? 14 : -14, 205 - i * 8);
    car.lap = 3;
    car.lapTimes = [58.5 + i, 57.6 + i];
  });
  race.time = 170.6;
  race.state = 'finished';
  race.finishShown = true;
}

export function applyShot(race, name) {
  if (name === 'race') setupRaceShot(race);
  else if (name === 'grid') setupGridShot(race);
  else if (name === 'finish') setupFinishShot(race);
  else if (name === 'menu') race.state = 'menu';
}
