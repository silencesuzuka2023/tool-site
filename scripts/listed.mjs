// 提携先のトップ・RSS にレコ速が載っているかを調べる（2026-12-19 Muse「掲載された先に送出を集中」）
import fs from 'node:fs/promises';
const d = JSON.parse(await fs.readFile('config/antennas.json', 'utf8'));
const UA = 'Mozilla/5.0 (compatible; reco-soku-check/1.0; +https://reco-soku.com/)';
const get = async (u) => { try { const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) }); return r.ok ? await r.text() : ''; } catch { return ''; } };
for (const p of d.partners) {
  const pages = [p.url, p.rss].filter(Boolean);
  let hit = false;
  for (const u of pages) { const t = await get(u); if (/reco-soku\.com|レコ速/.test(t)) { hit = true; break; } }
  console.log(hit ? 'LISTED' : 'no', p.id, p.name);
}
