// 一覧のコメント件数（2026-12-15 運営者の指示：記事一覧のカテゴリ横に「コメント(件数)」）
import { db, json } from '../../lib/comments.js';
export async function onRequestGet({ request, env }) {
  const s = (new URL(request.url).searchParams.get('s') || '').split(',').filter((x) => /^[a-z0-9-]{1,80}$/.test(x)).slice(0, 60);
  if (!s.length) return json({});
  const d = await db(env);
  const { results } = await d.prepare(`SELECT slug, COUNT(*) AS n FROM comments WHERE hidden = 0 AND slug IN (${s.map(() => '?').join(',')}) GROUP BY slug`).bind(...s).all();
  const out = Object.fromEntries(results.map((r) => [r.slug, r.n]));
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' } });
}
