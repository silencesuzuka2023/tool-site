// 題名の管理（/admin/ から）。合言葉は Cloudflare Pages の環境変数 ADMIN_KEY（運営者が決めて貼る。Claude は値を見ない）
import { overrides, clearMemo } from '../../../lib/titles.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const dec = (v) => { try { return decodeURIComponent(v || ''); } catch { return v || ''; } };
const ok = (request, env) => env.ADMIN_KEY && dec(request.headers.get('x-admin-key')).trim() === String(env.ADMIN_KEY).trim();
export async function onRequestGet({ request, env }) {
  if (!ok(request, env)) return json({ error: '合言葉が違います' }, 401);
  return json(await overrides(env, true));
}
export async function onRequestPost({ request, env }) {
  if (!ok(request, env)) return json({ error: '合言葉が違います' }, 401);
  const b = await request.json().catch(() => ({}));
  const slug = String(b.slug || ''); const neu = String(b.title || '').trim().slice(0, 200); let old = String(b.old || '').slice(0, 300);
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !neu) return json({ error: '入力が足りません' }, 400);
  await overrides(env, true);
  const cur = await env.DB.prepare('SELECT old FROM title_override WHERE slug = ?').bind(slug).first();
  if (cur?.old) old = cur.old; // 元の題名（ビルドされた題名）は最初に変えたときのものを保つ
  await env.DB.prepare('INSERT INTO title_override (slug, old, new, at) VALUES (?, ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET new = excluded.new, at = excluded.at').bind(slug, old, neu, Date.now()).run();
  clearMemo();
  return json({ ok: true });
}
