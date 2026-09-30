import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNetwork } from '../generate.js';
import { normalizeOptions } from '../config.js';
import { chooseQuality, createQualityMonitor } from '../quality.js';
const profile = { filaments: 25, segments: 32 };
test('seed reproduces every point and changing it produces a different network', () => {
  const first = generateNetwork(normalizeOptions({ seed: 42 }), profile);
  const same = generateNetwork(normalizeOptions({ seed: 42 }), profile);
  const other = generateNetwork(normalizeOptions({ seed: 43 }), profile);
  assert.deepEqual(first.positions, same.positions);
  assert.deepEqual(first.phaseSpeed, same.phaseSpeed);
  assert.notDeepEqual(first.positions, other.positions);
});
test('each curve is finite, continuous, has monotone arc length and a faded endpoint', () => {
  const n = generateNetwork(normalizeOptions(), profile);
  assert.equal(n.curveOffsets[n.count] * 3, n.positions.length);
  assert.ok(n.positions.every(Number.isFinite));
  for (let line = 0; line < n.count; line++) {
    const start = n.curveOffsets[line], end = n.curveOffsets[line + 1];
    assert.equal(n.arcLengths[start], 0);
    assert.equal(n.brightness[end - 1], 0);
    for (let i = start + 1; i < end; i++) {
      assert.ok(n.arcLengths[i] > n.arcLengths[i - 1]);
      assert.ok(n.arcLengths[i] - n.arcLengths[i - 1] < 60);
    }
  }
});
test('invalid inputs are bounded and small screens use a lower pixel budget', () => {
  const options = normalizeOptions({ seed: NaN, density: Infinity, glow: -3, speed: 99, quality: 'unknown' });
  assert.equal(options.glow, 0); assert.equal(options.speed, 2); assert.equal(options.quality, 'auto');
  assert.ok(Number.isFinite(options.density));
  const mobile = chooseQuality({ width: 390, pixelRatio: 3 });
  const desktop = chooseQuality({ width: 1440, pixelRatio: 2 });
  assert.ok(mobile.filaments < desktop.filaments);
  assert.equal(mobile.pixelRatio, 1.25);
  assert.equal(desktop.pixelRatio, 1.5);
});
test('quality adapts after sustained slow rendering but ignores tab suspension', () => {
  let changes = 0;
  const monitor = createQualityMonitor(() => changes++);
  for (let i = 0; i < 100; i++) monitor.sample(2);
  assert.equal(changes, 0);
  for (let i = 0; i < 130; i++) monitor.sample(1 / 30);
  assert.equal(changes, 1);
});
