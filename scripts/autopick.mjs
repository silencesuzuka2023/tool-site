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
  /死ね|氏ね|殺す|ころす|キチガイ|ｷﾁｶﾞｲ|基地外|ガイジ|池沼|知恵遅れ|障害者(なの|だろ|かよ|じゃん|やん|か？|乙)|障がい者(なの|だろ)|発達(障害)?(なの|だろ|かよ)|アスペ|ガイジ/,
  /ブサヨ|パヨ|ネトウヨ|在日|チョン|シナ人|朝鮮人|支那|部落|エタ/,
  // AV女優・セクシー女優・風俗という言葉だけでは外さない（2026-12-19 運営者：セクシー女優のスレも取る）。露骨な性器・性行為の言葉だけ外す
  /セックス|ちんこ|まんこ|ちんぽ|勃起|射精/,
  /http(?!s?:\/\/(?:[a-z0-9-]+\.)?(?:5ch\.io|5ch\.net|i\.imgur\.com|news\.yahoo\.co\.jp|x\.com|twitter\.com))/i,
  /ワッチョイ|IP:|晒し|住所|電話番号/,
];
const replies = {};
for (const p of t.posts) for (const a of new Set((p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2))))) replies[a] = (replies[a] || 0) + 1;

const keep = [];
const dropped = [];
for (const p of t.posts) {
  if (FROM && p.no !== 1 && p.no < FROM) continue;
  if (isNews && p.no === 1) { dropped.push([p.no, 'ニュース記事の転載（元記事リンクにする）']); continue; }
  // 画像のURL（どのサイトでも）は他サイト誘導・長さの判定から外す
  const body = p.text.replace(/(?:h?ttps?|(?<![\w.:/])):\/\/[^\s"<>]+?\.(?:jpe?g|png|gif|webp)(?:\?[^\s"<>]*)?/gi, '');
  const hit = NG.find((re) => re.test(body));
  if (hit) { dropped.push([p.no, `NG: ${body.match(hit)[0]}`]); continue; }
  if (body.length > 400) { dropped.push([p.no, '長すぎる（コピペの可能性）']); continue; }
  if (!p.text.trim()) { dropped.push([p.no, '空']); continue; }
  keep.push(p.no);
}
// 多すぎるときは、返信の多いレスとその返信を優先して残す
let picked = keep;
if (keep.length > MAX) {
  const score = (no) => (replies[no] || 0) * 3 + (t.posts.find((p) => p.no === no).text.match(/>>\d+/) ? 1 : 0);
  picked = [...keep].sort((a, b) => score(b) - score(a)).slice(0, MAX).sort((a, b) => a - b);
}
// 画像メイン（女子アナ・アイドル）：GALLERY=1 のとき、画像のレスと、その画像への反応だけを残す
// 反応＝画像レスにアンカーしたレス、または画像レスの直後3レス以内のアンカーなしの短いレス（60字以内）
// 体・下着・性的な反応は載せない（実在の人のため）
if (process.env.GALLERY) {
  const IMG = /(?:h?ttps?|(?<![\w.:/])):\/\/(?:(?!h?ttps?:\/\/)[^\s"<>])+?\.(?:jpe?g|png|gif|webp)/i;
  const BODY = /巨乳|爆乳|おっぱい|乳|胸|谷間|尻|ケツ|脚|太もも|ふともも|股|下着|パンツ|パンチラ|透け|腋|脇|エロ|ｴﾛ|えろ|抜け|抜い|シコ|ｼｺ|勃|抱きたい|ヤりたい|やりたい|犯|孕|舐め|しゃぶ|ボディ|むちむち|ムチムチ|むっちり|エッチ|えっち|ｴｯﾁ|絶頂|艶顔|ベロ|ちゅー|チュー|キスしたい|揉|吸い|匂い|嗅|膨らま|ふくらま|ぺったん|しぼん|デカ|でか過ぎ|たわわ|たまんね|やりて|出すぞ|ワルサー|伸縮|っぱい|かがんで|バイブ|女子校|アイコラ|ｱｲｺﾗ|AIの|コラ画像/;
  const byNo = Object.fromEntries(t.posts.map((p) => [p.no, p]));
  const noUrl = (x) => x.replace(/h?ttps?:\/\/\S+/g, '');
  // 画像レス自体も、添えた文が体・性的なもの（「白いおっぱい」等）なら載せない
  for (const no of picked) if (IMG.test(byNo[no].text) && BODY.test(noUrl(byNo[no].text))) dropped.push([no, '体・性的な画像レス']);
  const imgNos = new Set(picked.filter((no) => IMG.test(byNo[no].text) && !BODY.test(noUrl(byNo[no].text))));
  const out = new Set(imgNos);
  for (const no of picked) {
    if (imgNos.has(no)) continue;
    const p = byNo[no];
    if (BODY.test(noUrl(p.text))) { dropped.push([no, '体・性的な反応']); continue; }
    const anchors = (p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2)));
    if (anchors.some((a) => imgNos.has(a))) { out.add(no); continue; }
    if (!anchors.length && p.text.length <= 60 && [1, 2, 3].some((d) => imgNos.has(no - d))) out.add(no);
  }
  picked = [...out].sort((a, b) => a - b);
  // 画像が多すぎるスレは、新しい方から MAX_IMAGES 枚（既定60）ぶんの画像レスまでにする
  const MAXI = Number(process.env.MAX_IMAGES || 60);
  let n = 0, from = 0;
  for (const no of [...imgNos].sort((a, b) => b - a)) {
    n += new Set(byNo[no].text.match(new RegExp(IMG.source, 'gi')) || []).size;
    from = no;
    if (n >= MAXI) break;
  }
  if (n >= MAXI) picked = picked.filter((no) => no >= from);
  console.error(`画像レス ${imgNos.size} / 反応込み ${picked.length}（${from}番から）`);
}
// 返信が多いレスは強調の候補（編集者が中身を見て色を決める）
const suggest = picked.filter((no) => (replies[no] || 0) >= 2);
console.log(JSON.stringify({ picked, suggest, count: picked.length, dropped: dropped.length, replies: Object.entries(replies).sort((a, b) => b[1] - a[1]).slice(0, 15), droppedDetail: dropped.slice(0, 40) }, null, 1));
