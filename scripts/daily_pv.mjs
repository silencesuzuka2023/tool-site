// 日ごとの閲覧数（ページ表示）と訪問数を Cloudflare Web Analytics から読み、ops/PV.md に書く（2026-12-19 運営者「アクセス数は？」）
import fs from 'node:fs/promises';
const { CF_API_TOKEN, CF_ACCOUNT_ID } = process.env;
if (!CF_API_TOKEN) { console.log('CF_API_TOKEN がない'); process.exit(0); }
const query = `query($acc:String!,$f:AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$acc}){
  rumPageloadEventsAdaptiveGroups(limit:1000,filter:$f,orderBy:[date_ASC]){count sum{visits} dimensions{date}}}}}`;
const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
const variables = { acc: CF_ACCOUNT_ID, f: { AND: [{ date_geq: since }, { requestHost_in: ['reco-soku.com', 'www.reco-soku.com'] }] } };
const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${CF_API_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
const j = await r.json();
if (j.errors?.length) { console.log(JSON.stringify(j.errors)); process.exit(0); }
const rows = (j.data.viewer.accounts[0]?.rumPageloadEventsAdaptiveGroups || []).map((g) => `| ${g.dimensions.date} | ${g.count} | ${g.sum?.visits ?? ''} |`);
const md = `# 日ごとのアクセス（Cloudflare Web Analytics、日付はUTC）\n\n更新：${new Date().toISOString()}\n\n| 日付 | 閲覧（ページ表示） | 訪問 |\n|---|---|---|\n${rows.join('\n')}\n`;
await fs.writeFile('ops/PV.md', md); console.log(md);
