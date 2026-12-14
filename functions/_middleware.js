// 旧ドメイン（副業税金ラボ）で来た人と検索エンジンを、本番 reco-soku.com へ恒久的に移す（301）
// Googleに「サイトの引っ越し」と伝わり、検索結果も reco-soku.com に置き換わっていく
const OLD = new Set(['fukugyo-zeikin-lab.com', 'www.fukugyo-zeikin-lab.com', 'www.reco-soku.com']);
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (OLD.has(url.hostname)) {
    return Response.redirect('https://reco-soku.com' + url.pathname + url.search, 301);
  }
  return next();
}
