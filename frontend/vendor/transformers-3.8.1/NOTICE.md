# Vendored browser runtime

`qwen-worker.mjs` is bundled from `@huggingface/transformers` 3.8.1
(Apache-2.0), `onnxruntime-web` 1.22.0-dev.20250409-89f8206ba4 (MIT),
`onnxruntime-common` (MIT), and `@huggingface/jinja` (MIT). The adjacent
ONNX Runtime Web WASM and JSEP module come from the same pinned Transformers.js
package. Upstream: https://github.com/huggingface/transformers.js and
https://github.com/microsoft/onnxruntime.

The model weights and tokenizer are pinned separately in
`../../models/qwen3-embedding-0.6b-c25a394d/model-manifest.json`.
No conversation text is sent to either upstream project by this worker.
