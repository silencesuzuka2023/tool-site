import { json, who } from '../../lib/comments.js';
// 読者の「エッッ」「草」ボタン（2026-12-17 運営者が選んだ機能14）。1人1レスにつき各1回
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS reacts (slug TEXT NOT NULL, no INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER DEFAULT 0, PRIMARY KEY (slug, no, kind))',
  'CREATE TABLE IF NOT EXISTS react_by (slug TEXT NOT NULL, no INTEGER NOT NULL, kind TEXT NOT NULL, iph TEXT NOT NULL, PRIMARY KEY (slug, no, kind, iph))',
];
let ready = false;
const db = async (env) => { if (!ready) { await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))); ready = true; } return env.DB; };
const okSlug = (s) => typeof s === 'string' && /^[\w-]{3,120}$/.test(s);
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url); const slug = u.searchParams.get('slug');
  if (u.searchParams.get('top')) { // ランキング用：直近の合計
    const d = await db(env); const r = await d.prepare("SELECT slug, no, n FROM reacts WHERE kind = 'e' ORDER BY n DESC LIMIT 200").all();
    return new Response(JSON.stringify(r.results || []), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
  }
  const sums = u.searchParams.get('sums'); // 一覧用：記事ごとのエッッボタン合計
  if (sums) {
    const list = sums.split(',').filter(okSlug).slice(0, 80); if (!list.length) return json({});
    const d = await db(env); const r = await d.prepare(`SELECT slug, SUM(n) AS n FROM reacts WHERE kind = 'e' AND slug IN (${list.map(() => '?').join(',')}) GROUP BY slug`).bind(...list).all();
    const o = {}; for (const x of r.results || []) o[x.slug] = x.n;
    return new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120' } });
  }
  if (!okSlug(slug)) return json({ error: 'bad' }, 400);
  const d = await db(env); const r = await d.prepare('SELECT no, kind, n FROM reacts WHERE slug = ?').bind(slug).all();
  return json(r.results || []);
}
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const no = Number(b.no), kind = b.kind;
  if (!okSlug(b.slug) || !Number.isInteger(no) || no < 1 || no > 200000 || !['e', 'w'].includes(kind)) return json({ error: 'bad' }, 400);
  const d = await db(env); const { iph } = await who(request);
  const r = await d.prepare('INSERT OR IGNORE INTO react_by (slug, no, kind, iph) VALUES (?, ?, ?, ?)').bind(b.slug, no, kind, iph).run();
  if (!r.meta.changes) return json({ ok: false });
  await d.prepare('INSERT INTO reacts (slug, no, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT(slug, no, kind) DO UPDATE SET n = n + 1').bind(b.slug, no, kind).run();
  return json({ ok: true });
}
