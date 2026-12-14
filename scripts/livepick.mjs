// アニメ実況まとめ（type: live）を作る：実況スレ（Part1, Part2…）から「場面」を組み立てる
// 使い方: node scripts/livepick.mjs <出力slug> <cat> <スレJSON> [<スレJSON> ...]  → content/drafts/<slug>.json
// 参考にしたもの：アニメつぶやき速報・あにみん・あにこ便（2026-12-14 運営者の指示）
//  - 放送の流れどおり（時刻順）。画像1枚ごとに「場面」を作り、その画像への反応を最大5件まで添える
//  - 画像のない時間が3分以上続いたら、その間の盛り上がったレスを2分ごとに最大4件の「文字だけの場面」にして話の流れを切らさない
//  - 5分ごとの書き込み数（盛り上がり）を記録し、記事の頭にグラフを出す（ビルド側）
// 外すレスは autopick と同じ最低限（殺害予告・差別語・性的な言葉・他サイト誘導・個人情報）＋体・性的な反応
import fs from 'node:fs/promises';

const [slug, cat, ...files] = process.argv.slice(2);
if (!slug || !files.length) { console.error('usage: livepick.mjs <slug> <cat> <thread.json>...'); process.exit(1); }
const NG = [
  /死ね|氏ね|殺す|ころす|キチガイ|ｷﾁｶﾞｲ|基地外|ガイジ|池沼|知恵遅れ|障害者(なの|だろ|かよ|じゃん|やん|か？|乙)|障がい者(なの|だろ)|アスペ/,
  /ブサヨ|パヨ|ネトウヨ|在日|チョン|シナ人|朝鮮人|支那|部落|エタ/,
  /セックス|ちんこ|まんこ|ちんぽ|勃起|射精|AV女優|風俗|シコ|ｼｺ|抜け|抜いた|オナ/,
  /http(?!s?:\/\/(?:[a-z0-9-]+\.)?(?:5ch\.io|5ch\.net|imgur\.com|x\.com|twitter\.com|pbs\.twimg\.com))/i,
  /ワッチョイ|IP:|晒し|住所|電話番号/,
  /ネタバレ|原作では|原作だと|この後|このあと.*(死|裏切)/, // 先の展開のネタバレは避ける
];
const IMG = /h?ttps?:\/\/(?:(?!h?ttps?:\/\/)[^\s"<>])+?\.(?:jpe?g|png|gif|webp)(?::(?:orig|large))?/gi;
const noUrl = (x) => x.replace(/h?ttps?:\/\/\S+/g, '').trim();
// "2026/12/14(月) 23:30:12.34" → ms
const tm = (d) => { const m = d.match(/(\d{4})\/(\d{2})\/(\d{2})\([^)]*\)\s*(\d{2}):(\d{2}):(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +m[6]) : NaN; };

const threads = [];
for (const f of files) threads.push(JSON.parse(await fs.readFile(f, 'utf8')));
// 全スレのレスを時刻順に並べる（スレごとに番号が重なるので part を持たせる）
let all = [];
threads.forEach((t, part) => {
  const rep = {};
  for (const p of t.posts) for (const a of new Set((p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2))))) rep[a] = (rep[a] || 0) + 1;
  for (const p of t.posts) { if (p.no === 1) continue; all.push({ ...p, part, t: tm(p.date), rep: rep[p.no] || 0 }); }
});
all = all.filter((p) => !isNaN(p.t)).sort((a, b) => a.t - b.t);
// 複数の番組をまとめて実況するスレ（例：TOKYO MXアニメ実況）は、放送時間で切り出す：FROM="2026/12/14 23:30" TO="2026/12/15 00:00"
const parseJ = (s) => { const m = (s || '').match(/(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5]) : null; };
const F = parseJ(process.env.FROM), T = parseJ(process.env.TO);
if (F) all = all.filter((p) => p.t >= F - 60000); if (T) all = all.filter((p) => p.t <= T + 180000);
const ok = (p) => p.text.trim() && p.text.length <= 300 && !NG.some((re) => re.test(noUrl(p.text) || p.text));
const start = all[0]?.t || 0;
// 盛り上がり（5分ごとの書き込み数）
const heat = []; for (const p of all) { const i = Math.floor((p.t - start) / 300000); heat[i] = (heat[i] || 0) + 1; }
for (let i = 0; i < heat.length; i++) heat[i] = heat[i] || 0;

