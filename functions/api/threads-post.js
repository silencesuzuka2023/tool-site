// Threads（@recosoku）への自動投稿（2026-12-14 運営者の指示。Museとの相談で1日最大5本、7〜23時だけ、2時間半以上あける）
// 見張り役の Worker が1時間おきにここを呼ぶ。話題のRSS（アンテナ向けに絞った分）から、まだ投稿していない一番新しい記事を1本投稿する
// 鍵：Cloudflare Pages の環境変数 THREADS_TOKEN（運営者が貼る。Claude は値を見ない）。60日で切れるので、D1 に保存して30日ごとに自動で延長する
const API = 'https://graph.threads.net/v1.0';
const PER_DAY = 5, GAP_H = 2.5;

export async function onRequestPost({ request, env }) {
  const db = env.DB; const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
  if (!db) return out({ ok: false, error: 'no db' });
  await db.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS threads_posts (slug TEXT PRIMARY KEY, at INTEGER, post_id TEXT)').run();
  const get = async (k) => (await db.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first())?.v;
  const set = (k, v) => db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v)).run();

  // 鍵：D1 のものを優先。環境変数が新しく貼り直されたら（先頭が変わったら）そちらに切り替える
  let token = await get('threads_token'); const envTok = env.THREADS_TOKEN || '';
  if (envTok && (await get('threads_env_head')) !== envTok.slice(0, 12)) { token = envTok; await set('threads_token', token); await set('threads_env_head', envTok.slice(0, 12)); await set('threads_token_at', Date.now()); }
  if (!token) return out({ ok: false, error: 'THREADS_TOKEN が未設定' });
  // 30日たったら延長
  if (Date.now() - Number((await get('threads_token_at')) || 0) > 30 * 86400e3) {
    const r = await fetch(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(token)}`);
    const j = await r.json().catch(() => ({}));
    if (j.access_token) { token = j.access_token; await set('threads_token', token); await set('threads_token_at', Date.now()); }
  }

  // 時間帯・本数・間隔
  const now = Date.now(); const jstH = new Date(now + 9 * 3600e3).getUTCHours();
  if (jstH < 7 || jstH >= 23) return out({ ok: true, skip: '時間外' });
  const dayStart = Date.UTC(...(() => { const d = new Date(now + 9 * 3600e3); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; })()) - 9 * 3600e3;
  const today = (await db.prepare('SELECT COUNT(*) AS n FROM threads_posts WHERE at >= ?').bind(dayStart).first()).n;
  const last = (await db.prepare('SELECT MAX(at) AS t FROM threads_posts').first()).t || 0;
  if (today >= PER_DAY) return out({ ok: true, skip: '今日の上限' });
  if (now - last < GAP_H * 3600e3) return out({ ok: true, skip: '間隔' });

  // 候補：話題のRSSの新しい順で、6時間以内・未投稿
  const rss = await (await fetch(new URL('/rss-general.xml', request.url))).text();
  const items = [...rss.matchAll(/<item><title>([^<]*)<\/title><link>([^<]*)<\/link>[\s\S]*?<pubDate>([^<]*)<\/pubDate>/g)].map((m) => ({ title: m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"), url: m[2], at: Date.parse(m[3]) }));
  let pick = null;
  for (const it of items) {
    if (now - it.at > 6 * 3600e3) continue;
    const slug = it.url.replace(/\/$/, '').split('/').pop();
    if (await db.prepare('SELECT 1 FROM threads_posts WHERE slug = ?').bind(slug).first()) continue;
    pick = { ...it, slug }; break;
  }
  if (!pick) return out({ ok: true, skip: '新しい記事なし' });

  // 投稿（題名＋リンクカード）
  const p = new URLSearchParams({ media_type: 'TEXT', text: pick.title.slice(0, 480), link_attachment: pick.url, access_token: token });
  const c = await (await fetch(`${API}/me/threads`, { method: 'POST', body: p })).json().catch(() => ({}));
  if (!c.id) return out({ ok: false, step: 'create', error: c.error?.message || 'unknown' });
  // 作った投稿の準備が整うまで少し待ってから公開する（すぐ公開すると「存在しない」と返るため）
  let pub = {};
  for (let i = 0; i < 6 && !pub.id; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    pub = await (await fetch(`${API}/me/threads_publish`, { method: 'POST', body: new URLSearchParams({ creation_id: c.id, access_token: token }) })).json().catch(() => ({}));
  }
  if (!pub.id) return out({ ok: false, step: 'publish', error: pub.error?.message || 'unknown' });
  await db.prepare('INSERT INTO threads_posts (slug, at, post_id) VALUES (?, ?, ?)').bind(pick.slug, now, pub.id).run();
  return out({ ok: true, posted: pick.slug });
}

// 状態の確認（投稿はしない）：GET /api/threads-post?check=1
export async function onRequestGet({ request, env }) {
  const db = env.DB; const out = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  if (!db) return out({ ok: false, error: 'no db' });
  const get = async (k) => (await db.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first().catch(() => null))?.v;
  const token = (await get('threads_token')) || env.THREADS_TOKEN || '';
  const last = await db.prepare('SELECT slug, at FROM threads_posts ORDER BY at DESC LIMIT 3').all().catch(() => ({ results: [] }));
  let me = null;
  if (token) me = await (await fetch(`${API}/me?fields=id,username&access_token=${encodeURIComponent(token)}`)).json().catch((e) => ({ error: String(e) }));
  const rss = await (await fetch(new URL('/rss-general.xml', request.url))).text();
  const newest = (rss.match(/<pubDate>([^<]*)<\/pubDate>/) || [])[1];
  return out({ ok: true, hasToken: !!token, envToken: !!env.THREADS_TOKEN, tokenAt: Number((await get('threads_token_at')) || 0), me: me && (me.error ? { error: me.error.message || me.error } : { username: me.username }), last: last.results, rssNewest: newest });
}
