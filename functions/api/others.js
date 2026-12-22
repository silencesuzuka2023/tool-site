// 記事下「他のまとめサイトの新着」：提携先のRSSを取って見出しを返す（20分キャッシュ、取れなければ空）
import partners from '../../config/antennas.json';
const pick = (x, tag) => { const m = x.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`)); return m ? m[1].trim() : ''; };
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
// 2026-12-21 Cloudflare「無料枠の CPU 時間（10ms）を1日100回以上超えた」→ RSS の解析結果（JSON）をキャッシュし、毎回 XML を正規表現で読まない
async function feed(p, ctx) {
  const key = new Request(`https://cache.reco-soku.com/rssj/${p.id}`); const cache = caches.default;
  const hit = await cache.match(key); if (hit) return hit.json();
  let xml = '';
  try { const res = await fetch(p.rss, { headers: { 'user-agent': 'reco-soku.com RSS reader' }, cf: { cacheTtl: 1200 } }); if (!res.ok) return []; xml = (await res.text()).slice(0, 200000); } catch { return []; }
  const items = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].slice(0, 10).map((m) => {
    const it = m[0]; const link = unesc(pick(it, 'link') || (it.match(/<link[^>]+href="([^"]+)"/) || [])[1] || '');
    return { t: unesc(pick(it, 'title')).slice(0, 80), u: link, img: '', p: p.id, site: p.name };
  }).filter((x) => x.t && /^https?:\/\//.test(x.u) && !NG.test(x.t));
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(items), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=1200' } })));
  return items;
}
// 他サイトの見出しで、性的なもの・未成年を性的に扱うもの・アダルト・賭博は出さない（サムネも出さない）
const NG = /えちえち|えっち|エチエチ|制服|ロリ|[（(]1[0-7][）)]|1[0-7]歳|JK|JC|女子高生|女子中学生|中学生|小学生|少女|エロ|エッ[チッ]|おっぱい|乳|谷間|パンツ|パンチラ|下着|水着|グラビア|セクシー|際どい|格好|裸|AV|風俗|ソープ|カジノ|オンカジ|出会い/i;
// 行き先が go.js で許すドメイン（提携先のサイト・RSS）の記事だけ出す（他ドメインはトップに戻ってしまうため）
const base = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const okHost = (p, u) => { const h = base(u); return !!h && (p.domains || [base(p.url), base(p.rss)]).filter(Boolean).some((d) => h === d || h.endsWith('.' + d)); };
export async function onRequestGet({ request, waitUntil }) {
  const g = new URL(request.url).searchParams.get('g') || 'general';
  const ckey = new Request(`https://cache.reco-soku.com/others/${encodeURIComponent(g)}/${Math.floor(Date.now() / 600e3)}`);
  const ch = await caches.default.match(ckey); if (ch) return ch; // 10分ごとに1回だけ組み立てる
  // 2026-12-19：提携先が50を超え、1回で全部取りに行くと Workers の取得回数の上限で大半が空になり、1サイトだけが並んでいた。
  // 10分ごとに順番を回して、1回あたり12サイトだけ読む（全サイトが順に表示される）
  const all0 = (partners.partners || []).filter((p) => p.active && p.rss && (p.g || ['general']).includes(g));
  const k = Math.floor(Date.now() / 600e3) * 12 % Math.max(all0.length, 1);
  // うちを掲載してくれている提携先（listed）は毎回入れる（2026-12-19 Muse「掲載先に送出を集中」）。残りは順番に回す
  const fixed = all0.filter((p) => p.listed), rest = all0.filter((p) => !p.listed);
  const k2 = rest.length ? k % rest.length : 0;
  const list = [...fixed, ...[...rest.slice(k2), ...rest.slice(0, k2)]].slice(0, 12);
  const all = (await Promise.all(list.map((p) => feed(p, { waitUntil }).catch(() => [])))).flat().filter((x) => okHost(list.find((p) => p.id === x.p), x.u));
  const out = []; const used = new Set();
  for (let i = 0; out.length < 5 && i < 10; i++) for (const p of list) { const x = all.filter((y) => y.p === p.id)[i]; if (x && !used.has(x.u) && out.length < 5) { used.add(x.u); out.push(x); } }
  const resp = new Response(JSON.stringify({ items: out }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
  waitUntil(caches.default.put(ckey, resp.clone()));
  return resp;
}
