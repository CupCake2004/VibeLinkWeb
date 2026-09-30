import { build } from 'esbuild';
import { mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
await mkdir('vendor', { recursive: true });
await mkdir('licenses', { recursive: true });
await build({
  stdin: {
    contents: `export * from 'three';
      export { createNoise3D } from 'simplex-noise';
      export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
      export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
      export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
      export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';`,
    resolveDir: process.cwd(), sourcefile: 'dependencies.js', loader: 'js',
  },
  outfile: 'vendor/dependencies.js', bundle: true, minify: true,
  format: 'esm', target: 'es2022', legalComments: 'eof',
});
await copyFile('node_modules/three/LICENSE', 'licenses/three.txt');
await copyFile('node_modules/simplex-noise/LICENSE', 'licenses/simplex-noise.txt');
console.log('Bundled Three.js 0.186.1 + simplex-noise 4.0.3. Licenses copied.');
