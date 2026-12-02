import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const revision = '75c43b069aac4d136ba6bc1122f995fedcfd2781';
const model = 'Xenova/bge-small-zh-v1.5';
const engine = 'engine-' + revision.slice(0, 12) + '-3.8.1';
const dimensions = 512;
const rowSize = 8 + dimensions;
const pageLimit = 990_000_000;
const modelFiles = {
  'config.json': 'd4193ead3a810fd694fa8a31d7fc72fbaebc0668b603e398734bf2f6538ff42f',
  'tokenizer.json': '48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26',
  'tokenizer_config.json': 'e6f3b96db926a37d4039995fbf5ad17de158dfb8f6343d607e4dbaad18d75f5a',
  'onnx/model_quantized.onnx': '15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc',
};
const cache = resolve('.search-cache');
const snapshot = join(cache, engine + '-snapshot.bin');
const sha = value => createHash('sha256').update(value).digest('hex');

async function fetchAsset(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + url);
  return Buffer.from(await response.arrayBuffer());
}

async function prepareModel(runtime) {
  const files = Object.entries(modelFiles);
  await Promise.all(files.map(async ([name, checksum]) => {
    const local = join(cache, 'models', model, name);
    const cached = await readFile(local).catch(() => null);
    if (!cached || sha(cached) !== checksum) {
      const data = await fetchAsset('https://huggingface.co/' + model + '/resolve/' + revision + '/' + name);
      if (sha(data) !== checksum) throw new Error('Model checksum mismatch for ' + name);
      await mkdir(dirname(local), { recursive: true });
      await writeFile(local, data);
    }
    const output = join(runtime, 'models', model, name);
    await mkdir(dirname(output), { recursive: true });
    await copyFile(local, output);
  }));
}

function passagesFor(doc) {
  const chars = Array.from(doc.paragraphs.join('\n') || doc.description || doc.title);
  const result = [];
  for (let start = 0; start < chars.length; start += 290) {
    const end = Math.min(start + 330, chars.length);
    const text = chars.slice(start, end).join('').trim();
    if (text) result.push(text);
    if (end === chars.length) break;
  }
  return result;
}

async function totalBytes(directory) {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    total += entry.isDirectory() ? await totalBytes(path) : (await stat(path)).size;
    if (total >= pageLimit) return total;
  }
  return total;
}

async function previousRows() {
  let keys;
  let vectors;
  try {
    const contents = await readFile(snapshot);
    const boundary = contents.readUInt32LE(0) + 4;
    keys = contents.subarray(4, boundary);
    vectors = contents.subarray(boundary);
  } catch {
    if (process.env.GITHUB_ACTIONS !== 'true') return new Map();
    try {
      const site = 'https://mxppxm.github.io';
      const { semantic } = JSON.parse(await fetchAsset(site + '/search/catalog.json'));
      if (semantic?.engine !== engine || !/^\/search\/semantic-[a-f0-9]{24}$/u.test(semantic.data)) return new Map();
      [keys, vectors] = await Promise.all([
        fetchAsset(site + semantic.data + '/keys.json'),
        fetchAsset(site + semantic.data + '/vectors.bin'),
      ]);
    } catch {
      return new Map();
    }
  }
  try {
    const list = JSON.parse(keys);
    if (!Array.isArray(list) || vectors.length !== list.length * rowSize) return new Map();
    return new Map(list.map((key, row) => [key, vectors.subarray(row * rowSize + 4, (row + 1) * rowSize)]));
  } catch {
    return new Map();
  }
}

function packVector(output, offset, values) {
  let maximum = 0;
  for (const value of values) maximum = Math.max(maximum, Math.abs(value));
  const scale = maximum / 127 || 1;
  output.writeFloatLE(scale, offset);
  for (const [column, value] of values.entries()) output.writeInt8(Math.round(value / scale), offset + 4 + column);
}

