// 運営者が管理画面（/admin/）で変えた題名を D1 に置き、配信するページの中で差し替える（2026-12-15）
// 再ビルドを待たずにすぐ反映するため。表 title_override(slug, old, new, at)
let memo = { at: 0, list: [] };
export async function overrides(env, fresh = false) {
  if (!env.DB) return [];
  if (!fresh && Date.now() - memo.at < 30000) return memo.list;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS title_override (slug TEXT PRIMARY KEY, old TEXT, new TEXT, at INTEGER)').run();
  const { results } = await env.DB.prepare('SELECT slug, old, new FROM title_override').all();
  memo = { at: Date.now(), list: results };
  return results;
}
export const clearMemo = () => { memo = { at: 0, list: [] }; };
const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escJ = (s) => JSON.stringify(String(s)).slice(1, -1);
export function apply(text, list) {
  for (const o of list) {
    if (!o.old || o.old === o.new) continue;
    for (const [a, b] of [[escH(o.old), escH(o.new)], [o.old, o.new], [escJ(o.old), escJ(o.new)]]) if (a && text.includes(a)) text = text.split(a).join(b);
  }
  return text;
}
