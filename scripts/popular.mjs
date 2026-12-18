// Cloudflare Web Analytics から過去7日の記事ごとの閲覧数を読み、config/popular.json に書く
// 必要な環境変数：CF_API_TOKEN（閲覧数を読むだけの鍵）、CF_ACCOUNT_ID
import fs from 'node:fs/promises';
const { CF_API_TOKEN, CF_ACCOUNT_ID } = process.env;
if (!CF_API_TOKEN) { console.log('CF_API_TOKEN がないので何もしない'); process.exit(0); }
const until = new Date().toISOString();
const query = `query($acc:String!,$f:AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$acc}){
  rumPageloadEventsAdaptiveGroups(limit:5000,filter:$f,orderBy:[count_DESC]){count dimensions{requestPath requestHost}}}}}`;
// 過去7日（週の集計 ops/STATS.md 用）と過去24時間（トップのアクセスランキング用。2026-12-17 運営者「日次単位に」）
async function read(days) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const variables = { acc: CF_ACCOUNT_ID, f: { AND: [{ datetime_geq: since, datetime_leq: until }, { requestHost_in: ['reco-soku.com', 'www.reco-soku.com', 'fetch-test.fukugyo-zeikin-lab.pages.dev'] }] } };
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${CF_API_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors?.length) { console.log(JSON.stringify(j.errors)); process.exit(1); }
  const views = {}; let all = 0;
  for (const g of j.data.viewer.accounts[0]?.rumPageloadEventsAdaptiveGroups || []) {
    const p = decodeURIComponent(g.dimensions.requestPath || '');
    all += g.count;
    if (!p.startsWith('/a/')) continue;
    const key = p.endsWith('/') ? p : p + '/';
    views[key] = (views[key] || 0) + g.count;
  }
  console.log(`全ページの閲覧数（過去${days}日）`, all);
  return views;
}
const views = await read(7);
const day = await read(1);
await fs.writeFile('config/popular.json', JSON.stringify({ at: until, days: 7, views, day }, null, 1));
console.log('pages', Object.keys(views).length, 'day', Object.keys(day).length);
