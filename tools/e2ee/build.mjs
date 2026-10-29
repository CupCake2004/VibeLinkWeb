import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const runtime = new URL('../../frontend/vendor/open-e2ee-10.1.0/', import.meta.url);
const sdk = new URL('./node_modules/@open-e2ee/signal-protocol-sdk/dist/', import.meta.url);
await mkdir(fileURLToPath(runtime), { recursive: true });

const settings = {
  bundle: true, platform: 'browser', format: 'esm', target: 'es2022', minify: true,
  legalComments: 'none', sourcemap: false, metafile: true,
  nodePaths: [fileURLToPath(new URL('./node_modules/', import.meta.url))],
};
for (const [source, output] of [
  [new URL('../../frontend/crypto/conversation-e2ee.entry.mjs', import.meta.url),
    new URL('conversation-e2ee.mjs', runtime)],
  [new URL('local/store/sqlite/web/worker.js', sdk), new URL('sqlite-worker.mjs', runtime)],
]) {
  const result = await build({ ...settings,
    plugins: [{ name: 'shared-application-content-store', setup(builder) {
      // Keep one source module for application analysis/owner state and correct
      // import.meta worker/model URLs. Only the SDK graph belongs in vendor.
      // Relative to vendor/open-e2ee-* this resolves in both local /frontend/
      // serving and Hosting's frontend public root.
      builder.onResolve({ filter: /^\.\/local-conversation-store\.mjs$/ }, () =>
        ({ path: '../../crypto/local-conversation-store.mjs', external: true }));
    } }],
    entryPoints: [fileURLToPath(source)], outfile: fileURLToPath(output) });
  if (Object.keys(result.metafile.inputs).some(path => /node_modules[/\\](?:better-sqlite3|expo|react-native)[/\\]/u.test(path)))
    throw new Error('Node/native dependency unexpectedly bundled into browser crypto.');
}
await cp(fileURLToPath(new URL('local/store/sqlite/web/sqlite3mc/sqlite3.wasm', sdk)),
  fileURLToPath(new URL('sqlite3.wasm', runtime)));
for (const name of ['LICENSE', 'LICENSE-MIT', 'LICENSE-APACHE', 'NOTICE', 'THIRD_PARTY_NOTICES.md'])
  await cp(fileURLToPath(new URL(`../${name}`, sdk)), fileURLToPath(new URL(name, runtime)));
