// 物販ボックスのクリックを数える（どの種類の商品が踏まれるかを見て、選び方を直すため）。個人を特定する情報は保存しない
export async function onRequestPost({ request, env }) {
  try {
    const b = JSON.parse((await request.text()).slice(0, 500));
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS shopclicks (slug TEXT, k TEXT, t TEXT, day TEXT, n INTEGER, PRIMARY KEY (slug, t, day))').run();
    await env.DB.prepare('INSERT INTO shopclicks (slug, k, t, day, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(slug, t, day) DO UPDATE SET n = n + 1')
      .bind(String(b.s || '').slice(0, 80), String(b.k || '').slice(0, 10), String(b.t || '').slice(0, 40), day).run();
  } catch {}
  return new Response(null, { status: 204 });
}

// 集計だけを返す（日ごと・種類ごとのクリック数。個人の情報は元から保存していない）。運営者への報告用（2026-12-19）
export async function onRequestGet({ env }) {
  try {
    const days = (await env.DB.prepare("SELECT day, SUM(n) AS n FROM shopclicks WHERE day >= date('now','-13 day') GROUP BY day ORDER BY day DESC").all()).results;
    const kinds = (await env.DB.prepare("SELECT k, SUM(n) AS n FROM shopclicks WHERE day >= date('now','-6 day') GROUP BY k ORDER BY n DESC").all()).results;
    const top = (await env.DB.prepare("SELECT slug, t, SUM(n) AS n FROM shopclicks WHERE day >= date('now','-6 day') GROUP BY slug, t ORDER BY n DESC LIMIT 15").all()).results;
    return Response.json({ days, kinds, top }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { return Response.json({ error: 'no data' }); }
}
