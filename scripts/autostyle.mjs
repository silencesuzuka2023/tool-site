// 記事JSONのレスに強調（色・大きさ）を自動で付ける。編集者が手で付けた style は残す。
// 使い方: node scripts/autostyle.mjs content/articles/xxx.json [目標割合 0.3]
// 強調の種類（ops/SELECTION.md 5章と同じ）
//   xl     特大・赤   … スレ最大のオチ・核心（返信が非常に多い）
//   red    大・赤     … 盛り上がりの中心（返信が多い）
//   orange 中・橙     … 笑いどころ（草・w・笑で終わる、短いボケ）
//   blue   中・青     … ツッコミ・反論（アンカー付きの返し）
//   green  中・緑     … 名言・有益な情報・詳しい解説（長めの説明）
//   purple 中・紫     … 意外な事実・豆知識・疑問の投げかけ
//   bold   中・太字   … 目を止めたい一言
//   small  小・灰     … 小声のぼやき・オチへの前振り（短い独り言）
import fs from 'node:fs/promises';

const [file, ratioArg] = process.argv.slice(2);
const RATIO = Number(ratioArg || 0.3);
const art = JSON.parse(await fs.readFile(file, 'utf8'));
const posts = art.posts;
const rep = {};
for (const p of posts) for (const a of new Set((p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2))))) rep[a] = (rep[a] || 0) + 1;

const LAUGH = /(草|ｗ|w|笑|ワロ|わろ|ｸｿﾜﾛ|ンゴ|ﾝｺﾞ)\s*$/i;
// 画像への短い反応（ドエッ・ｴｯｯ・デッッ・ムホッ等）は積極的に目立たせる（2026-12-14 運営者の指示）
const REACT = /^(ド?ｴｯ+|ド?エッ+|ド?えっ+|ｴｯﾁ|デッ+|ﾃﾞｯ+|でっ+|デッカ|ﾃﾞｯｶ|でっか|ムホ|ﾑﾎ|むほ|ﾄﾞｴ|ドエ|おほ|オホ|ｵﾎ|ふぅ|ﾌｩ|ﾌｰｯ|たまらん|たまんね|すこ|しゅき|最高か|最高すぎ|結婚した|好きすぎ|かわい+すぎ|可愛すぎ|美しすぎ|天使|女神|国宝|反則|けしからん|ありがて|ありがと|神|うおお|ｳｵｵ|おおお|ｵｵｵ|ﾋｪ|ひぇ|ヒェ|はぁ+|ﾊｧ|あかん|やばい|ヤバい|ﾔﾊﾞ|助かる|優勝)/i;
const QUESTION = /[?？]\s*$|って(何|なに|なんで)|なんで|なぜ|知らなかった|初めて知った|実は|豆知識/;
const target = Math.round(posts.length * RATIO);
let styled = posts.filter((p) => p.style).length;
let xl = posts.filter((p) => p.style === 'xl').length;
let red = posts.filter((p) => p.style === 'red').length;
const XL_MAX = Math.max(2, Math.round(posts.length / 100));
const RED_MAX = Math.max(8, Math.round(posts.length / 25));
const GREEN_MAX = Math.round(target * 0.25);
let green = posts.filter((p) => p.style === 'green').length;
let boldToggle = 0;

const decide = (p) => {
  const r = rep[p.no] || 0;
  const t = p.text.trim();
  const len = [...t].length;
  const anchored = />>\d+/.test(t);
  const tb = t.replace(/>>\d+(-\d+)?/g, '').trim();
  if (REACT.test(tb) && [...tb].length <= 30) { if (red < RED_MAX) { red++; return 'red'; } return 'orange'; }
  if (r >= 4 && xl < XL_MAX) { xl++; return 'xl'; }
  if (r >= 2 && red < RED_MAX) { red++; return 'red'; }
  if (LAUGH.test(t) && len <= 60) return 'orange';
  if (len >= 90 && green < GREEN_MAX) { green++; return 'green'; }
  if (QUESTION.test(t)) return 'purple';
  if (anchored && len <= 70) return 'blue';
  if (len <= 14 && !anchored) return r ? 'bold' : 'small';
  boldToggle++;
  return boldToggle % 3 === 0 ? 'red' : 'bold';
};

