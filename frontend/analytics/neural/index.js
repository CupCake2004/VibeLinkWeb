import { normalizeOptions } from './config.js';
import { generateNetwork } from './generate.js';
import { createMaterials } from './materials.js';
import { createRenderer } from './renderer.js';
import { createAnimation } from './animation.js';
import { chooseQuality, createQualityMonitor } from './quality.js';
import { viewBounds, projectAnchor } from './viewport.js';

const instances = new WeakMap();
const posterURL = new URL('./poster.svg', import.meta.url).href;

/** Mount a self-contained decorative scene in a sized element. No global CSS/state. */
export function mount(host, input = {}) {
  if (!(host instanceof HTMLElement)) throw new TypeError('mount() requires an HTMLElement.');
  instances.get(host)?.destroy();
  let options = normalizeOptions(input);
  let destroyed = false, inView = true, contextLost = false, downgraded = false;
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !motionQuery.matches;
  let network, engine, materials, animation, resizeObserver, visibilityObserver;
  let view = { fit: options.fit, zoom: 1, y: 0 };
  let highlight = {tones:[],selected:-1};
  const layer = document.createElement('div');
  layer.className = 'neural-layer';
  layer.setAttribute('aria-hidden', 'true');
  const poster = document.createElement('img');
  poster.className = 'neural-poster'; poster.src = posterURL; poster.alt = '';
  const canvas = document.createElement('canvas');
  canvas.className = 'neural-canvas';
  layer.append(poster, canvas); host.prepend(layer);
  const removers = [];
  const listen = (target, event, fn) => { target.addEventListener(event, fn); removers.push(() => target.removeEventListener(event, fn)); };
  let quality = chooseQuality({ width: host.clientWidth, pixelRatio: window.devicePixelRatio, requested: options.quality });
  const notify = () => host.dispatchEvent(new CustomEvent('neural:change', { detail: api.getState() }));
  const sync = () => {
    if (destroyed || !engine || contextLost) return;
    if (playing && inView && !document.hidden && options.speed > 0) animation.start();
    else animation.stop();
  };
  const regenerate = () => {
    network = generateNetwork(options, quality);
    engine.replaceNetwork(network);
    engine.setHighlight(highlight);
  };
  const monitor = createQualityMonitor(() => {
    if (destroyed || options.quality !== 'auto' || quality.name === 'low') return;
    downgraded = true;
    quality = chooseQuality({ width: host.clientWidth, pixelRatio: window.devicePixelRatio, requested: 'low' });
    engine.setQuality(quality); regenerate(); notify();
  });
  const api = {
    update(patch = {}) {
      if (destroyed) return;
      const old = options;
      options = normalizeOptions({ ...options, ...patch });
      if (engine && !contextLost) {
        const qualityChanged = old.quality !== options.quality;
        if (qualityChanged) {
          downgraded = false; monitor.reset();
          quality = chooseQuality({ width: host.clientWidth, pixelRatio: window.devicePixelRatio, requested: options.quality });
          engine.setQuality(quality);
        }
        if (qualityChanged || old.seed !== options.seed || old.density !== options.density || JSON.stringify(old.hubs) !== JSON.stringify(options.hubs)) regenerate();
        view.fit = options.fit; engine.setView(view);
        engine.setGlow(options.glow);
        animation.setSpeed(options.speed);
        if (!options.interactive) materials.uniforms.uPointer.value.set(5000, 5000);
        animation.draw(); sync();
      }
      notify();
    },
    pause() { if (!destroyed) { playing = false; sync(); notify(); } },
    setHighlight({tones=[],selected=-1}={}) {
      if(destroyed)return;
      highlight={tones:tones.map(n=>Number.isFinite(n)?Math.min(1,Math.max(-2,n)):-1),selected:Number.isInteger(selected)?selected:-1};
      if(engine&&!contextLost){engine.setHighlight(highlight);animation?.draw();}
    },
    play() { if (!destroyed) { playing = true; sync(); notify(); } },
    setView(patch = {}) {
      if (destroyed) return;
      view = { ...view, ...patch, fit: options.fit };
      const bounds = viewBounds(host.clientWidth, host.clientHeight, view);
      view = { fit: options.fit, zoom: bounds.zoom, x: bounds.x, y: bounds.y };
      engine?.setView(view); animation?.draw(); notify();
    },
    getView() { return engine?.getView() || viewBounds(host.clientWidth, host.clientHeight, view); },
    project(anchor) { return projectAnchor(anchor, api.getView()); },
    resize() {
      if (destroyed || !engine || contextLost) return;
      const next = chooseQuality({ width: host.clientWidth, pixelRatio: window.devicePixelRatio, requested: downgraded ? 'low' : options.quality });
      const changed = next.name !== quality.name;
      quality = next; engine.setQuality(quality);
      if (changed) { regenerate(); notify(); }
      engine.resize(host.clientWidth, host.clientHeight);
      animation.draw(); notify();
    },
    getState() {
      return { ...options, playing: playing && options.speed > 0, supported: Boolean(engine) && !contextLost && !destroyed,
        quality: quality.name, requestedQuality: options.quality,
        filaments: network?.count ?? 0, segments: quality.segments, destroyed };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true; animation?.stop(); resizeObserver?.disconnect(); visibilityObserver?.disconnect();
      removers.forEach(remove => remove()); engine?.dispose(); materials?.dispose(); layer.remove();
      if (instances.get(host) === api) instances.delete(host);
    },
  };
  instances.set(host, api);
  try {
    materials = createMaterials(); engine = createRenderer(canvas, materials, quality);
    engine.setView(view);
    regenerate(); engine.setGlow(options.glow);
    animation = createAnimation({ tick(time) { materials.uniforms.uTime.value = time; engine.render(); }, onFrame: dt => monitor.sample(dt) });
    animation.setSpeed(options.speed);
    api.resize();
    poster.hidden = true;
    resizeObserver = new ResizeObserver(() => api.resize()); resizeObserver.observe(host);
    visibilityObserver = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); });
    visibilityObserver.observe(host);
    listen(document, 'visibilitychange', sync);
    listen(motionQuery, 'change', event => { playing = !event.matches; sync(); animation.draw(); notify(); });
    listen(host, 'pointermove', event => {
      if (!options.interactive || contextLost) return;
      const rect = host.getBoundingClientRect();
      engine.pointer((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
      if (!playing || options.speed === 0) animation.draw();
    });
    listen(host, 'pointerleave', () => {
      materials.uniforms.uPointer.value.set(5000, 5000);
      if (!contextLost) animation.draw();
    });
    listen(canvas, 'webglcontextlost', event => {
      event.preventDefault(); contextLost = true; animation.stop(); canvas.hidden = true; poster.hidden = false; notify();
    });
    listen(canvas, 'webglcontextrestored', () => {
      if (destroyed) return;
      engine.dispose(); engine = createRenderer(canvas, materials, quality);
      engine.setView(view);
      contextLost = false; regenerate(); engine.setGlow(options.glow); api.resize();
      canvas.hidden = false; poster.hidden = true; sync(); notify();
    });
    sync();
  } catch (error) {
    animation?.stop(); engine?.dispose(); engine = null; materials?.dispose();
    canvas.hidden = true; poster.hidden = false;
    host.dispatchEvent(new CustomEvent('neural:error', { detail: { message: error.message } }));
  }
  return api;
}
