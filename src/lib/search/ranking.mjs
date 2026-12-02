const digits = '零一二三四五六七八九';

function chapterNumber(input) {
  if (/^\d+$/u.test(input)) return Number(input);
  let number = 0;
  let digit = 0;
  for (const character of input) {
    const unit = { 十: 10, 百: 100, 千: 1000 }[character];
    if (unit) {
      number += (digit || 1) * unit;
      digit = 0;
    } else {
      digit = digits.indexOf(character === '两' ? '二' : character === '〇' ? '零' : character);
    }
  }
  return number + digit;
}

export function exactMatch(query, documents) {
  const text = query.normalize('NFKC').replace(/\s+/gu, '');
  const chapter = text.includes('槐树下') && text.match(/第([\d零〇一二两三四五六七八九十百千]+)章/u);
  const date = text.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/u);
  if (!chapter && !date) return null;
  const day = date?.slice(1).map(value => value.padStart(2, '0')).join('-');
  const match = documents.findIndex(doc => {
    if (chapter) return doc.url === '/articles/novel-chapter-' + String(chapterNumber(chapter[1])).padStart(3, '0') + '/';
    const series = doc.title.split(/[：:]/u, 1)[0]
      .replace(/^\p{Extended_Pictographic}\s*/u, '').replace(/#\s*\d+.*$/u, '').replace(/\s+/gu, '');
    return doc.date === day && series.length > 2 && text.includes(series);
  });
  return match < 0 ? null : match;
}

export function rankResults(keyword, semantic, exact) {
  const ranks = new Map();
  for (const list of [keyword, semantic]) {
    for (const [offset, candidate] of list.entries()) {
      const previous = ranks.get(candidate.id);
      ranks.set(candidate.id, {
        ...previous,
        ...candidate,
        // Reciprocal rank fusion preserves the contribution of both indexes.
        rank: (previous?.rank || 0) + 1 / (61 + offset),
      });
    }
  }
  if (exact !== null && !ranks.has(exact)) ranks.set(exact, { id: exact, rank: 0 });
  return [...ranks.values()].sort((a, b) => {
    if (a.id === exact) return -1;
    if (b.id === exact) return 1;
    return b.rank - a.rank;
  });
}
