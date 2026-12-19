// 新しく公開・更新した記事のURLを IndexNow に送る（Bing・Yahoo!・Naver など）。引数：記事JSONのパス。2026-12-19
import fs from 'node:fs/promises';
const site = JSON.parse(await fs.readFile('config/site.json', 'utf8'));
const urls = [];
for (const f of process.argv.slice(2)) { try { const a = JSON.parse(await fs.readFile(f, 'utf8')); if (a.slug) urls.push(`${site.url}/a/${a.slug}/`); } catch {} }
if (!urls.length || !site.indexnowKey) { console.log('送るURLなし'); process.exit(0); }
urls.push(`${site.url}/`);
const host = new URL(site.url).host;
await new Promise((r) => setTimeout(r, 180000)); // Pages の反映を待つ
const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host, key: site.indexnowKey, keyLocation: `${site.url}/${site.indexnowKey}.txt`, urlList: urls.slice(0, 100) }) });
console.log('IndexNow', r.status, urls.length, '件');