// 画像への素直な感想は割合に関係なく必ず強調（2026-12-15 固定ルール）。アンカーを除いた本文で判定
// ・エッッ／えっろ／でっか／ムホだけの純粋な反応 → 特大・赤（xl）。アンカーがなければ直前の画像レスの下に集める（under。表示だけ・本文は変えない）
// ・短い感想（REACT）→ 赤（多ければ橙）
// ・画像レスへの返信 → 基本は強調（40字以内は赤、長ければ橙）（2026-12-15 12:52 運営者）
const PURE = /^[!！]*(ド|ﾄﾞ|ど)?([エｴえ][ッｯっ]+[ロろﾛチちﾁ]|[エｴえ][ッｯっ]{2,}|[デﾃでﾃﾞ][ッｯっ]+[カかｶ]?|ムホ|ﾑﾎ|むほ)[ッｯっぉォｫーｰ～〜。、…・]*[!！?？♡♥❤😍🥵🤤💦\s]*$/;
// エロの反応（運営者 2026-12-16 07:34「エッッとかは全部MAX目立たせて」）：短い（40字以内）レスにエロの反応の言葉があれば、PURE と同じ特大・赤（xl）＋画像の下に集める
const ERO_MAX = /[エｴえ][ッｯっ]{2,}|[エｴえ][ッｯっ]?[ロろﾛ](?!ン|ー)|[エｴ]ッチ|ドエ[ッｯ]|ﾄﾞｴ|[デﾃ][ッｯ]{2,}|[デﾃ]ｯ|でっっ|でっか|デッカ|ﾃﾞｯｶ|デカすぎ|でかすぎ|デカ乳|でか乳|デカ尻|デッカ|えっろ|エロ|ｴﾛ|えろ|えちえち|エチエチ|えっち|エッチ|たまらん|たまんね|いいべ|ええべ|ｲｲﾍﾞ|(?<![牛豆母粉授])乳(?!製品|業|酸|児|がん)|おっぱい|ﾊﾟｲ|巨乳|爆乳|ケツ|けつ|(?<!尻無)尻(?!無)|太もも|ふともも|ドスケベ|スケベ|むちむち|ムチムチ|むっちり|けしからん|たわわ|国宝|結婚したい|ムホ|むほ|おほ|♡/;
// 麻雀・野球・スロット等では「尻（尻無濱）」などの愛称に当たるので使わない
const ERO_ON = !['mahjong', 'baseball', 'slot', 'invest'].includes(art.cat);
const IMGP = /https?:\/\/\S+\.(jpe?g|png|gif|webp|mp4)|imgur\.com|pbs\.twimg/i;
const imgNos = new Set(posts.filter((p) => IMGP.test(p.text)).map((p) => p.no));
const WEAK = (st) => !st || ['bold', 'small', 'blue', 'purple'].includes(st);
let lastImg = null;
for (const p of [...posts].sort((a, b) => a.no - b.no)) {
  if (imgNos.has(p.no)) { lastImg = p.no; continue; }
  const tb = p.text.replace(/>>\d+(-\d+)?/g, '').trim();
  if (!tb) continue;
  const anc = (p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2)));
  const len = [...tb].length;
  if (PURE.test(tb)) {
    if (!p.style) styled++;
    p.style = 'xl'; p.react = true;
    if (!anc.length) { const nx = [...imgNos].filter((n) => n > p.no).sort((a, b) => a - b)[0]; const u = lastImg || nx; if (u) p.under = u; }
    continue;
  }
  if (ERO_ON && ERO_MAX.test(tb) && len <= 40) {
    if (!p.style || WEAK(p.style) || p.style === 'red' || p.style === 'orange') { if (!p.style) styled++; p.style = 'xl'; }
    p.react = true;
    if (!anc.length) { const u = lastImg || [...imgNos].filter((n) => n > p.no).sort((a, b) => a - b)[0]; if (u) p.under = u; }
    continue;
  }
  if (REACT.test(tb) && len <= 30) {
    if (!WEAK(p.style)) { p.react = true; continue; }
    if (!p.style) styled++;
    if (red < RED_MAX) { red++; p.style = 'red'; } else p.style = 'orange';
    p.react = true;
    continue;
  }
  if (anc.some((n) => imgNos.has(n)) && WEAK(p.style)) {
    if (!p.style) styled++;
    p.style = len <= 40 ? 'red' : 'orange';
  }
}
// 優先順：返信が多い → 笑い・短いボケ → 解説 → そのほか
const order = [...posts].sort((a, b) => (rep[b.no] || 0) - (rep[a.no] || 0)
  || Number(LAUGH.test(b.text)) - Number(LAUGH.test(a.text))
  || [...b.text].length - [...a.text].length);
for (const p of order) {
  if (styled >= target) break;
  if (p.style || !p.text.trim() || /^https?:\/\/\S+$/.test(p.text.trim())) continue;
  p.style = decide(p);
  styled++;
}
await fs.writeFile(file, JSON.stringify(art, null, 1));
const count = {};
for (const p of posts) if (p.style) count[p.style] = (count[p.style] || 0) + 1;
console.log(`${file}: ${posts.length}レス中 ${styled}（${Math.round((styled / posts.length) * 100)}%）`, JSON.stringify(count));
