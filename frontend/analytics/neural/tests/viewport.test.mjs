import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOptions } from '../config.js';
import { generateNetwork } from '../generate.js';
import { viewBounds, projectAnchor } from '../viewport.js';
import { CENTERS, centerHubs } from '../../analytics.model.mjs';

test('all eight nuclei and HTML annotations share the same coordinates', () => {
  const n = generateNetwork(normalizeOptions({ hubs: centerHubs() }), { filaments: 48, segments: 16 });
  assert.equal(n.hubs.length, 8);
  for (let i = 0; i < 8; i++) {
    assert.equal(n.hubs[i].position.x, (CENTERS[i].x - .5) * 1800);
    assert.equal(n.hubs[i].position.y, (.5 - CENTERS[i].y) * 760);
  }
  const bounds = viewBounds(950, 540, { fit: 'contain' });
  for (const center of CENTERS) { const p = projectAnchor(center, bounds); assert(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1); }
});

test('zoom and pan affect world projection, not the global page layout', () => {
  const wide = viewBounds(900, 500, { fit: 'contain', zoom: 1 });
  const close = viewBounds(900, 500, { fit: 'contain', zoom: 2, x: 150 });
  assert.equal(wide.right - wide.left, (close.right - close.left) * 2);
  assert.notEqual(projectAnchor(CENTERS[0], wide).x, projectAnchor(CENTERS[0], close).x);
  assert.equal(viewBounds(300, 400, { zoom: 99, x: 90000 }).zoom, 2.6);
  assert.equal(viewBounds(300, 400, { zoom: -3 }).zoom, 1);
});

test('invalid custom hubs fall back safely and valid weights are normalized', () => {
  assert.equal(normalizeOptions({ hubs: [{ x: NaN, y: .5 }] }).hubs.length, 4);
  assert.equal(normalizeOptions({ hubs: [] }).hubs.length, 4);
  assert(Math.abs(normalizeOptions({ hubs: centerHubs() }).hubs.reduce((s, h) => s + h.weight, 0) - 1) < .0001);
});

test('mobile focus centers every direction without accumulating the legacy crop offset', () => {
  assert.equal(viewBounds(300, 400, { fit: 'cover' }).x, 250);
  for (const center of CENTERS) {
    const bounds = viewBounds(300, 400, { fit: 'cover', x: (center.x - .5) * 1800, y: (.5 - center.y) * 760 });
    assert.equal(projectAnchor(center, bounds).x, .5);
    assert.equal(projectAnchor(center, bounds).y, .5);
  }
});
