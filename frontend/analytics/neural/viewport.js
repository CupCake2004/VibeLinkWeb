import { WORLD } from './config.js';

// Camera bounds and HTML annotations use the same world-to-screen projection.
export function viewBounds(width, height, input = {}) {
  const aspect = Math.max(1, width) / Math.max(1, height);
  const zoom = Math.max(1, Math.min(2.6, Number.isFinite(input.zoom) ? input.zoom : 1));
  const contain = input.fit === 'contain';
  const baseHeight = contain ? Math.max(WORLD.height, WORLD.width / aspect) : WORLD.height;
  const viewHeight = baseHeight / zoom;
  const viewWidth = contain ? viewHeight * aspect : Math.max(520, viewHeight * aspect);
  const defaultX = !contain && aspect < 1.25 ? 250 : 0;
  // The legacy crop is an initial default, not an offset added to every pan.
  const requestedX = Number.isFinite(input.x) ? input.x : defaultX;
  const cx = Math.max(-WORLD.width / 2, Math.min(WORLD.width / 2, requestedX));
  const cy = Math.max(-WORLD.height / 2, Math.min(WORLD.height / 2, input.y || 0));
  return { left: cx - viewWidth / 2, right: cx + viewWidth / 2,
    top: cy + viewHeight / 2, bottom: cy - viewHeight / 2, zoom, x: cx, y: cy };
}
export function projectAnchor(anchor, bounds) {
  const wx = (anchor.x - .5) * WORLD.width, wy = (.5 - anchor.y) * WORLD.height;
  return { x: (wx - bounds.left) / (bounds.right - bounds.left),
    y: (bounds.top - wy) / (bounds.top - bounds.bottom) };
}
