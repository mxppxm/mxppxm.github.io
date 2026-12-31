// 给镜像站用：把构建产物里指向主站的绝对地址换成镜像域名（canonical、og、站点地图、文内链接）。
// 只换 dist 里确实存在的页面，其余链接保持原样。用法：node scripts/retarget-site.mjs <目录> <https://域名>
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [dir, origin] = process.argv.slice(2);
if (!dir || !/^https:\/\/[a-z0-9.-]+$/.test(origin || '')) {
  throw new Error('用法：node scripts/retarget-site.mjs <目录> <https://域名>');
}
const root = resolve(dir);
const isFile = (path) => stat(path).then((s) => s.isFile(), () => false);
const known = new Map();
async function exists(pathname) {
  if (!known.has(pathname)) {
    let path = pathname;
    try { path = decodeURI(pathname); } catch {}
    const file = join(root, path);
    known.set(pathname, (await isFile(file)) || (await isFile(join(file, 'index.html'))));
  }
  return known.get(pathname);
}

const pattern = /https:\/\/mxppxm\.github\.io(\/[^\s"'<>()[\]\\`，。]*)?/g;
let files = 0, links = 0;
const kept = new Set();
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(html|xml|txt)$/.test(entry.name)) continue;
  const file = join(entry.parentPath ?? entry.path, entry.name);
  const text = await readFile(file, 'utf8');
  if (!text.includes('https://mxppxm.github.io')) continue;
  const matches = new Set([...text.matchAll(pattern)].map((m) => (m[1] || '/').replace(/[?#].*$/, '')));
  for (const path of matches) await exists(path);
  const next = text.replace(pattern, (all, path = '') => {
    if (!known.get((path || '/').replace(/[?#].*$/, ''))) { kept.add(all); return all; }
    links += 1;
    return origin + path;
  });
  if (next !== text) { await writeFile(file, next); files += 1; }
}
console.log(`Retargeted ${links} links in ${files} files to ${origin}; kept ${kept.size}`, [...kept].slice(0, 10));
