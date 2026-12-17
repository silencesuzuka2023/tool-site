// 記事下の物販カード用に、Yahoo!ショッピングの商品（画像・商品名・値段）を取る（2026-12-17 運営者「商品名も画像も出ていない」）
// build.mjs が書いた config/shop_queries.json の検索語ごとに、上位6商品を config/shop_items.json に貯める。7日たったものだけ取り直す。
// GitHub Actions（popular.yml）で YAHOO_APPID を使って動く。リンクは表示時に もしもアフィリエイト経由にする（build.mjs）。
import fs from 'node:fs/promises';
const APPID = process.env.YAHOO_APPID;
if (!APPID) { console.log('YAHOO_APPID なし'); process.exit(0); }
const queries = JSON.parse(await fs.readFile('config/shop_queries.json', 'utf8').catch(() => '[]'));
const cache = JSON.parse(await fs.readFile('config/shop_items.json', 'utf8').catch(() => '{}'));
const now = Date.now(), MAX = Number(process.env.SHOP_MAX || 100);
let n = 0;
for (const q of queries) {
  if (n >= MAX) break;
  if (cache[q] && now - cache[q].at < 7 * 864e5) continue;
  const u = `https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch?appid=${APPID}&query=${encodeURIComponent(q)}&results=6&sort=-score&image_size=300&in_stock=true`;
  try {
    const r = await fetch(u); n++;
    if (r.status === 429) { console.log('429 待つ', q); await new Promise((z) => setTimeout(z, 15000)); continue; }
    if (!r.ok) { console.log('NG', r.status, q); await new Promise((z) => setTimeout(z, 2500)); continue; }
    const j = await r.json();
    const items = (j.hits || []).filter((h) => h.url && (h.exImage?.url || h.image?.medium)).map((h) => ({ n: h.name, u: h.url, i: h.exImage?.url || h.image.medium, p: h.price, s: h.seller?.name || '' }))
      .sort((x, y) => ((y.p >= 1000 && y.p <= 10000) - (x.p >= 1000 && x.p <= 10000))).slice(0, 6); // 衝動買いしやすい1,000〜10,000円を先に（Muse）
    let its = items;
    if (!its.length && q.split(/\s+/).length > 1) {
      const q2 = [q.split(/\s+/)[0], q.split(/\s+/).slice(-1)[0]].join(' ');
      await new Promise((z) => setTimeout(z, 2500));
      const r2 = await fetch(`https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch?appid=${APPID}&query=${encodeURIComponent(q2)}&results=6&sort=-score&image_size=300&in_stock=true`); n++;
      if (r2.ok) its = ((await r2.json()).hits || []).filter((h) => h.url && (h.exImage?.url || h.image?.medium)).slice(0, 6).map((h) => ({ n: h.name, u: h.url, i: h.exImage?.url || h.image.medium, p: h.price, s: h.seller?.name || '' }));
    }
    cache[q] = { at: now, items: its };
  } catch (e) { console.log('ERR', q, String(e).slice(0, 80)); }
  await new Promise((z) => setTimeout(z, 2500));
  if (n % 50 === 0) await fs.writeFile('config/shop_items.json', JSON.stringify(cache)); // 途中で止まっても失わないように
}
// 使われなくなった検索語は30日で捨てる
for (const k of Object.keys(cache)) if (!queries.includes(k) && now - cache[k].at > 30 * 864e5) delete cache[k];
await fs.writeFile('config/shop_items.json', JSON.stringify(cache));
console.log('queries', queries.length, 'fetched', n, 'cached', Object.keys(cache).length);
