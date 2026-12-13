// 共通UI: 数字入力（カンマ・全角も許可）と円表示
export const yen = (n) => Math.round(n).toLocaleString('ja-JP') + '円';
export const pct = (r) => (Math.round(r * 1000) / 10).toFixed(1) + '%';

export function readYen(id, unitManYen = false) {
  const el = document.getElementById(id);
  const raw = (el.value || '')
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，円\s]/g, '');
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return unitManYen ? Math.round(n * 10000) : Math.round(n);
}

export function track(name, params = {}) {
  // アクセス解析導入後にイベント送信する（未導入時は何もしない）
  if (typeof window.gtag === 'function') window.gtag('event', name, params);
}