export async function buildSemantic({ dist, searchDir, documents }) {
  const staging = join(searchDir, '.semantic-build');
  const runtime = join(staging, engine);
  const snippets = join(staging, 'snippets');
  await rm(staging, { recursive: true, force: true });
  await mkdir(join(runtime, 'ort'), { recursive: true });
  await mkdir(snippets, { recursive: true });
  try {
    await prepareModel(runtime);
    const jsPackage = resolve('node_modules/@huggingface/transformers');
    const ortPackage = resolve('node_modules/onnxruntime-web');
    await Promise.all([
      copyFile(join(jsPackage, 'dist/transformers.min.js'), join(runtime, 'transformers.min.js')),
      copyFile(join(ortPackage, 'dist/ort-wasm-simd-threaded.jsep.mjs'), join(runtime, 'ort/ort-wasm-simd-threaded.jsep.mjs')),
      copyFile(join(ortPackage, 'dist/ort-wasm-simd-threaded.jsep.wasm'), join(runtime, 'ort/ort-wasm-simd-threaded.jsep.wasm')),
      copyFile(resolve('scripts/search/onnx-license.txt'), join(runtime, 'ONNX-LICENSE')),
      copyFile(resolve('scripts/search/transformers-license.txt'), join(runtime, 'TRANSFORMERS-LICENSE')),
      copyFile(resolve('scripts/search/model-license.txt'), join(runtime, 'MODEL-LICENSE')),
    ]);
    const rows = [];
    for (const [docId, doc] of documents.entries()) {
      const byRow = {};
      for (const text of passagesFor(doc)) {
        byRow[rows.length] = text;
        const input = [doc.title, doc.tags.join(' '), text].filter(Boolean).join('\n');
        rows.push({ docId, input, key: sha(input) });
      }
      await writeFile(join(snippets, docId + '.json'), JSON.stringify(byRow));
    }
    const keys = JSON.stringify(rows.map(row => row.key));
    const version = sha(engine + JSON.stringify(documents.map(doc => doc.url)) + keys).slice(0, 24);
    const indexed = Buffer.alloc(rows.length * rowSize);
    const previous = await previousRows();
    const changed = [];
    for (const [i, row] of rows.entries()) {
      const offset = i * rowSize;
      indexed.writeUInt32LE(row.docId, offset);
      const found = previous.get(row.key);
      if (found) found.copy(indexed, offset + 4);
      else changed.push(i);
    }
    if (changed.length) {
      const { env, pipeline } = await import('@huggingface/transformers');
      env.localModelPath = join(runtime, 'models') + '/';
      env.allowLocalModels = true;
      env.allowRemoteModels = false;
      const extract = await pipeline('feature-extraction', model, {
        device: 'cpu', dtype: 'q8',
        session_options: { intraOpNumThreads: 4, interOpNumThreads: 1 },
      });
      try {
        for (let i = 0; i < changed.length; i += 12) {
          const batch = changed.slice(i, i + 12);
          const output = await extract(batch.map(row => rows[row].input), { pooling:'cls', normalize:true });
          if (output.dims.at(-1) !== dimensions) throw new Error('Unexpected embedding dimensions');
          for (const [position, row] of batch.entries()) {
            const start = position * dimensions;
            packVector(indexed, row * rowSize + 4, output.data.subarray(start, start + dimensions));
          }
          if (i % 1200 === 0) console.log('Search embeddings:', i + batch.length, '/', changed.length);
        }
      } finally {
        await extract.dispose();
      }
    }
    const name = 'semantic-' + version;
    const outputDir = join(staging, name);
    await mkdir(outputDir, { recursive: true });
    await rename(snippets, join(outputDir, 'snippets'));
    await writeFile(join(outputDir, 'vectors.bin'), indexed);
    await writeFile(join(outputDir, 'keys.json'), keys);
    if (await totalBytes(dist) >= pageLimit) throw new Error('Adding smart matching would exceed the Pages size budget');
    await rename(runtime, join(searchDir, engine));
    await rename(outputDir, join(searchDir, name));
    try {
      const keyBytes = Buffer.from(keys);
      const header = Buffer.alloc(4);
      header.writeUInt32LE(keyBytes.length);
      const temporary = snapshot + '.' + process.pid;
      await writeFile(temporary, Buffer.concat([header, keyBytes, indexed]));
      await rename(temporary, snapshot);
    } catch (error) {
      console.warn('Could not cache search vectors locally:', error.message);
    }
    console.log('Search prepared', rows.length, 'passages;', changed.length, 'encoded this build.');
    return { engine, data: '/search/' + name, count: rows.length, dimensions };
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
