import { CatmullRomCurve3, Vector3, createNoise3D } from './vendor/dependencies.js';
import { HUBS, WORLD } from './config.js';

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const worldHub = (hub) => new Vector3(
  (hub.x - 0.5) * WORLD.width, (0.5 - hub.y) * WORLD.height, 0,
);

/** Pure seeded generation. No DOM or renderer dependencies. */
export function generateNetwork(options, quality) {
  const random = seededRandom(options.seed);
  const noise = createNoise3D(seededRandom(options.seed ^ 0x9e3779b9));
  const count = Math.round(quality.filaments * options.density);
  const samples = quality.segments + 1;
  const positions = new Float32Array(count * samples * 3);
  const arcLengths = new Float32Array(count * samples);
  const brightness = new Float32Array(count * samples);
  const curveOffsets = new Uint32Array(count + 1);
  const phaseSpeed = new Float32Array(count * 2);
  const filamentHubs = new Float32Array(count);
  const anchors = options.hubs || HUBS;
  const hubs = anchors.map((h) => ({ position: worldHub(h), radius: h.radius }));

  function curl(x, y, z) {
    const scale = 0.009, e = 0.045;
    const sx = x * scale, sy = y * scale;
    const dx = noise(sx + e, sy, z) - noise(sx - e, sy, z);
    const dy = noise(sx, sy + e, z) - noise(sx, sy - e, z);
    const length = Math.hypot(dx, dy) || 1;
    return [dy / length, -dx / length];
  }

  for (let line = 0; line < count; line++) {
    const pick = random();
    let hubIndex = 0, weight = anchors[0].weight;
    while (pick > weight && hubIndex < anchors.length - 1) weight += anchors[++hubIndex].weight;
    const origin = hubs[hubIndex].position;
    const angle = random() * Math.PI * 2;
    const depth = (random() - 0.5) * 95;
    const layer = random() * 20;
    const wanderer = line % 5 === 0;
    let x = origin.x + Math.cos(angle) * random() * 6;
    let y = origin.y + Math.sin(angle) * random() * 6;
    // Decorative free filaments and branches create the woven background.
    if (wanderer) {
      filamentHubs[line] = -1;
      x = (random() - 0.5) * WORLD.width * 1.15;
      y = (random() - 0.5) * WORLD.height * 1.6;
    } else if (line > 8 && line % 7 === 0) {
      const parent = Math.floor(random() * line);
      filamentHubs[line] = filamentHubs[parent];
      const sample = curveOffsets[parent] + Math.floor(samples * (0.2 + random() * 0.5));
      x = positions[sample * 3];
      y = positions[sample * 3 + 1];
    } else filamentHubs[line] = hubIndex;
    let vx = Math.cos(angle), vy = Math.sin(angle);
    const controls = [new Vector3(x, y, depth)];
    const step = 8 + random() * 8;
    const steps = 42 + Math.floor(random() * 35);
    const energy = (wanderer ? 0.08 : 0.12) + Math.pow(random(), 3) * 0.52;
    const field = (px, py, dx, dy) => {
      const [cx, cy] = curl(px, py, layer);
      const distance = Math.hypot(px - origin.x, py - origin.y);
      const organic = wanderer ? 0.65 : Math.min(0.72, distance / 240);
      const nx = dx * 0.78 + cx * organic + Math.cos(angle) * 0.075;
      const ny = dy * 0.78 + cy * organic + Math.sin(angle) * 0.075;
      const length = Math.hypot(nx, ny) || 1;
      return [nx / length, ny / length];
    };
    for (let j = 0; j < steps; j++) {
      const first = field(x, y, vx, vy);
      const mid = field(x + first[0] * step / 2, y + first[1] * step / 2, vx, vy);
      vx = mid[0]; vy = mid[1];
      x += vx * step; y += vy * step;
      controls.push(new Vector3(x, y, depth + Math.sin(j * 0.12 + angle) * 8));
    }
    const curve = new CatmullRomCurve3(controls, false, 'centripetal');
    curve.arcLengthDivisions = steps * 8;
    const points = curve.getSpacedPoints(quality.segments);
    let distance = 0;
    curveOffsets[line] = line * samples;
    phaseSpeed[line * 2] = random() * 1200;
    phaseSpeed[line * 2 + 1] = 35 + random() * 65;
    for (let j = 0; j < samples; j++) {
      const index = line * samples + j;
      if (j) distance += points[j].distanceTo(points[j - 1]);
      points[j].toArray(positions, index * 3);
      arcLengths[index] = distance;
      const endFade = Math.min(1, (samples - 1 - j) / 8);
      brightness[index] = energy * endFade;
    }
  }
  curveOffsets[count] = count * samples;
  return { positions, arcLengths, brightness, curveOffsets, phaseSpeed, filamentHubs, hubs, count, samples };
}
