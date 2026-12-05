import { env, pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.3/dist/transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
let model;
self.onmessage = async ({ data }) => {
  const { id, image } = data;
  try {
    model ??= pipeline('image-to-text', 'Xenova/vit-gpt2-image-captioning', {
      dtype: 'q8',
      device: 'wasm',
      revision: '918fd8579b3bda533eb09955c1ab5ac25bafaf7a',
    });
    const caption = await model;
    const result = await caption(image, { max_new_tokens: 24, num_beams: 1 });
    self.postMessage({ id, caption: result[0]?.generated_text || '' });
  } catch {
    self.postMessage({ id, caption: '' });
  }
};
