import {
  WebGLRenderer, Scene, OrthographicCamera, Color, Vector2, LineSegments, Mesh,
  ACESFilmicToneMapping, SRGBColorSpace, EffectComposer, RenderPass, UnrealBloomPass, OutputPass,
} from './vendor/dependencies.js';
import { createFilamentGeometry, createHaloGeometry } from './geometry.js';
import { viewBounds, projectAnchor } from './viewport.js';
import { NEUTRAL_PULSE_WIDTH } from './config.js';

export function createRenderer(canvas, materials, quality) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default' });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene();
  scene.background = new Color('#030c23');
  const camera = new OrthographicCamera(-900, 900, 380, -380, 0.1, 2000);
  camera.position.z = 1000;
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new Vector2(512, 256), 1.05, 0.55, 0.36);
  const output = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(output);
  let objects = [], baseRadii = [], size = { width: 1, height: 1 }, profile = quality;
  let view = { fit: 'cover', zoom: 1, y: 0 }, bounds;
  let highlight = {tones:[],selected:-1};
  function applyHighlight(){
    materials.uniforms.uSelectedHub.value=highlight.selected;
    const geometry=objects[1]?.geometry;
    if(!geometry)return;
    const tone=geometry.getAttribute('aTone'),radius=geometry.getAttribute('aRadius');
    const widths=materials.uniforms.uHubPulseWidths.value;
    widths.fill(NEUTRAL_PULSE_WIDTH);
    for(let i=0;i<tone.count;i++){
      // Non-negative tones are the same normalized value as the meter.
      // Both missing data and non-percent units keep a decorative baseline.
      const value=highlight.tones[i]??-1;
      const measured=value>=0;
      tone.setX(i,value);
      radius.setX(i,baseRadii[i]*(measured ? 0.8 + 0.5*value : 1));
      if(measured)widths[i]=12+16*value;
    }
    tone.needsUpdate=true;radius.needsUpdate=true;
  }

  function updateCamera() {
    bounds = viewBounds(size.width, size.height, view);
    Object.assign(camera, { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom });
    camera.updateProjectionMatrix();
  }

  function replaceNetwork(network) {
    for (const object of objects) { scene.remove(object); object.geometry.dispose(); }
    baseRadii=network.hubs.map(hub=>hub.radius);
    objects = [
      new LineSegments(createFilamentGeometry(network), materials.filaments),
      new Mesh(createHaloGeometry(network.hubs), materials.halos),
    ];
    for (const object of objects) { object.frustumCulled = false; scene.add(object); }
    applyHighlight();
  }
  function resize(width, height) {
    size = { width: Math.max(1, width), height: Math.max(1, height) };
    updateCamera();
    renderer.setSize(size.width, size.height, false);
    composer.setPixelRatio(profile.pixelRatio);
    composer.setSize(size.width, size.height);
    bloom.setSize(size.width * profile.pixelRatio * profile.bloomScale, size.height * profile.pixelRatio * profile.bloomScale);
  }
  return {
    replaceNetwork, resize,
    setHighlight(next){highlight=next;applyHighlight();},
    setView(patch) { view = { ...view, ...patch }; updateCamera(); },
    getView() { return { ...bounds }; },
    project(anchor) { return projectAnchor(anchor, bounds); },
    setQuality(next) { profile = next; renderer.setPixelRatio(next.pixelRatio); resize(size.width, size.height); },
    setGlow(value) { bloom.strength = value; },
    pointer(nx, ny) {
      materials.uniforms.uPointer.value.set(
        camera.left + nx * (camera.right - camera.left),
        camera.top - ny * (camera.top - camera.bottom),
      );
    },
    render() { composer.render(); },
    dispose() {
      for (const object of objects) object.geometry.dispose();
      bloom.dispose(); output.dispose(); renderPass.dispose(); composer.dispose(); renderer.dispose();
    },
  };
}
