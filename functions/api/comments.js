import { db, json, who, NG } from '../../lib/comments.js';
const NAME = '名無しのレコ速民';
const okSlug = (s) => /^[0-9a-z-]{6,80}$/.test(s || '');

export async function onRequestGet({ request, env }) {
  const slug = new URL(request.url).searchParams.get('slug');
  if (!okSlug(slug)) return json({ error: 'slug' }, 400);
  const d = await db(env);
  const { results } = await d.prepare('SELECT id, no, name, body, uid, created, good, bad FROM comments WHERE slug = ? AND hidden = 0 ORDER BY no').bind(slug).all();
  return json({ comments: results });
}

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: '送信内容が読めませんでした' }, 400); }
  const slug = b.slug, body = String(b.body || '').replace(/\r/g, '').trim(), name = String(b.name || '').trim().slice(0, 20) || NAME;
  if (!okSlug(slug)) return json({ error: '記事が見つかりません' }, 400);
  if (b.hp) return json({ ok: true }); // ボット用のおとり欄に入力があれば保存しない
  if (!body) return json({ error: '本文を入力してください' }, 400);
  if (body.length > 1000) return json({ error: '本文は1000文字までです' }, 400);
  if ((body.match(/\n/g) || []).length > 30) return json({ error: '改行が多すぎます' }, 400);
  if (NG.test(body) || NG.test(name)) return json({ error: 'URL・殺害予告・差別語・個人情報を含む書き込みはできません' }, 400);
  const d = await db(env); const { iph, uid } = await who(request); const now = Date.now();
  const r = await d.prepare('SELECT last FROM rate WHERE iph = ?').bind(iph).first();
  if (r && now - r.last < 20000) return json({ error: '連続投稿はできません。少し待ってから書き込んでください' }, 429);
  await d.prepare('INSERT INTO rate (iph, last) VALUES (?, ?) ON CONFLICT(iph) DO UPDATE SET last = excluded.last').bind(iph, now).run();
  for (let i = 0; i < 3; i++) {
    try {
      const m = await d.prepare('SELECT COALESCE(MAX(no), 0) AS n FROM comments WHERE slug = ?').bind(slug).first();
      const no = (m?.n || 0) + 1;
      await d.prepare('INSERT INTO comments (slug, no, name, body, uid, iph, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(slug, no, name, body, uid, iph, now).run();
      return json({ ok: true, no });
    } catch (e) { if (!/UNIQUE/i.test(String(e))) throw e; }
  }
  return json({ error: '混み合っています。もう一度送信してください' }, 503);
}