// 反応らしさ：アンカーされた数、草・w・！・叫び、短すぎず長すぎない
const react = (p) => p.rep * 3 + (/[wｗ草]{1,}$|ｗｗ|草|！|!|キタ|ｷﾀ|かわいい|可愛|神|うおお|ええ|は？|マジ|最高|泣/.test(p.text) ? 2 : 0) + (noUrl(p.text).length >= 3 && noUrl(p.text).length <= 60 ? 1 : 0);
const scenes = []; const used = new Set();
const imgPosts = all.filter((p) => ok(p) && (p.text.match(IMG) || []).length);
const key = (p) => `${p.part}:${p.no}`;
for (let i = 0; i < imgPosts.length; i++) {
  const h = imgPosts[i]; const next = imgPosts[i + 1]?.t ?? Infinity; used.add(key(h));
  const win = all.filter((p) => p.t > h.t && p.t < Math.min(next, h.t + 120000) && ok(p) && !(p.text.match(IMG) || []).length && !used.has(key(p)));
  // その画像レスへの返信を最優先、次に反応らしいもの。最大5件、時刻順に戻す
  const toH = win.filter((p) => p.part === h.part && new RegExp(`>>${h.no}(?!\\d)`).test(p.text));
  const rest = win.filter((p) => !toH.includes(p)).sort((a, b) => react(b) - react(a));
  const pick = [...toH, ...rest].slice(0, 5).sort((a, b) => a.t - b.t);
  pick.forEach((p) => used.add(key(p)));
  scenes.push({ at: h.t, head: h, posts: pick });
}
// 画像のない時間（3分以上）を文字だけの場面で埋める
const gaps = []; let prev = start;
for (const s of [...scenes, { at: all[all.length - 1]?.t + 1 }]) { if (s.at - prev >= 180000) gaps.push([prev, s.at]); prev = s.at; }
for (const [a, b] of gaps) for (let x = a; x < b; x += 120000) {
  const win = all.filter((p) => p.t >= x && p.t < Math.min(b, x + 120000) && ok(p) && !(p.text.match(IMG) || []).length && !used.has(key(p)));
  const pick = win.sort((p, q) => react(q) - react(p)).slice(0, 4).filter((p) => react(p) >= 2).sort((p, q) => p.t - q.t);
  if (pick.length) { pick.forEach((p) => used.add(key(p))); scenes.push({ at: pick[0].t, head: null, posts: pick }); }
}
scenes.sort((a, b) => a.at - b.at);
const strip = (p) => ({ part: p.part, no: p.no, name: p.name, date: p.date, id: p.id, text: p.text });
const t0 = threads[0];
const art = {
  slug, type: 'live', cat: cat || 'anime', tags: [], title: '', threadTitle: t0.title, lead: '',
  threadUrl: t0.url, parts: threads.map((t) => ({ title: t.title, url: t.url })), board: t0.board || '', res: all.length,
  publishedAt: new Date().toISOString().replace(/\.\d+Z$/, '+00:00'),
  start, heat, scenes: scenes.map((s) => ({ at: s.at, head: s.head && strip(s.head), posts: s.posts.map(strip) })),
};
await fs.mkdir('content/drafts', { recursive: true });
await fs.writeFile(`content/drafts/${slug}.json`, JSON.stringify(art, null, 1));
const nImg = scenes.reduce((n, s) => n + ((s.head?.text.match(IMG) || []).length), 0);
console.error(`場面 ${scenes.length}（画像つき ${scenes.filter((s) => s.head).length}、画像 ${nImg} 枚）／ 全レス ${all.length}`);
