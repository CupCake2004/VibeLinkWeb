export const WORLD = Object.freeze({ width: 1800, height: 760 });
export const MAX_HUBS = 16;
export const NEUTRAL_PULSE_WIDTH = 20;

export const DEFAULTS = Object.freeze({
  seed: 281746481,
  density: 0.8,
  glow: 1.05,
  speed: 0.65,
  interactive: true,
  quality: 'auto',
});

// Art-directed anchors; coordinates refer to the reference composition.
export const HUBS = Object.freeze([
  { x: 0.645, y: 0.47, weight: 0.48, radius: 86 },
  { x: 0.315, y: -0.035, weight: 0.22, radius: 61 },
  { x: 0.83, y: 1.04, weight: 0.19, radius: 72 },
  { x: 1.075, y: 0.38, weight: 0.11, radius: 43 },
]);

export function normalizeOptions(options = {}) {
  const bounded = (value, fallback, min, max) => Number.isFinite(value)
    ? Math.min(max, Math.max(min, value)) : fallback;
  return {
    seed: bounded(options.seed, DEFAULTS.seed, 0, 0xffffffff) >>> 0,
    density: bounded(options.density, DEFAULTS.density, 0.2, 1.5),
    glow: bounded(options.glow, DEFAULTS.glow, 0, 2),
    speed: bounded(options.speed, DEFAULTS.speed, 0, 2),
    interactive: options.interactive ?? DEFAULTS.interactive,
    quality: ['auto', 'high', 'low'].includes(options.quality) ? options.quality : 'auto',
    fit: options.fit === 'contain' ? 'contain' : 'cover',
    hubs: normalizeHubs(options.hubs),
  };
}

// Optional semantic anchors; decorative/demo consumers keep their original composition.
export function normalizeHubs(input) {
  if (!Array.isArray(input) || !input.length || input.length > MAX_HUBS ||
      input.some(h => !h || !Number.isFinite(h.x) || !Number.isFinite(h.y))) return HUBS;
  const clamp = (value, fallback, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  const hubs = input.map(h => ({ x: clamp(h.x, .5, -.25, 1.25), y: clamp(h.y, .5, -.25, 1.25),
    weight: clamp(h.weight, 1, .01, 10), radius: clamp(h.radius, 38, 18, 100) }));
  const total = hubs.reduce((sum, h) => sum + h.weight, 0);
  return hubs.map(h => ({ ...h, weight: h.weight / total }));
}
