// まとめブログの月別アーカイブから記事の題名を全部集めて TSV にする（傾向の調査用。2026-12-19 運営者「ラビット速報の一覧を取り直してファイルに残して」）
// 使い方: node scripts/study_titles.mjs <ブログのURL> <開始YYYY-MM> <終了YYYY-MM> <出力.tsv>
// 例: node scripts/study_titles.mjs https://rabitsokuhou.2chblog.jp 2025-07 2026-12 out.tsv
// 列: 記事ID / 日時 / 題名 / カテゴリ / URL / 月 / 元スレ>>1の名前欄（板の見分け） / >>1の日時とID / 抜粋の画像の数。読むだけ。1ページごとに1.5秒あける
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
    // livedoor ブログ：記事ごとに ld_blog_vars.articles.push({ id, title, categories, date }) がある。続く本文の先頭のレスから元スレの名前欄・日時（板の見分け）も取る
    const parts = html.split('ld_blog_vars.articles.push(').slice(1);
    for (const part of parts) {
      const id = (part.match(/id\s*:\s*'(\d+)'/) || [])[1];
      if (!id || seen.has(id)) continue;
      const title = dec(((part.match(/title\s*:\s*'((?:[^'\\]|\\.)*)'/) || [])[1] || '').replace(/\\'/g, "'"));
      const date = (part.match(/date\s*:\s*'([^']+)'/) || [])[1] || '';
      const cats = [...((part.match(/categories\s*:\s*\[([\s\S]*?)\]\s*,\s*\n/) || [])[1] || '').matchAll(/name\s*:\s*'([^']*)'/g)].map((m) => m[1]).filter(Boolean).join('|');
      const body = part.split('<!-- end entry -->')[0];
      const h = body.match(/<div[^>]*id="resid(\d+)"[^>]*>\s*<div[^>]*>\s*\d+：(?:<span[^>]*>)?([\s\S]*?)(?:<\/span>)?：([^<]*?)<\/div>/);
      const imgs = (body.match(/<img[^>]+class="pict"/g) || []).length;
      seen.set(id, [id, date, title, cats, `${base}/archives/${id}.html`, mo, h ? dec(h[2]) : '', h ? dec(h[3]) : '', imgs]);
    }
    console.log(mo, 'p', p, '+', seen.size - size0, 'total', seen.size);
    if (seen.size === size0 || seen.size === before) break;
    before = seen.size;
    await sleep(1500);
  }
}
const rows = [...seen.values()].sort((a, b) => Number(b[0]) - Number(a[0]));
await fs.writeFile(out, 'id\tdate\ttitle\tcategory\turl\tmonth\tres1_name\tres1_date_id\timages_in_excerpt\n' + rows.map((r) => r.map((x) => String(x).replace(/\t|\n/g, ' ')).join('\t')).join('\n') + '\n');
console.log('saved', rows.length, out);
