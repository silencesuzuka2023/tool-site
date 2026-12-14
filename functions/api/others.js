// 記事下「他のまとめサイトの新着」：提携先のRSSを取って見出しを返す（20分キャッシュ、取れなければ空）
import partners from '../../config/antennas.json';
const pick = (x, tag) => { const m = x.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`)); return m ? m[1].trim() : ''; };
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
async function feed(p, ctx) {
  const key = new Request(`https://cache.reco-soku.com/rss/${p.id}`); const cache = caches.default;
  let r = await cache.match(key);
  if (!r) {
    try { const res = await fetch(p.rss, { headers: { 'user-agent': 'reco-soku.com RSS reader' }, cf: { cacheTtl: 1200 } }); if (!res.ok) return []; r = new Response(await res.text(), { headers: { 'cache-control': 'max-age=1200' } }); ctx.waitUntil(cache.put(key, r.clone())); } catch { return []; }
  }
  const xml = await r.text();
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].slice(0, 10).map((m) => {
    const it = m[0]; const link = unesc(pick(it, 'link') || (it.match(/<link[^>]+href="([^"]+)"/) || [])[1] || '');
    const img = (it.match(/<enclosure[^>]+url="([^"]+)"/) || it.match(/<media:thumbnail[^>]+url="([^"]+)"/) || it.match(/<img[^>]+src="([^"]+)"/) || [])[1] || '';
    return { t: unesc(pick(it, 'title')).slice(0, 80), u: link, img: unesc(img), p: p.id, site: p.name };
  }).filter((x) => x.t && /^https?:\/\//.test(x.u) && !NG.test(x.t)).map((x) => ({ ...x, img: '' }));
}
// 他サイトの見出しで、性的なもの・未成年を性的に扱うもの・アダルト・賭博は出さない（サムネも出さない）
const NG = /[（(]1[0-7][）)]|1[0-7]歳|JK|JC|女子高生|女子中学生|中学生|小学生|少女|エロ|エッ[チッ]|おっぱい|乳|谷間|パンツ|パンチラ|下着|水着|グラビア|セクシー|際どい|格好|裸|AV|風俗|ソープ|カジノ|オンカジ|出会い/i;
export async function onRequestGet({ request, waitUntil }) {
  const g = new URL(request.url).searchParams.get('g') || 'general';
  const list = (partners.partners || []).filter((p) => p.active && (p.g || ['general']).includes(g));
  const all = (await Promise.all(list.map((p) => feed(p, { waitUntil })))).flat();
  const out = []; const used = new Set();
  for (let i = 0; out.length < 5 && i < 10; i++) for (const p of list) { const x = all.filter((y) => y.p === p.id)[i]; if (x && !used.has(x.u) && out.length < 5) { used.add(x.u); out.push(x); } }
  return new Response(JSON.stringify({ items: out }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
