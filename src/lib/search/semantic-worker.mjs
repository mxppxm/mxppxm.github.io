const model = 'Xenova/bge-small-zh-v1.5';
let ready;
let jobs = Promise.resolve();

async function prepare(config) {
  const base = '/search/' + config.engine + '/';
  const { env, pipeline } = await import(/* @vite-ignore */ base + 'transformers.min.js');
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  env.localModelPath = base + 'models/';
  env.backends.onnx.wasm.wasmPaths = base + 'ort/';
  env.backends.onnx.wasm.numThreads = 1;

  const [modelInput, vectors] = await Promise.all([
    pipeline('feature-extraction', model, { device:'wasm', dtype:'q8' }),
    fetch(config.data + '/vectors.bin').then(response => {
      if (!response.ok) throw new Error('Could not load vectors');
      return response.arrayBuffer();
    }),
  ]);
  if (vectors.byteLength !== config.count * (config.dimensions + 8)) throw new Error('Unexpected search index size');
  return { modelInput, bytes: new DataView(vectors), values: new Int8Array(vectors) };
}

async function retrieve({ config, query }) {
  ready ??= prepare(config);
  const { modelInput, bytes, values } = await ready;
  const { data: embedding } = await modelInput(
    ['为这个句子生成表示以用于检索相关文章：' + query],
    { pooling:'cls', normalize:true },
  );
  const best = new Map();
  const { dimensions, count } = config;
  for (let row = 0; row < count; row++) {
    const start = row * (dimensions + 8);
    const id = bytes.getUint32(start, true);
    let sum = 0;
    for (let column = 0; column < dimensions; column++) {
      sum += values[start + 8 + column] * embedding[column];
    }
    const score = sum * bytes.getFloat32(start + 4, true);
    // Keep related passages near the best result and a conservative absolute similarity floor.
    if (score >= 0.55 && score > (best.get(id)?.score ?? -1)) best.set(id, { id, row, score });
  }
  const results = [...best.values()].sort((a, b) => b.score - a.score);
  return results.filter(row => row.score >= results[0].score - 0.06).slice(0, 20);
}

self.onmessage = event => {
  const { token } = event.data;
  jobs = jobs.then(async () => {
    try {
      self.postMessage({ token, candidates: await retrieve(event.data) });
    } catch {
      self.postMessage({ token, error: true });
    }
  });
};
