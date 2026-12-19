// まとめブログの月別アーカイブから記事の題名を全部集めて TSV にする（傾向の調査用。2026-12-19 運営者「ラビット速報の一覧を取り直してファイルに残して」）
// 使い方: node scripts/study_titles.mjs <ブログのURL> <開始YYYY-MM> <終了YYYY-MM> <出力.tsv>
// 例: node scripts/study_titles.mjs https://rabitsokuhou.2chblog.jp 2025-07 2026-12 out.tsv
// 列: 記事ID / 日時 / 題名 / カテゴリ / URL。読むだけ。1ページごとに1.5秒あける
import fs from 'node:fs/promises';
const [base0, from, to, out] = process.argv.slice(2);
const base = base0.replace(/\/$/, '');
const UA = 'Mozilla/5.0 (compatible; reco-soku-study/1.0; +https://reco-soku.com/about/)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dec = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/\s+/g, ' ').trim();
const months = [];
for (let [y, m] = from.split('-').map(Number); y * 100 + m <= Number(to.replace('-', '')); m === 12 ? (y++, m = 1) : m++) months.push(`${y}-${String(m).padStart(2, '0')}`);
const seen = new Map();
for (const mo of months) {
  let before = -1;
  for (let p = 1; p <= 400; p++) {
    const url = `${base}/archives/${mo}.html${p > 1 ? `?p=${p}` : ''}`;
    let html = '';
    for (let i = 0; i < 3 && !html; i++) {
      try { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (r.status === 404) break; if (!r.ok) throw new Error(r.status); html = await r.text(); }
      catch (e) { console.log('retry', url, e.message); await sleep(5000); }
    }
    if (!html) break;
    if (p === 1 && process.env.SAMPLE) await fs.writeFile(process.env.SAMPLE, html);
    const size0 = seen.size;
    // 記事ブロックごと（livedoor ブログの article / 見出し）に、リンク・題名・日時・カテゴリを取る
    const blocks = html.split(/<article|<div class="article-outer|<div class="article"|<h2 class="article-title/i).slice(1);
    for (const b of blocks.length ? blocks : [html]) {
      for (const m of b.matchAll(/<a[^>]+href="(https?:\/\/[^"]*\/archives\/(\d+)\.html)"[^>]*>([\s\S]*?)<\/a>/gi)) {
        const [, link, id, inner] = m; const title = dec(inner);
        if (!title || title.length < 4 || /^(続きを読む|コメント|\d+)$/.test(title) || seen.has(id)) continue;
        const date = (b.match(/datetime="([^"]+)"/) || b.match(/(\d{4})[年\/.-](\d{1,2})[月\/.-](\d{1,2})日?[^\d]{0,20}(\d{1,2}:\d{2})?/) || [])[0] || '';
        const cat = dec((b.match(/rel="tag"[^>]*>([\s\S]*?)<\/a>/) || b.match(/category[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/i) || [])[1] || '');
        seen.set(id, [id, date.replace(/^datetime="|"$/g, ''), title, cat, link, mo]);
        if (blocks.length) break; // 1ブロック1記事
      }
    }
    console.log(mo, 'p', p, '+', seen.size - size0, 'total', seen.size);
    if (seen.size === size0 || seen.size === before) break;
    before = seen.size;
    await sleep(1500);
  }
}
const rows = [...seen.values()].sort((a, b) => Number(b[0]) - Number(a[0]));
await fs.writeFile(out, 'id\tdate\ttitle\tcategory\turl\tmonth\n' + rows.map((r) => r.map((x) => String(x).replace(/\t|\n/g, ' ')).join('\t')).join('\n') + '\n');
console.log('saved', rows.length, out);
