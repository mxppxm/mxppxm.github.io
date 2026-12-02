import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createIndex, close } from 'pagefind';
import { collectDocuments, keywordHtml } from './search/content.mjs';
import { buildSemantic } from './search/semantic.mjs';

const dist = resolve('dist');
const searchDir = resolve(dist, 'search');
const documents = await collectDocuments(dist);
if (!documents.length) throw new Error('No public documents available for search');
const { index, errors } = await createIndex();
if (errors.length) throw new Error(errors.join('\n'));
try {
  for (const [id, doc] of documents.entries()) {
    const result = await index.addHTMLFile({ url: doc.url, content: keywordHtml(doc, id) });
    if (result.errors.length) throw new Error(result.errors.join('\n'));
  }
  const written = await index.writeFiles({ outputPath: resolve(dist, 'pagefind') });
  if (written.errors.length) throw new Error(written.errors.join('\n'));
} finally {
  await close();
}

await mkdir(searchDir, { recursive: true });
let semantic = null;
if (process.env.SEARCH_SKIP_SEMANTIC !== '1') {
  try {
    semantic = await buildSemantic({ dist, searchDir, documents });
  } catch (error) {
    console.warn('Smart matching skipped; Pagefind will still be published:', error.message);
  }
}
await writeFile(resolve(searchDir, 'catalog.json'), JSON.stringify({
  documents: documents.map(({ paragraphs, tags, ...metadata }) => metadata),
  semantic,
}));
console.log('Search indexed', documents.length, 'public entries. Smart matching:', Boolean(semantic));
