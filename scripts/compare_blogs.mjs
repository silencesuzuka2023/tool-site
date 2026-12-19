// まとめブログ（ラビット速報）の直近の記事の元スレを、レコ速が「一覧で見たか・本文を取ったか・記事にしたか」照合して、拾えた割合を残す
// （2026-12-19 運営者「キニ速・ラビット速報を真似て、拾えた割合を毎日」）。読むだけ。1ページごとに1.5秒あける。
// キニ速（blog.livedoor.jp/kinisoku）は GitHub Actions からは取れないので、ここでは扱わない（元スレの9割超がおーぷん2ちゃんねる）。
// 使い方: DATA_DIR=databranch/data node scripts/compare_blogs.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
const DATA = process.env.DATA_DIR || 'data';
const UA = 'Mozilla/5.0 (compatible; reco-soku-study/1.0; +https://reco-soku.com/about/)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u) => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) return await r.text(); } catch {} await sleep(4000); } return ''; };
const jst = (d) => new Date(d.getTime() + 9 * 3600e3);
const now = jst(new Date());
const BASE = 'https://rabitsokuhou.2chblog.jp';

// 元スレの名前欄から板を決める
const boardOf = (name, frac) => {
  if (/それでも動く名無し/.test(name)) return { bbs: 'livegalileo', label: '5ch なんG' };
  if (/風吹けば名無し/.test(name)) return { bbs: 'livejupiter', label: '5ch なんJ' };
  if (/VIPがお送りします/.test(name)) return frac === 3 ? { bbs: null, label: 'おーぷん VIP' } : { bbs: 'news4vip', label: '5ch VIP' };
  if (/^名無し$/.test(name) && frac === 3) return { bbs: null, label: 'おーぷん なんJ' };
  if (/★/.test(name)) return { bbs: ['mnewsplus', 'newsplus'], label: '5ch ニュース速報+・芸スポ' };
  if (/\[[^\]]+\]$/.test(name)) return { bbs: ['news', 'poverty'], label: '5ch ニュー速・嫌儲' };
  return { bbs: null, label: 'その他' };
};

const months = [now.toISOString().slice(0, 7)];
const ids = [];
for (const mo of months) for (let p = 1; p <= 3; p++) {
  const h = await get(`${BASE}/archives/${mo}.html${p > 1 ? `?p=${p}` : ''}`);
  for (const m of h.matchAll(/ld_blog_vars\.articles\.push\(\{\s*id\s*:\s*'(\d+)'[\s\S]*?date\s*:\s*'([^']+)'/g)) if (!ids.some((x) => x.id === m[1])) ids.push({ id: m[1], date: m[2] });
  await sleep(1500);
}
// 直近48時間の記事
const since = new Date(now.getTime() - 48 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const recent = ids.filter((x) => x.date >= since).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 80);

const seen = {};
for (let d = 0; d < 4; d++) { const day = new Date(now.getTime() - d * 86400e3).toISOString().slice(0, 10).replace(/-/g, ''); try { Object.assign(seen, JSON.parse(await fs.readFile(path.join(DATA, 'seen', `${day}.json`), 'utf8'))); } catch {} }
const published = new Set(JSON.parse(await fs.readFile(path.join(DATA, 'published.json'), 'utf8')));
const threads = new Set((await fs.readdir(path.join(DATA, 'threads'))).map((f) => f.replace(/\.json$/, '')));

const rows = [];
for (const a of recent) {
  const h = await get(`${BASE}/archives/${a.id}.html`);
  await sleep(1500);
  const title = ((h.match(/<title>([^<]*)/) || [])[1] || '').replace(/｜ラビット速報.*$/, '');
  const m = h.match(/content="\s*1\s*[：:]\s*([^：:"]{0,40}?)\s*[：:]\s*(20\d\d)\/(\d\d)\/(\d\d)\(.\)\s*(\d\d):(\d\d):(\d\d)(?:\.(\d+))?/);
  if (!m) { rows.push({ id: a.id, date: a.date, title, board: '元スレ不明' }); continue; }
  const frac = (m[8] || '').length;
  const b = boardOf(m[1].trim(), frac);
  const key = Math.round(Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5] - 9, +m[6], +m[7]) / 1000);
  const cands = (b.bbs ? [].concat(b.bbs) : []).flatMap((bbs) => [-2, -1, 0, 1, 2].map((d) => `${bbs}_${key + d}`));
  const hit = (set) => cands.find((c) => (set instanceof Set ? set.has(c) : c in set)) || null;
  rows.push({ id: a.id, date: a.date, title, board: b.label, key, seen: !!hit(seen), fetched: !!hit(threads), published: !!hit(published), tid: hit(seen) || hit(threads) || null });
}
const by = {};
for (const r of rows) { const k = r.board; by[k] = by[k] || { n: 0, seen: 0, fetched: 0, published: 0 }; by[k].n++; for (const f of ['seen', 'fetched', 'published']) if (r[f]) by[k][f]++; }
const tot = rows.reduce((o, r) => ({ n: o.n + 1, seen: o.seen + !!r.seen, fetched: o.fetched + !!r.fetched, published: o.published + !!r.published }), { n: 0, seen: 0, fetched: 0, published: 0 });
const out = { at: now.toISOString().slice(0, 16), blog: 'ラビット速報', total: tot, byBoard: by, rows };
await fs.mkdir(path.join(DATA, 'compare'), { recursive: true });
await fs.writeFile(path.join(DATA, 'compare', `rabit_${now.toISOString().slice(0, 10).replace(/-/g, '')}.json`), JSON.stringify(out, null, 1));
console.log(`ラビット速報 直近48時間 ${tot.n}本：一覧で見た ${tot.seen}・本文を取った ${tot.fetched}・記事にした ${tot.published}`);
for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${v.n}本（見た ${v.seen}・本文 ${v.fetched}・記事 ${v.published}）`);
