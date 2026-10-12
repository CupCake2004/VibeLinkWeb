import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const repository = 'onnx-community/Qwen3-Embedding-0.6B-ONNX';
const revision = 'c25a394dd583836952667c12f008335071b3f43d';
const expectedModelHash = '87cd124e0ef1fd1f223ebc283efccbaeac386d0b08344701c46975d0657b591f';
const root = fileURLToPath(new URL('../../frontend/models/qwen3-embedding-0.6b-c25a394d/', import.meta.url));
const files = ['config.json', 'tokenizer.json', 'tokenizer_config.json',
  'special_tokens_map.json', 'added_tokens.json', 'merges.txt', 'vocab.json',
  'onnx/model_quantized.onnx'];

async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

for (const file of files) {
  const target = join(root, file);
  await mkdir(file.includes('/') ? join(root, 'onnx') : root, { recursive: true });
  let present = false;
  try { present = (await stat(target)).isFile(); } catch (_) { /* Download below. */ }
  if (present) {
    if (file.startsWith('onnx/') && await sha256(target) !== expectedModelHash)
      throw new Error('Existing model weight hash mismatch; refusing to overwrite it.');
    console.log(`Already present: ${file}`);
    continue;
  }
  const url = `https://huggingface.co/${repository}/resolve/${revision}/${file}`;
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Download failed for ${file}: HTTP ${response.status}`);
  const temporary = `${target}.${process.pid}.part`;
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary, { flags: 'wx' }));
    if (file.startsWith('onnx/') && await sha256(temporary) !== expectedModelHash)
      throw new Error('Downloaded model weight hash mismatch.');
    await rename(temporary, target);
    console.log(`Downloaded: ${file}`);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}
