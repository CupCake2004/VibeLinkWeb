/** Single RAF owner. Pausing or hiding the scene cancels the scheduled frame. */
export function createAnimation({ tick, onFrame }) {
  let frame = 0, active = false, previous = 0, elapsed = 0, speed = 1;
  const run = (now) => {
    if (!active) return;
    const dt = previous ? Math.min((now - previous) / 1000, 0.15) : 0;
    previous = now;
    elapsed += Math.min(dt, 0.05) * speed;
    tick(elapsed);
    onFrame?.(dt);
    if (active) frame = requestAnimationFrame(run);
  };
  return {
    start() { if (!active) { active = true; previous = 0; frame = requestAnimationFrame(run); } },
    stop() { active = false; cancelAnimationFrame(frame); frame = 0; previous = 0; },
    setSpeed(value) { speed = value; },
    draw() { tick(elapsed); },
    reset() { elapsed = 0; previous = 0; tick(elapsed); },
  };
}
