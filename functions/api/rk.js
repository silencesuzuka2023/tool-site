// 物販ボックスの商品カード（画像・値段つき）。楽天市場商品検索API（2026年移行後の openapi.rakuten.co.jp）を使い、1日キャッシュする
// 鍵：Cloudflare Pages の環境変数 RAKUTEN_APP_ID（UUID）と RAKUTEN_ACCESS_KEY（pk_…）。運営者が楽天の Developer Dashboard で「Webアプリ」型・許可ドメイン reco-soku.com で登録して貼る
const AFF = '5ae38b8c.62883c72.5ae38b8d.e8fe57ba';
export async function onRequestGet({ request, env, waitUntil }) {
  const q = (new URL(request.url).searchParams.get('q') || '').slice(0, 60).trim();
  const hdr = { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' };
  if (!q || !env.RAKUTEN_APP_ID || !env.RAKUTEN_ACCESS_KEY) return new Response('null', { headers: hdr });
  const cache = caches.default; const key = new Request(`https://reco-soku.com/api/rk?q=${encodeURIComponent(q)}`);
  const hit = await cache.match(key); if (hit) return hit;
  const u = `https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20220601?applicationId=${env.RAKUTEN_APP_ID}&affiliateId=${AFF}&keyword=${encodeURIComponent(q)}&hits=5&sort=standard&imageFlag=1&availability=1&format=json&formatVersion=2`;
  let item = null;
  try {
    const r = await fetch(u, { headers: { accessKey: env.RAKUTEN_ACCESS_KEY, Referer: 'https://reco-soku.com/', Origin: 'https://reco-soku.com' } });
    const j = await r.json();
    // アダルト商品は出さない
    const it = (j.Items || []).find((x) => !/アダルト|成人向け|R18|18禁/.test(x.itemName || ''));
    if (it) item = { name: it.itemName.slice(0, 60), price: it.itemPrice, img: ((it.mediumImageUrls || [])[0] || '').replace(/\?_ex=\d+x\d+/, '?_ex=300x300'), url: it.affiliateUrl || it.itemUrl, shop: it.shopName };
  } catch {}
  const res = new Response(JSON.stringify(item), { headers: hdr });
  waitUntil(cache.put(key, res.clone()));
  return res;
}
