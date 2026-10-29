import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const runtime = fileURLToPath(new URL('../../frontend/vendor/transformers-4.3.1/', import.meta.url));
const dist = fileURLToPath(new URL('./node_modules/@huggingface/transformers/dist/', import.meta.url));
const ortDist = fileURLToPath(new URL('./node_modules/onnxruntime-web/dist/', import.meta.url));
await mkdir(runtime, { recursive: true });

const result = await build({
  entryPoints: [fileURLToPath(new URL('../../frontend/analysis/qwen-worker-entry.mjs', import.meta.url))],
  outfile: join(runtime, 'qwen-worker.mjs'),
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

// ORT 1.31's webgpu entry uses the asyncify runtime even for WASM inference.
// Copy JS and WASM from the same installed runtime, never mix major versions.
for (const name of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) {
  await cp(join(ortDist, name), join(runtime, name));
}
await cp(join(dist, '..', 'LICENSE'), join(runtime, 'LICENSE'));
// The npm runtime package omits its license file; preserve the upstream MIT
// notice from https://github.com/microsoft/onnxruntime/blob/main/LICENSE.
await cp(fileURLToPath(new URL('./ONNXRUNTIME-LICENSE', import.meta.url)), join(runtime, 'ONNXRUNTIME-LICENSE'));
