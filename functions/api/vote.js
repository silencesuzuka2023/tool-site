import { db, json, who } from '../../lib/comments.js';
// 👍👎（1人1回ずつ）と通報（3件で自動で非表示）
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const id = Number(b.id), kind = b.kind;
  if (!Number.isInteger(id) || !['good', 'bad', 'report'].includes(kind)) return json({ error: 'bad' }, 400);
  const d = await db(env); const { iph } = await who(request);
  const r = await d.prepare('INSERT OR IGNORE INTO votes (cid, iph, kind) VALUES (?, ?, ?)').bind(id, iph, kind).run();
  if (!r.meta.changes) return json({ ok: false, error: 'すでに押しています' });
  if (kind === 'report') await d.prepare('UPDATE comments SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= 3 THEN 1 ELSE hidden END WHERE id = ?').bind(id).run();
  else await d.prepare(`UPDATE comments SET ${kind} = ${kind} + 1 WHERE id = ?`).bind(id).run();
  return json({ ok: true });
}
