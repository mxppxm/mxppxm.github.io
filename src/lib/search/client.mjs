import { exactMatch, rankResults } from './ranking.mjs';

const form = document.querySelector('#blog-search-form');
const field = document.querySelector('#blog-search-query');
const smart = document.querySelector('#blog-search-smart');
const status = document.querySelector('#blog-search-status');
const message = document.querySelector('#blog-search-message');
const list = document.querySelector('#blog-search-results');
const more = document.querySelector('#blog-search-more');

const pageSize = 12;
const pagefindPath = '/pagefind/pagefind.js';
let limit = pageSize;
let token = 0;
let smartEnabled = false;
let worker;
let warm = false;
let pagefind;
let rendered;
const waiting = new Map();

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
}

function announce(text, visible = '') {
  status.textContent = text;
  message.textContent = visible;
  message.hidden = !visible;
}

function loadJson(path) {
  return fetch(path).then(response => {
    if (!response.ok) throw new Error('Could not load ' + path);
    return response.json();
  });
}

function copyHighlights(node, html) {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  for (const part of parsed.body.childNodes) {
    node.append(part.nodeName === 'MARK' ? element('mark', part.textContent) : document.createTextNode(part.textContent));
  }
}

function stopWorker() {
  worker?.terminate();
  worker = undefined;
  warm = false;
  for (const request of waiting.values()) {
    clearTimeout(request.timer);
    request.reject(new Error('Smart matching stopped'));
  }
  waiting.clear();
}

function searchSemantics(config, query, requestToken) {
  worker ??= new Worker(new URL('./semantic-worker.mjs', import.meta.url), { type:'module' });
  worker.onmessage = ({ data }) => {
    const request = waiting.get(data.token);
    if (!request) return;
    clearTimeout(request.timer);
    waiting.delete(data.token);
    if (data.error) request.reject(new Error('Could not search vectors'));
    else {
      warm = true;
      request.resolve(data.candidates);
    }
  };
  worker.onerror = stopWorker;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(stopWorker, warm ? 12_000 : 75_000);
    waiting.set(requestToken, { resolve, reject, timer });
    worker.postMessage({ token: requestToken, config, query });
  });
}

const catalog = loadJson('/search/catalog.json');
catalog.then(({ semantic }) => {
  smart.hidden = !semantic || typeof Worker !== 'function' || typeof WebAssembly !== 'object';
  if (location.hash) readLocation();
}).catch(() => {
  announce('搜索暂不可用', '搜索暂不可用');
});

async function paint() {
  const view = rendered;
  if (!view) return;
  const { documents, semantic, exact, keyword, candidates, currentToken } = view;
  const pool = await Promise.all(keyword.slice(0, Math.max(20, limit)).map(async result => {
    const { meta, excerpt } = await result.data();
    return { id:Number(meta.docId), keywordExcerpt:excerpt };
  }));
  if (token !== currentToken || rendered !== view) return;
  const ranked = rankResults(pool.filter(row => documents[row.id]), candidates, exact);
  const visible = ranked.slice(0, limit);
  list.replaceChildren(...visible.map(row => {
    const doc = documents[row.id];
    const item = element('li', '', 'blog-search-result');
    const title = element('a', doc.title);
    title.href = doc.url;
    item.append(title);
    const excerpt = element('p', doc.description);
    if (row.keywordExcerpt) {
      excerpt.replaceChildren();
      copyHighlights(excerpt, row.keywordExcerpt);
    }
    item.append(excerpt);
    if (row.row != null && semantic) {
      loadJson(semantic.data + '/snippets/' + row.id + '.json').then(snippets => {
        if (list.contains(item) && snippets[row.row]) excerpt.textContent = snippets[row.row];
      }).catch(() => {});
    }
    return item;
  }));
  more.hidden = keyword.length <= limit && ranked.length <= limit;
  const count = visible.length ? visible.length + ' 条结果' : '没有结果';
  smart.toggleAttribute('data-loading', view.loading);
  const announcement = view.loading ? '正在加载智能匹配' :
    view.failure ? '智能匹配暂不可用。' + count :
    view.mixed ? '混合搜索。' + count : count;
  announce(announcement, !view.loading && !visible.length ? count : '');
}

async function submit(query) {
  const currentToken = ++token;
  limit = pageSize;
  rendered = undefined;
  more.hidden = true;
  list.replaceChildren();
  smart.removeAttribute('data-loading');
  announce(query ? '正在搜索' : '');
  if (!query) return;
  try {
    const { documents, semantic } = await catalog;
    const exact = exactMatch(query, documents);
    const fallback = {
      documents, semantic, exact, keyword: [], candidates: [],
      currentToken, loading: smartEnabled && Boolean(semantic) && exact === null,
    };
    try {
      pagefind ??= import(/* @vite-ignore */ pagefindPath).catch(error => {
        pagefind = undefined;
        throw error;
      });
      const index = await pagefind;
      const looksLikeIdentifier = /^[a-z][a-z0-9_-]{5,}$/iu.test(query) && /\d/u.test(query);
      fallback.keyword = (await index.search(looksLikeIdentifier ? '"' + query + '"' : query)).results;
    } catch {
      if (exact === null) throw new Error('Keyword search unavailable');
    }
    if (token !== currentToken) return;
    rendered = fallback;
    await paint();
    if (!fallback.loading) return;
    try {
      const candidates = await searchSemantics(semantic, query, currentToken);
      if (token !== currentToken) return;
      rendered = { ...fallback, candidates, loading:false, mixed:true };
    } catch {
      if (token !== currentToken) return;
      stopWorker();
      smartEnabled = false;
      smart.setAttribute('aria-pressed', 'false');
      rendered = { ...fallback, loading:false, failure:true };
    }
    await paint();
  } catch {
    if (token === currentToken) announce('搜索暂不可用', '搜索暂不可用');
  }
}

function readLocation() {
  const params = new URLSearchParams(location.hash.slice(1));
  field.value = (params.get('q') || '').slice(0, 160);
  void submit(field.value.trim());
}

function submitForm() {
  const value = field.value.trim();
  const params = new URLSearchParams();
  if (value) params.set('q', value);
  const fragment = params.size ? '#' + params : '';
  if (location.hash !== fragment) history.pushState(null, '', location.pathname + fragment);
  void submit(value);
}

form.addEventListener('submit', event => {
  event.preventDefault();
  submitForm();
});
window.addEventListener('popstate', readLocation);
smart.addEventListener('click', () => {
  smartEnabled = !smartEnabled;
  smart.setAttribute('aria-pressed', String(smartEnabled));
  if (!smartEnabled) stopWorker();
  submitForm();
});
more.addEventListener('click', () => {
  limit += pageSize;
  void paint().catch(() => { announce('更多结果暂时无法加载'); });
});
