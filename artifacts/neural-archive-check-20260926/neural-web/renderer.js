import {
  WebGLRenderer, Scene, OrthographicCamera, Color, Vector2, LineSegments, Mesh,
  ACESFilmicToneMapping, SRGBColorSpace, EffectComposer, RenderPass, UnrealBloomPass, OutputPass,
} from './vendor/dependencies.js';
import { WORLD } from './config.js';
import { createFilamentGeometry, createHaloGeometry } from './geometry.js';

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
  let objects = [], size = { width: 1, height: 1 }, profile = quality;

  function replaceNetwork(network) {
    for (const object of objects) { scene.remove(object); object.geometry.dispose(); }
    objects = [
      new LineSegments(createFilamentGeometry(network), materials.filaments),
      new Mesh(createHaloGeometry(network.hubs), materials.halos),
    ];
    for (const object of objects) { object.frustumCulled = false; scene.add(object); }
  }
  function resize(width, height) {
    size = { width: Math.max(1, width), height: Math.max(1, height) };
    const aspect = size.width / size.height;
    // Preserve fine filaments on small screens by cropping around the main hub.
    const worldHeight = WORLD.height;
    const worldWidth = Math.max(520, worldHeight * aspect);
    const center = aspect < 1.25 ? 250 : 0;
    camera.left = center - worldWidth / 2;
    camera.right = center + worldWidth / 2;
    camera.top = worldHeight / 2;
    camera.bottom = -worldHeight / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(size.width, size.height, false);
    composer.setPixelRatio(profile.pixelRatio);
    composer.setSize(size.width, size.height);
    bloom.setSize(size.width * profile.pixelRatio * profile.bloomScale, size.height * profile.pixelRatio * profile.bloomScale);
  }
  return {
    replaceNetwork, resize,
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
