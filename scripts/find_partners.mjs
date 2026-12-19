// アンテナの登録サイト一覧から、相互RSS・相互リンクを募集しているまとめを探す（読むだけ、1件1秒）。2026-12-19
const lists = process.argv.slice(2);
const UA = 'Mozilla/5.0 (compatible; reco-soku-check/1.0; +https://reco-soku.com/about/)';
const get = async (u) => { const ac = new AbortController(); setTimeout(() => ac.abort(), 12000); const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: ac.signal, redirect: 'follow' }); const b = new Uint8Array(await r.arrayBuffer()); let h = new TextDecoder('utf-8').decode(b); const m = h.match(/charset=["']?(shift_jis|sjis|euc-jp|x-sjis)/i); if (m) { try { h = new TextDecoder(m[1].toLowerCase().replace(/^(x-)?sjis$/, 'shift_jis')).decode(b); } catch {} } return { st: r.status, h, url: r.url }; };
const skipHost = /antenna|antena|5chmap|2chmap|anaguro|moudamepo|2channeler|matomeantena|twitter|x\.com|google|amazon|rakuten|dmm|fc2\.com\/form|form1|youtube|facebook|livedoor\.com|blogcms|i2i|ziyu|ninja|shinobi|a8\.net|line\.me|instagram|github|wikipedia/i;
const hosts = new Map(); const known = new Set((process.env.KNOWN || '').split(/\s+/).filter(Boolean));
for (const L of lists) { try { const { h } = await get(L); const H = h.replace(/%3A/gi, ':').replace(/%2F/gi, '/'); for (const m of H.matchAll(/https?:\/\/[A-Za-z0-9.-]+\.[a-z]{2,}(?:\/[^\s"'<>&]*)?/g)) { let u; try { u = new URL(m[0]); } catch { continue; } if (skipHost.test(u.hostname) || u.hostname === new URL(L).hostname) continue; const root = u.origin + (/blog\.livedoor\.jp/.test(u.hostname) ? u.pathname.split('/').slice(0, 2).join('/') + '/' : '/'); if (!hosts.has(u.hostname) && !known.has(u.hostname)) hosts.set(u.hostname, root); } } catch (e) { console.log('LISTERR', L, e.name); } }
console.log('CANDIDATES', hosts.size);
let n = 0;
for (const [host, root] of hosts) {
  n++; if (n <= +(process.env.SKIP || 0)) continue; if (n > +(process.env.SKIP || 0) + 450) break;
  try { const { st, h } = await get(root); if (st !== 200) continue;
    const txt = h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const boshu = /相互(RSS|ＲＳＳ|リンク)[^。]{0,20}(募集|歓迎|受付|お気軽)/.test(txt);
    if (!boshu && process.env.MODE !== 'mail') continue;
    const title = ((h.match(/<title[^>]*>([^<]*)/i) || [])[1] || '').trim().slice(0, 40);
    const last = (txt.match(/20(2[5-6])[\/年.-]\s?\d{1,2}[\/月.-]\s?\d{1,2}/g) || []).sort().pop() || '';
    const mails = [...new Set((txt.match(/[A-Za-z0-9._-]+\s?(@|＠|☆|★|\(at\)|\[at\]|あっと)\s?[A-Za-z0-9.-]+\.(com|jp|net)/g) || []))].slice(0, 2).join(' ');
    const forms = [...h.matchAll(/href=["']([^"']*(formzu|form-mailer|formmailer|contact|toiawase|inquiry|mailform|message|form1ssl|fc2\.com\/form)[^"']*)["']/gi)].map((m) => m[1]).slice(0, 3).join(' ');
    const rss = ((h.match(/<link[^>]+type=["']application\/(rss|atom)\+xml["'][^>]*href=["']([^"']+)/i) || [])[2] || '');
    const ero = /エロ|おっぱい|AV女優|セックス|中出し|JK|女子高生|ロリ/.test(title + txt.slice(0, 3000)) ? 'ERO?' : '';
    if (!boshu && (!mails || !/^20(26[\/年.-]\s?1[12]|26[\/年.-]\s?12)/.test(last))) continue;
    console.log([boshu ? 'HIT' : 'MAILHIT', root, title, last, rss, mails, forms, ero].join('\t'));
  } catch {}
  await new Promise((r) => setTimeout(r, 700));
}
