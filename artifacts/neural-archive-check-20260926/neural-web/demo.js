import { mount } from './index.js';
const host = document.querySelector('#neural');
const controls = ['density', 'glow', 'speed'].map(id => document.getElementById(id));
const pause = document.querySelector('#pause');
const regenerate = document.querySelector('#regenerate');
const quality = document.querySelector('#quality');
let scene;
function refresh() {
  if (!scene) return;
  const state = scene.getState();
  document.querySelector('#scene-status').textContent = state.supported
    ? `${state.playing ? 'REȚEA ACTIVĂ' : 'CADRU STATIC'} / ${state.filaments} FILAMENTE`
    : 'PREVIZUALIZARE STATICĂ / WEBGL INDISPONIBIL';
  document.querySelector('#geometry-count').textContent = `${state.filaments} fire · ${state.segments} segmente/fir`;
  document.querySelector('#seed-value').textContent = state.seed;
  pause.textContent = state.playing ? 'Pauză' : 'Pornește';
  pause.setAttribute('aria-pressed', String(!state.playing));
  for (const control of [...controls, pause, regenerate, quality]) control.disabled = !state.supported;
}
host.addEventListener('neural:change', refresh);
scene = mount(host);
refresh();
let densityTimer;
for (const input of controls) input.addEventListener('input', () => {
  document.getElementById(`${input.id}-value`).textContent = `${Math.round(input.valueAsNumber * 100)}%`;
  if (input.id === 'density') {
    clearTimeout(densityTimer);
    densityTimer = setTimeout(() => scene.update({ density: input.valueAsNumber }), 120);
  } else scene.update({ [input.id]: input.valueAsNumber });
});
pause.addEventListener('click', () => {
  if (scene.getState().playing) scene.pause();
  else {
    const speedInput = document.querySelector('#speed');
    if (speedInput.valueAsNumber === 0) {
      speedInput.value = '0.65'; document.querySelector('#speed-value').textContent = '65%'; scene.update({ speed: 0.65 });
    }
    scene.play();
  }
});
regenerate.addEventListener('click', () => scene.update({ seed: crypto.getRandomValues(new Uint32Array(1))[0] }));
quality.addEventListener('change', () => scene.update({ quality: quality.value }));
let savedState;
window.addEventListener('pagehide', () => {
  clearTimeout(densityTimer); savedState = scene.getState(); scene.destroy();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    scene = mount(host, { ...savedState, quality: savedState.requestedQuality });
    if (!savedState.playing) scene.pause();
    refresh();
  }
});
