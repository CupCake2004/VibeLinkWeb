export const WORLD = Object.freeze({ width: 1800, height: 760 });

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
  };
}
