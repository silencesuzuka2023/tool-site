// スレの本文から「載せてよいレス」を機械的に選ぶ補助ツール
// 使い方: node scripts/autopick.mjs <thread.json> [最大件数] [開始レス番号]
// 開始レス番号：アナウンサー板などの続きスレで、盛り上がった部分からだけ載せるとき（>>1 は常に残す）
// 出力: 載せる候補のレス番号（JSON配列）と、除外したレスの理由
import fs from 'node:fs/promises';

const [file, maxArg, fromArg] = process.argv.slice(2);
const FROM = Number(fromArg || 0);
const MAX = Number(maxArg || 1000);
const t = JSON.parse(await fs.readFile(file, 'utf8'));
const isNews = /newsplus|nagaraplus/.test(t.url || '');

// 載せないレス：差別語・攻撃的な言葉・性的な言葉・他サイト誘導
const NG = [
  // 掲示板どうしの普通の罵り合い（アホ・カス等）は載せる。殺害予告・障害者差別・容姿攻撃は載せない
  /死ね|氏ね|殺す|ころす|キチガイ|ｷﾁｶﾞｲ|基地外|ガイジ|池沼|知恵遅れ|ブス|デブ|ハゲ/,
  /ブサヨ|パヨ|ネトウヨ|在日|チョン|シナ人|朝鮮人|支那|部落|エタ/,
  /セックス|ちんこ|まんこ|ちんぽ|勃起|射精|AV女優|風俗/,
  /http(?!s?:\/\/(?:[a-z0-9-]+\.)?(?:5ch\.io|5ch\.net|i\.imgur\.com|news\.yahoo\.co\.jp))/i,
  /ワッチョイ|IP:|晒し|住所|電話番号/,
];
const replies = {};
for (const p of t.posts) for (const a of new Set((p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2))))) replies[a] = (replies[a] || 0) + 1;

const keep = [];
const dropped = [];
for (const p of t.posts) {
  if (FROM && p.no !== 1 && p.no < FROM) continue;
  if (isNews && p.no === 1) { dropped.push([p.no, 'ニュース記事の転載（元記事リンクにする）']); continue; }
  const hit = NG.find((re) => re.test(p.text));
  if (hit) { dropped.push([p.no, `NG: ${p.text.match(hit)[0]}`]); continue; }
  if (p.text.length > 400) { dropped.push([p.no, '長すぎる（コピペの可能性）']); continue; }
  if (!p.text.trim()) { dropped.push([p.no, '空']); continue; }
  keep.push(p.no);
}
// 多すぎるときは、返信の多いレスとその返信を優先して残す
let picked = keep;
if (keep.length > MAX) {
  const score = (no) => (replies[no] || 0) * 3 + (t.posts.find((p) => p.no === no).text.match(/>>\d+/) ? 1 : 0);
  picked = [...keep].sort((a, b) => score(b) - score(a)).slice(0, MAX).sort((a, b) => a - b);
}
// 返信が多いレスは強調の候補（編集者が中身を見て色を決める）
const suggest = picked.filter((no) => (replies[no] || 0) >= 2);
console.log(JSON.stringify({ picked, suggest, count: picked.length, dropped: dropped.length, replies: Object.entries(replies).sort((a, b) => b[1] - a[1]).slice(0, 15), droppedDetail: dropped.slice(0, 40) }, null, 1));
