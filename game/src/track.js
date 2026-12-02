// Track geometry: closed Catmull-Rom centerlines, sampled once, then every
// racer measures its progress against the samples (nearest sample = race
// position, signed offset = how far off the racing surface it is).

export const ROAD_HALF_WIDTH = 52; // world units from centerline to kerb

const TRACK_DEFS = [
  {
    id: 'harbor',
    name: 'Harbor Loop',
    desc: 'Flowing waterfront circuit. Long fast sweepers, one tight hairpin at the lighthouse.',
    // Control points in world units; the loop closes back to the first point.
    points: [
      [0, -420], [260, -400], [430, -300], [470, -140], [380, -40],
      [300, 60], [330, 200], [470, 300], [430, 440], [260, 500],
      [60, 460], [-60, 540], [-240, 520], [-380, 420], [-420, 260],
      [-330, 120], [-400, -20], [-460, -180], [-380, -330], [-200, -420],
    ],
  },
  {
    id: 'canyon',
    name: 'Canyon Switchback',
    desc: 'Technical desert climb. Brake early: three hairpins punish late braking.',
    points: [
      [0, -460], [200, -430], [300, -330], [210, -240], [320, -150],
      [430, -60], [380, 90], [220, 130], [300, 250], [440, 330],
      [400, 470], [220, 520], [40, 440], [-120, 530], [-300, 500],
      [-430, 380], [-340, 240], [-450, 110], [-380, -60], [-460, -210],
      [-330, -350], [-170, -440],
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centerline: position, tangent angle, curvature and the
// cumulative distance at every sample.
export function buildTrack(def) {
  const pts = def.points;
  const perSegment = 24;
  const samples = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < perSegment; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y, angle: 0, dist: 0, curve: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.dist = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature: how sharply the tangent turns over the next few samples.
  for (let i = 0; i < samples.length; i++) {
    const here = samples[i].angle;
    const ahead = samples[(i + 8) % samples.length].angle;
    let turn = ahead - here;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[i].curve = turn;
  }
  // World bounds, for the minimap.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { def, samples, length: total, bounds: { minX, minY, maxX, maxY } };
}

export function listTracks() {
  return TRACK_DEFS.map((def) => ({ id: def.id, name: def.name, desc: def.desc }));
}

export function getTrack(id) {
  const def = TRACK_DEFS.find((t) => t.id === id) || TRACK_DEFS[0];
  return buildTrack(def);
}

// Sample lookup by distance along the loop (wraps).
export function sampleAt(track, dist) {
  const n = track.samples.length;
  const wrapped = ((dist % track.length) + track.length) % track.length;
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].dist <= wrapped) lo = mid; else hi = mid - 1;
  }
  return track.samples[lo];
}

// Nearest centerline sample to a world point, searching a window around the
// racer's last index so a car can never teleport its progress across the map.
export function nearestSample(track, x, y, lastIndex) {
  const n = track.samples.length;
  let best = lastIndex;
  let bestD2 = Infinity;
  for (let k = -40; k <= 40; k++) {
    const i = (((lastIndex + k) % n) + n) % n;
    const s = track.samples[i];
    const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const s = track.samples[best];
  // Signed lateral offset: positive = left of the direction of travel.
  const dx = x - s.x, dy = y - s.y;
  const lateral = -Math.sin(s.angle) * dx + Math.cos(s.angle) * dy;
  return { index: best, dist: s.dist, lateral, sample: s };
}

// Starting grid slot: two columns behind the start line (dist 0).
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = 26 + row * 34;
  const s = sampleAt(track, -back);
  const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
  return {
    x: s.x + nx * side * 20,
    y: s.y + ny * side * 20,
    angle: s.angle,
    sampleIndex: track.samples.indexOf(s),
  };
}
