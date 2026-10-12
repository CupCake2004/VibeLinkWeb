import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const runtime = fileURLToPath(new URL('../../frontend/vendor/transformers-3.8.1/', import.meta.url));
const dist = fileURLToPath(new URL('./node_modules/@huggingface/transformers/dist/', import.meta.url));
await mkdir(runtime, { recursive: true });

const result = await build({
  entryPoints: [fileURLToPath(new URL('../../frontend/analysis/qwen-worker-entry.mjs', import.meta.url))],
  outfile: fileURLToPath(new URL('../../frontend/vendor/transformers-3.8.1/qwen-worker.mjs', import.meta.url)),
  absWorkingDir: root,
  nodePaths: [fileURLToPath(new URL('./node_modules/', import.meta.url))],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  metafile: true,
});

const browserInputs = Object.keys(result.metafile.inputs);
if (browserInputs.some(path => /node_modules[/\\](?:sharp|onnxruntime-node)[/\\]/u.test(path)))
  throw new Error('Node-only native dependency unexpectedly bundled into the browser worker.');

for (const name of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) {
  await cp(join(dist, name), join(runtime, name));
}
await cp(join(dist, '..', 'LICENSE'), join(runtime, 'LICENSE'));
