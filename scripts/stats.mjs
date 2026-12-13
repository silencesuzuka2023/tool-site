// 計測：閲覧数（config/popular.json、過去7日）を記事のカテゴリ・題名の型ごとに集計し ops/STATS.md に書く
// 題名の型：先頭の【】ラベル、最初の15文字に数字があるか、末尾の ｗｗｗ、←ツッコミ型、→結果型
import fs from 'node:fs/promises';
const views = JSON.parse(await fs.readFile('config/popular.json', 'utf8').catch(() => '{}')).views || {};
const SITE = JSON.parse(await fs.readFile('config/site.json', 'utf8'));
const files = (await fs.readdir('content/articles').catch(() => [])).filter((f) => f.endsWith('.json'));
const arts = await Promise.all(files.map(async (f) => JSON.parse(await fs.readFile(`content/articles/${f}`, 'utf8'))));
const label = (id) => (SITE.categories.find((c) => c.id === id) || { label: id }).label;
const groups = {};
const add = (k, a) => { const v = views[`/a/${a.slug}/`] || 0; (groups[k] ||= { n: 0, pv: 0 }); groups[k].n++; groups[k].pv += v; };
for (const a of arts) {
  add(`カテゴリ:${label(a.cat)}`, a);
  add(`ラベル:${(a.title.match(/^【[^】]+】/) || ['（なし）'])[0]}`, a);
  add(`先頭15字に数字:${/[0-9０-９]/.test(a.title.replace(/^【[^】]+】/, '').slice(0, 15)) ? 'あり' : 'なし'}`, a);
  add(`ｗｗｗ:${/[ｗw]{2,}/.test(a.title) ? 'あり' : 'なし'}`, a);
  add(`型:${a.title.includes('←') ? '←ツッコミ' : a.title.includes('→') ? '→結果' : 'ふつう'}`, a);
}
const rows = Object.entries(groups).sort((x, y) => x[0].localeCompare(y[0])).map(([k, g]) => `| ${k} | ${g.n} | ${g.pv} | ${(g.pv / g.n).toFixed(1)} |`);
const top = arts.map((a) => [views[`/a/${a.slug}/`] || 0, a.title]).sort((x, y) => y[0] - x[0]).slice(0, 15).map(([v, t]) => `| ${v} | ${t} |`);
await fs.writeFile('ops/STATS.md', `# 計測（過去7日の閲覧数）\n\n更新：${new Date().toISOString()}\n\n| 区分 | 記事数 | 閲覧数 | 1本あたり |\n|---|---|---|---|\n${rows.join('\n')}\n\n## よく読まれた記事\n\n| 閲覧数 | 題名 |\n|---|---|\n${top.join('\n')}\n`);
console.log('stats', arts.length);
