import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnimation } from '../animation.js';
import { generateNetwork } from '../generate.js';
import { normalizeOptions } from '../config.js';
import { createFilamentGeometry, createHaloGeometry } from '../geometry.js';

test('batched line vertices never connect the end of one curve to the next', () => {
  const network = generateNetwork(normalizeOptions(), { filaments: 12, segments: 20 });
  const geometry = createFilamentGeometry(network);
  const positions = geometry.getAttribute('position');
  const data = geometry.getAttribute('aData');
  assert.equal(positions.count, network.count * 20 * 2);
  assert.equal(data.count, positions.count);
  let vertex = 0;
  for (let curve = 0; curve < network.count; curve++) {
    for (let i = network.curveOffsets[curve]; i < network.curveOffsets[curve + 1] - 1; i++) {
      for (let endpoint = 0; endpoint < 2; endpoint++) {
        const sample = i + endpoint;
        assert.equal(positions.getX(vertex), network.positions[sample * 3]);
        assert.equal(positions.getY(vertex), network.positions[sample * 3 + 1]);
        assert.equal(data.getX(vertex), network.arcLengths[sample]);
        vertex++;
      }
    }
  }
  const halos = createHaloGeometry(network.hubs);
  assert.equal(halos.instanceCount, network.hubs.length);
  geometry.dispose(); halos.dispose();
});

test('animation maintains one RAF, stops cleanly, and resumes without a time jump', () => {
  const originalRAF = globalThis.requestAnimationFrame, originalCancel = globalThis.cancelAnimationFrame;
  const callbacks = new Map(); let id = 0, time = -1;
  globalThis.requestAnimationFrame = callback => { callbacks.set(++id, callback); return id; };
  globalThis.cancelAnimationFrame = key => callbacks.delete(key);
  const frame = now => {
    const [key, callback] = callbacks.entries().next().value;
    callbacks.delete(key); callback(now);
  };
  try {
    const animation = createAnimation({ tick: value => { time = value; } });
    animation.start(); animation.start(); assert.equal(callbacks.size, 1);
    frame(1000); frame(1016); assert.ok(time > 0 && time < 0.02);
    animation.stop(); assert.equal(callbacks.size, 0);
    const stoppedAt = time;
    animation.start(); frame(100000); assert.equal(time, stoppedAt);
    animation.setSpeed(0); frame(100016); assert.equal(time, stoppedAt);
    animation.stop(); animation.reset(); assert.equal(time, 0);
    assert.equal(callbacks.size, 0);
  } finally {
    globalThis.requestAnimationFrame = originalRAF;
    globalThis.cancelAnimationFrame = originalCancel;
  }
});
