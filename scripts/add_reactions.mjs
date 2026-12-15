// 既存の画像記事に、画像レスへの素直な感想レスを足す（2026-12-15 運営者の指示：感想レスこそ一番の価値）
// 使い方: node scripts/add_reactions.mjs <threadsDir> [--write] [記事ファイル...]
// 元スレ（data/threads/<bbs>_<key>.json）から、記事に入っている画像レスへの短い反応を探して足す。書き込みは一字も変えない
import fs from 'node:fs/promises';
import path from 'node:path';
const [tdir, ...rest] = process.argv.slice(2);
const WRITE = rest.includes('--write');
let files = rest.filter((x) => x !== '--write');
const WOMAN = new Set(['ana', 'idol', 'athlete', 'seiyu', 'anime', 'game']);
const REACT = /^(ド?ｴｯ|ド?エッ|ド?えっ|ｴｯﾁ|デッ|ﾃﾞｯ|でっ|デカ|でか|ﾃﾞｶ|ムホ|ﾑﾎ|むほ|ﾄﾞｴ|ドエ|ｴｯﾄﾞ|えっど|エッド|おほ|オホ|ｵﾎ|ふぅ|ﾌｩ|たまらん|たまんね|すこ|しゅき|最高|結婚|好き|すき|かわい|可愛|ｶﾜｲ|カワイ|美し|綺麗|きれい|キレイ|天使|女神|国宝|反則|けしからん|ありがて|ありがと|サンキュ|ｻﾝｸｽ|神|うお|ｳｵ|おお|ｵｵ|ﾋｪ|ひぇ|ヒェ|はぁ|ﾊｧ|あかん|やば|ヤバ|ﾔﾊﾞ|助かる|優勝|えろ|エロ|ｴﾛ|すげ|スゲ|ｽｹﾞ|凄|いい|ええ|良い|たわわ|ばいん|ぼいん|ボイン|むちむち|ムチムチ|眼福|尊い|ぐう|ｸﾞｳ|これは|こりゃ|あら^|ほう)/i;
const NG = /(シコ|ｼｺ|しこっ|抜け|抜い|ぬけ|ﾇｹ|犯|レイプ|オカズ|おかず|ｵｶｽﾞ|ちんこ|ちんぽ|ﾁﾝ|まんこ|ま●こ|ﾏﾝｺ|精子|射精|勃|ﾎﾞｯｷ|ぼっき|孕|しね|死ね|氏ね|ブス|ぶす|ﾌﾞｽ|ババア|ばばあ|BBA|きも|キモ|ｷﾓ|豚|ブタ|デブ|でぶ|ﾃﾞﾌﾞ|劣化|整形|ガイジ|障害|チョン|ちょん|朝鮮|在日|支那|シナ|ジャップ|ゴミ|ごみ|クズ|カス|乞食|中古|ヤリマン|やりまん|ビッチ|売女|風俗|AV|ＡＶ|裸|乳首|ちくび|パンツ|パンチラ|盗撮|JK|ＪＫ|JC|中学|高校|小学|ロリ|ガキ|未成年|セックス|ｾｯｸｽ|エッチな|えっちな事|した過ぎ|したすぎ|揉|もみ|パイズリ|クンニ|挿|イキ|イク|いく|股|スジ|乳|おっぱい|ぱい|ﾊﾟｲ|尻|ケツ|けつ|ｹﾂ|腋|脇|嗅|舐|ヌケ|ぬき|抜き|ヌード|下着|性的|事後|嫁に|食べ頃|ソーセージ|3p|3P|♪|折檻|ワンナイト|ﾊｧﾊｧ|はぁはぁ|ハァハァ|乳輪|ニプ|パイ|出して|絞め|産んで|ムラムラ|したこと|チン|垂れ|本|飲み屋|急降下|チュー|しり|シリ)/i;
// エッッ・えっろ・でっか・ムホ単体の純粋な反応は、画像レスの近くでなくても拾う（2026-12-15 運営者）
const PURE = /^[!！]*(ド|ﾄﾞ|ど)?([エｴえ][ッｯっ]+[ロろﾛチちﾁ]|[エｴえ][ッｯっ]{2,}|[デﾃでﾃﾞ][ッｯっ]+[カかｶ]?|ムホ|ﾑﾎ|むほ)[ッｯっぉォｫーｰ～〜。、…・]*[!！?？♡♥❤😍🥵🤤💦\s]*$/;
const URLRE = /https?:\/\//;
if (!files.length) files = (await fs.readdir('content/articles')).filter((f) => f.endsWith('.json')).map((f) => path.join('content/articles', f));
let total = 0, touched = 0;
for (const f of files) {
  const a = JSON.parse(await fs.readFile(f, 'utf8'));
  if (!WOMAN.has(a.cat) || !(a.approvedImages || []).length) continue;
  const m = a.threadUrl.match(/\/(\w+)\/(\d{9,11})/); if (!m) continue;
  let raw; try { raw = JSON.parse(await fs.readFile(path.join(tdir, `${m[1]}_${m[2]}.json`), 'utf8')); } catch { continue; }
  const inc = new Map(a.posts.map((p) => [p.no, p]));
  const isImg = (p) => /https?:\/\/\S+\.(jpe?g|png|gif|webp|mp4)|imgur|twimg|pbs\./i.test(p.text);
  const imgNos = new Set(a.posts.filter(isImg).map((p) => p.no));
  if (!imgNos.size) continue;
  const lo = Math.min(...a.posts.map((p) => p.no)), hi = Math.max(...a.posts.map((p) => p.no));
  const add = [];
  for (const p of raw.posts || []) {
    if (inc.has(p.no) || p.no < lo || p.no > hi + 5) continue;
    const t = (p.text || '').trim(); const body = t.replace(/>>\d+(-\d+)?/g, '').trim();
    if (!body || [...body].length > 20 || URLRE.test(t) || NG.test(t) || !REACT.test(body)) continue;
    const anc = (t.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2)));
    let ok = false;
    if (anc.length) ok = anc.every((n) => inc.has(n)) && (anc.some((n) => imgNos.has(n)) || PURE.test(body));
    else if (PURE.test(body)) ok = true;
    else { for (let k = 1; k <= 4; k++) if (imgNos.has(p.no - k)) { ok = true; break; } }
    if (ok && !add.some((q) => q.text.trim() === t)) add.push(p);
    if (add.length >= 40) break;
  }
  if (!add.length) continue;
  touched++; total += add.length;
  console.log(`${path.basename(f)} +${add.length}: ` + add.slice(0, 6).map((p) => p.text.trim().replace(/\n/g, ' ')).join(' / '));
  if (WRITE) {
    for (const p of add) a.posts.push({ no: p.no, name: p.name, date: p.date, id: p.id, text: p.text });
    a.posts.sort((x, y) => x.no - y.no);
    await fs.writeFile(f, JSON.stringify(a, null, 1));
  }
}
console.log(`articles ${touched}, added ${total}${WRITE ? '' : ' (dry run)'}`);
