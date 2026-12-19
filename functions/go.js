// 外部（提携アンテナ）への送出を数えてから移動する。行き先は提携先のドメインに限る（勝手な転送に使わせない）
import partners from '../config/antennas.json';
export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams; const id = q.get('p') || ''; const to = q.get('u') || '';
  const p = (partners.partners || []).find((x) => x.id === id);
  let host = ''; try { host = new URL(to).hostname; } catch {}
  // 提携先のサイトと RSS のドメイン（www. は外す）だけ許す。2026-12-19：RSS 側のドメインの記事が飛ばずトップに戻っていたのを直す
  const base = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const ok = p && (p.domains || [base(p.url), base(p.rss)]).filter(Boolean);
  if (!p || !host || !ok.some((d) => host === d || host.endsWith('.' + d))) return Response.redirect('https://reco-soku.com/', 302);
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS outclicks (p TEXT, c TEXT, day TEXT, n INTEGER, PRIMARY KEY (p, c, day))').run();
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    await env.DB.prepare('INSERT INTO outclicks (p, c, day, n) VALUES (?, ?, ?, 1) ON CONFLICT(p, c, day) DO UPDATE SET n = n + 1').bind(id, (q.get('c') || '').slice(0, 10), day).run();
  } catch {}
  return Response.redirect(to, 302);
}
