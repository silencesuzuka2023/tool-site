// 旧ドメイン（副業税金ラボ）で来た人と検索エンジンを、本番 reco-soku.com へ恒久的に移す（301）
// Googleに「サイトの引っ越し」と伝わり、検索結果も reco-soku.com に置き換わっていく
// あわせて、運営者が /admin/ で変えた題名をページの中で差し替える（lib/titles.js）
import { overrides, apply } from '../lib/titles.js';
const OLD = new Set(['fukugyo-zeikin-lab.com', 'www.fukugyo-zeikin-lab.com', 'www.reco-soku.com']);
export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  if (OLD.has(url.hostname)) {
    return Response.redirect('https://reco-soku.com' + url.pathname + url.search, 301);
  }
  const res = await next();
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return res;
  const ct = res.headers.get('content-type') || '';
  if (!/text\/html/.test(ct)) return res; // 2026-12-22 無料枠の CPU 時間（10ms）超過の対策：RSS・JSON は差し替えない（題名は次のビルドで反映される）
  // 大きいページ（Mリーグの実況まとめは1MB超）を丸ごと読むとWorkerの上限（Error 1102）に当たるので、差し替えはしない（2026-12-18 Muse「日向記事が開けない」）
  if (+(res.headers.get('content-length') || 0) > 150000 || /^\/a\/[^/]*mleague/.test(url.pathname)) return res;
  let list = [];
  try { list = await overrides(env); } catch { return res; }
  if (!list.length) return res;
  const body = apply(await res.text(), list);
  const h = new Headers(res.headers); h.delete('content-length'); h.delete('etag');
  return new Response(body, { status: res.status, headers: h });
}
