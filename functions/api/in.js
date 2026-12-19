// 提携先からの流入（IN）を数える。POST：本文に参照元のホスト名。GET：直近7日の IN と OUT（/go）を提携先ごとに返す。2026-12-19 Muse「IN/OUT を測って掲載先を選ぶ」
import partners from '../../config/antennas.json';
const base = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const find = (h) => (partners.partners || []).find((p) => (p.domains || [base(p.url), base(p.rss)]).filter(Boolean).some((d) => h === d || h.endsWith('.' + d)));
const day = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export async function onRequestPost({ request, env }) {
  try {
    const h = (await request.text()).trim().toLowerCase().replace(/^www\./, '').slice(0, 100);
    const p = /^[a-z0-9.-]+$/.test(h) && h !== 'reco-soku.com' ? find(h) : null;
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS inclicks (p TEXT, host TEXT, day TEXT, n INTEGER, PRIMARY KEY (p, host, day))').run();
    // 提携先でないホストも、検索・SNS などの把握のために host として数える（p は空）
    if (h && /^[a-z0-9.-]+$/.test(h) && h !== 'reco-soku.com') await env.DB.prepare('INSERT INTO inclicks (p, host, day, n) VALUES (?, ?, ?, 1) ON CONFLICT(p, host, day) DO UPDATE SET n = n + 1').bind(p ? p.id : '', h, day()).run();
  } catch {}
  return new Response(null, { status: 204 });
}
export async function onRequestGet({ env }) {
  const since = new Date(Date.now() + 9 * 3600e3 - 7 * 86400e3).toISOString().slice(0, 10);
  const q = async (sql) => { try { return (await env.DB.prepare(sql).bind(since).all()).results; } catch { return []; } };
  const ins = await q('SELECT p, host, SUM(n) AS n FROM inclicks WHERE day >= ? GROUP BY p, host ORDER BY n DESC LIMIT 100');
  const outs = await q('SELECT p, SUM(n) AS n FROM outclicks WHERE day >= ? GROUP BY p ORDER BY n DESC LIMIT 100');
  return new Response(JSON.stringify({ since, in: ins, out: outs }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
