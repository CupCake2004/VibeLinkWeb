export function chooseQuality({ width, pixelRatio = 1, requested = 'auto' }) {
  const low = requested === 'low' || (requested === 'auto' && width < 760);
  return {
    name: low ? 'low' : 'high',
    filaments: low ? 370 : 1000,
    segments: low ? 48 : 88,
    pixelRatio: Math.min(pixelRatio, low ? 1.25 : 1.5),
    bloomScale: low ? 0.45 : 0.65,
  };
}

// Hysteresis prevents oscillation. Ignore background-tab pauses and warm-up.
export function createQualityMonitor(onSlow) {
  let elapsed = 0, frames = 0, slowWindows = 0;
  return {
    reset() { elapsed = 0; frames = 0; slowWindows = 0; },
    sample(dt) {
      if (dt <= 0 || dt > 0.15) return;
      elapsed += dt;
      frames++;
      if (elapsed < 2) return;
      slowWindows = frames / elapsed < 38 ? slowWindows + 1 : 0;
      elapsed = 0;
      frames = 0;
      if (slowWindows >= 2) { slowWindows = 0; onSlow(); }
    },
  };
}
