// 女子アナ・アイドル板の全スレを見て、画像が10枚以上あるスレの一覧（記事づくりの順番待ちリスト）を作る
// 出力：<DATA_DIR>/gallery_backlog.json（板の並び＝最近書き込みのあった順）
import fs from 'node:fs/promises';
import path from 'node:path';
const DATA = process.env.DATA_DIR || 'data';
const BOARDS = [
  { bbs: 'ana', cat: 'ana', host: 'https://medaka.5ch.io' },
  { bbs: 'idol', cat: 'idol', host: 'https://fate.5ch.io' },
  { bbs: 'nogizaka', cat: 'idol', host: 'https://mevius.5ch.io' },
  { bbs: 'keyakizaka46', cat: 'idol', host: 'https://rio2016.5ch.io' },
  { bbs: 'morningcoffee', cat: 'idol', host: 'https://kizuna.5ch.io' },
  { bbs: 'volley', cat: 'athlete', host: 'https://mao.5ch.io' },
  { bbs: 'skate', cat: 'athlete', host: 'https://mevius.5ch.io' },
  { bbs: 'athletics', cat: 'athlete', host: 'https://medaka.5ch.io' },
  { bbs: 'gymnastics', cat: 'athlete', host: 'https://mao.5ch.io' },
  { bbs: 'pingpong', cat: 'athlete', host: 'https://mao.5ch.io' },
  { bbs: 'sports', cat: 'athlete', host: 'https://mao.5ch.io' },
  { bbs: 'voiceactor', cat: 'seiyu', host: 'https://kizuna.5ch.io' },
  // 2026-12-15 運営者の指示で追加：グラビアアイドル板・コスプレイヤー板（画像10枚以上のスレを順番待ちへ。18歳未満・ジュニア・着エロは入れない）
  { bbs: 'gidol', cat: 'idol', host: 'https://krsw.5ch.io' },
  { bbs: 'cosplayer', cat: 'idol', host: 'https://krsw.5ch.io' },
  { bbs: 'voice', cat: 'seiyu', host: 'https://rio2016.5ch.io' },
].filter((b) => !process.env.ONLY || process.env.ONLY.split(',').includes(b.bbs));
// 体・下着が主題のスレ、総合・雑談・荒らしのスレ、男性向けでない用途のスレはリストに入れない
const SKIP = /おっぱい|お尻|尻|腋|脇|パンチラ|ブラチラ|胸|谷間|太もも|脚|水着|総合|自治|荒らし|暴れる|コテハン|ショップチャンネル|QVC|学生キャスター|内定|アンチ|ヲチ|晒し|男性|男子|ジュニア|着エロ|JC|JK|中学|高校生|小学|ロリ|U-?1[0-7]|1[0-7]歳|盗撮|流出|アンチ|無断転載禁止|転載禁止|うp|ｳｐ|名前が知りたい|特定|中出し|抜く|抜ける|叩く|私怨|糞|ババア|晒し|注意を|剥ぎ|コラ|ゴミ|キチガイ|痛い|嫌い|ブサ|BBA|老害|性格|可哀想|エロ/;
const GRAV_B = ['gidol', 'cosplayer'];
const SKIP_ALWAYS = /パンチラ|ブラチラ|下着|透け|盗撮|流出|ジュニア|着エロ|JC|JK|中学|高校生|小学|ロリ|U-?1[0-7]|1[0-7]歳|剥ぎ|コラ|無断転載禁止|転載禁止|うp|ｳｐ|名前が知りたい|特定|中出し|抜く|抜ける|晒し|アンチ/;
const SKIP_BOARD = /総合|自治|荒らし|叩く|私怨|糞|ババア|ゴミ|キチガイ|痛い|嫌い|ブサ|BBA|老害|性格|可哀想|注意を/;
const UA = 'Mozilla/5.0 (compatible; reco-soku-bot/1.0)';
const sjis = new TextDecoder('shift_jis');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return /utf-8/i.test(res.headers.get('content-type') || '') ? buf.toString('utf8') : sjis.decode(buf);
}
const IMG = /h?ttps?:\/\/[^\s"<>]+?\.(?:jpe?g|png|gif|webp)/gi;
const MIN = Number(process.env.MIN_IMAGES || 10);
let prev = [];
try { prev = JSON.parse(await fs.readFile(path.join(DATA, 'gallery_backlog.json'), 'utf8')).threads || []; } catch {}
const out = [];
for (const b of BOARDS) {
  let sub;
  try { sub = await get(`${b.host}/${b.bbs}/subback.html`); } catch (e) { console.log('NG', b.bbs, e.message); continue; }
  const list = [...sub.matchAll(/<a href="(\d+)\/l50">\d+:\s*([\s\S]*?)\s*\((\d+)\)<\/a>/g)].map((m) => ({ key: m[1], title: m[2].replace(/<[^>]+>/g, '').trim(), res: Number(m[3]) }));
  let rank = 0;
  for (const t of list) {
    rank++;
    // グラビア・コスプレの板では、胸・水着・脚の題名は普通なので外さない（2026-12-15 運営者の指示：巨胸の話題は極限まで拾う）。下着・盗撮・流出・未成年などはどの板でも外す
    const skip = GRAV_B.includes(b.bbs) ? (SKIP_ALWAYS.test(t.title) || SKIP_BOARD.test(t.title)) : SKIP.test(t.title);
    if (skip || t.res < 30) continue;
    try {
      const html = await get(`${b.host}/test/read.cgi/${b.bbs}/${t.key}/`);
      const imgs = new Set((html.match(IMG) || []).map((u) => (u.startsWith('ttp') ? 'h' + u : u)));
      const dates = [...html.matchAll(/(\d{4}\/\d{2}\/\d{2})\([^)]*\)\s*(\d{2}:\d{2})/g)];
      const last = dates.length ? `${dates[dates.length - 1][1]} ${dates[dates.length - 1][2]}` : '';
      if (imgs.size >= MIN) out.push({ id: `${b.bbs}_${t.key}`, bbs: b.bbs, cat: b.cat, url: `${b.host}/test/read.cgi/${b.bbs}/${t.key}/`, title: t.title, res: t.res, images: imgs.size, lastPostAt: last, rank });
    } catch (e) { console.log('NG', t.key, e.message); }
    await sleep(500);
  }
  console.log(b.bbs, list.length, '→', out.filter((x) => x.bbs === b.bbs).length);
  prev = [...prev.filter((x) => x.bbs !== b.bbs), ...out.filter((x) => x.bbs === b.bbs)];
  await fs.writeFile(path.join(DATA, 'gallery_backlog.json'), JSON.stringify({ at: new Date().toISOString(), min: MIN, threads: prev }, null, 1));
}
