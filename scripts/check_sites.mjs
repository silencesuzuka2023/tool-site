// アンテナ・まとめアプリの申請先が生きているか、登録の入口がどこかを調べる（読むだけ。1件ごとに1秒あける）。2026-12-19
const list = process.argv.slice(2).join(' ').split(/[\s,]+/).filter(Boolean);
const UA = 'Mozilla/5.0 (compatible; reco-soku-check/1.0; +https://reco-soku.com/about/)';
const out = [];
for (const d of list) {
  const u = /^https?:/.test(d) ? d : `http://${d}/`;
  let st = 'ERR', title = '', links = [], fin = '';
  try {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 15000);
    const r = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: ac.signal });
    st = r.status; fin = r.url;
    const b = new Uint8Array(await r.arrayBuffer()); let h = new TextDecoder('utf-8').decode(b);
    if (/charset=["']?(shift_jis|sjis|euc-jp)/i.test(h)) { try { h = new TextDecoder(h.match(/charset=["']?(shift_jis|sjis|euc-jp)/i)[1].toLowerCase().replace('sjis', 'shift_jis')).decode(b); } catch {} }
    title = ((h.match(/<title[^>]*>([^<]*)/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 50);
    for (const m of h.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,80}?)<\/a>/gi)) {
      const t = m[2].replace(/<[^>]+>/g, '').trim();
      if (/登録|申請|相互|掲載|RSS募集|サイト追加|参加|お問い合わせ|問い合わせ|contact|entry|regist/i.test(t + ' ' + m[1]) && links.length < 4) { try { links.push(`${t.slice(0, 12)}=${new URL(m[1], fin || u).href}`); } catch {} }
    }
    if (process.env.DEEP) { const txt = h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); const hits = txt.match(/.{0,60}(登録|申請|相互|メール|問い合わせ|mail|@).{0,60}/g) || []; console.log('  DEEP ' + d + '\n  ' + hits.slice(0, 12).join('\n  ')); const all = [...h.matchAll(/href=["']([^"']+)["'][^>]*>([^<]{0,30})/g)].map((m) => m[2].trim() + '=' + m[1]).filter((x) => /登録|申請|相互|about|contact|問|mail|について/i.test(x)); console.log('  LINKS ' + all.slice(0, 15).join(' ; ')); }
  } catch (e) { st = 'ERR:' + (e.name || '').slice(0, 10); }
  out.push([d, st, fin && fin !== u ? fin : '', title, links.join(' ; ')].join('\t'));
  console.log(out.at(-1));
  await new Promise((r) => setTimeout(r, 1000));
}
