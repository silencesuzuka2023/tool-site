// 毎時実行：5ちゃんねるの各板から候補スレを採点し、上位のスレ本文を原文のまま保存する
// 出力先は DATA_DIR（GitHub Actions では data ブランチ）
import fs from 'node:fs/promises';
import path from 'node:path';
const MLEAGUER = /二階堂亜樹|勝又健志|永井孝典|内川幸太郎|佐々木寿人|高宮まり|伊達朱里紗|滝沢和典|萩原聖人|瀬戸熊直樹|黒沢咲|本田朋広|鈴木大介|中田花奈|下石戟|東城りお|茅森早香|醍醐大|竹内元太|佐野ひなこ|園田賢|鈴木たろう|浅見真紀|渡辺太|多井隆晴|白鳥翔|松本吉弘|日向藍子|瑞原明奈|鈴木優|仲林圭|朝倉康心|岡田紗佳|堀慎吾|阿久津翔太|尻無濱航|石井一馬|三浦智博|逢川恵夢|HIRO柴田|風林火山|格闘倶楽部|雷電|RAIDEN|BEAST|下石|フェニックス|ドリブンズ|ABEMAS|アベマズ|Pirates|パイレーツ|サクラナイツ|EARTH|JETS|ジェッツ|Mリーグ|Ｍリーグ|Mリーガー/;

const DATA = process.env.DATA_DIR || 'data';
const BOARDS0 = JSON.parse(await fs.readFile(new URL('../config/boards.json', import.meta.url)));
// 必ず追う人（config/must.json、運営者の指名）：その人のスレだけを拾う板も見る
const MUST = JSON.parse(await fs.readFile(new URL('../config/must.json', import.meta.url)));
const MUST_RE = MUST.people.map((p) => ({ ...p, rx: new RegExp(p.re, 'i') }));
// まとめブログを真似て優先する人（config/watch.json。2026-12-19 運営者「anacap・minkch を模倣して」）
const WATCH = JSON.parse(await fs.readFile(new URL('../config/watch.json', import.meta.url))).people.map((p) => ({ ...p, rx: new RegExp(p.re) }));
const watchOf = (title) => (WATCH.find((p) => p.rx.test(title)) || {}).name || null;
const mustOf = (title) => (MUST_RE.find((p) => p.rx.test(title)) || {}).name || null;
const MUST_ONLY = MUST.boards.map((b) => b.url.split('/').slice(-2)[0]);
const FAN = JSON.parse(await fs.readFile(new URL('../config/fanservice.json', import.meta.url)));
const FAN_RX = new RegExp(FAN.keywords.join('|'));
const FAN_ONLY = FAN.boards.map((b) => b.url.split('/').slice(-2)[0]);
const BOARDS = [...BOARDS0, ...[...MUST.boards, ...FAN.boards].filter((b, i, a) => !BOARDS0.some((x) => x.url === b.url) && a.findIndex((y) => y.url === b.url) === i)];
const FETCH_TOP = Number(process.env.FETCH_TOP || 30);
const MIN_RES = 80;
const QUICK_B = ['livejupiter', 'livegalileo', 'news4vip', 'news'];
const INVEST_B = ['market', 'stock', 'stockb', 'money', 'livemarket2', 'cryptocoin', 'livecoin']; // 投資・マネーの板
const MIN_IKIOI = 20;
// 転載禁止・実況・性的な話題・嫌儲・晒しは取得しない
const EXCLUDE = /転載禁止|【転載】.*【禁止】|実況|セックス|ちんこ|まんこ|AV女優|風俗|嫌儲|ワッチョイ|IPあり|晒し|盗撮|ロリ|JC|JK|小学生|中学生|女子高生|児童|[中小][1-6１-６]女子|[中小][1-6１-６]男子|女子中学|女子小学/i;
// 実在の人の体・下着・露出を話題にするスレは拾わない（運営方針。アナウンサーの「かわいい」「好き」等は拾う）
// 体の言葉と並んだら外す人（本人が性的な仕事をしていない人）。グラドル・女優・モデル・コスプレイヤーは外さない（2026-12-16 ラビット速報の分析：エロ系記事の4割がアイドル・女優・モデルの画像スレ）
const REAL = /アナ|キャスター|予報士|声優|乃木坂|欅坂|櫻坂|日向坂|AKB|NMB|SKE|HKT|=LOVE|ハロプロ/;
const BODY = /巨乳|爆乳|おっぱい|胸元|横乳|乳揺れ|谷間|尻|ケツ|パンチラ|パンツ|下着|透け|腋|脇|ボディライン|エロ|ｴﾛ|えち|太もも|ふともも|股|むっちり|ムチムチ|ピチピチ|乳/;
const PERIODIC = /総合|part\s*\d+|★\s*\d+|\d+(台目|店目|人目|スレ目|杯目|号)|[\s　][0-9０-９]{1,4}\s*$|[＋+]\d+$|せん\b|せん$|アンチスレ|雑談|^\s*\d+\s*$/i;
// 政治・国際の対立をあおりやすい話題は点を下げる
const POLITICS = /中国|韓国|北朝鮮|南京|靖国|政権|首相|大統領|自民|立憲|維新|参政|与党|野党|移民|国籍|反日|左翼|右翼|ネトウヨ|パヨク|トランプ|バンス|ゼレンスキー|プーチン/;
const KW = JSON.parse(await fs.readFile(new URL('../config/keywords.json', import.meta.url)));
// 自動分類：先頭の【〇〇】が _tags にあればそれを優先し、なければキーワード（上のカテゴリから順に）で決める
const TAGS = KW._tags || {};
// 野球（2026-12-19 運営者「野球まとめの傾向を理解して、向こうを見ずに同じスレ・向こうが漏らしたスレまで拾う」。ops/BASEBALL_STUDY.md）
// 球団名＋選手名だけの題名（「阪神工藤　840万円→6300万円」「中日ファン、流れ星に〇〇残留をお祈り」）を野球と判定する。ほかの意味の言葉（進撃の巨人・阪神高速・楽天証券・広島市 等）は外す
const BB_TEAM = /(?<!進撃の|巨人の星|ジャイアント)巨人(?!兵|族|化|の星|伝説)|阪神(?!高速|淡路|電車|電鉄|百貨店|大震災|間|梅田|甲子園駅)|中日(?!新聞|関係|友好|首脳|大使)|広島(?!・|市|県|駅|大学|原爆|平和|大|空港|焼き|風)|ヤクルト(?!1000|レディ|の(ジュース|乳酸菌))|DeNA|横浜(?:DeNA|ベイ)|ベイス|ロッテ(?!リア|の(お菓子|チョコ|ガム))|西武(?!線|鉄道|池袋|新宿|ホールディングス|百貨店)|楽天(?!証券|モバイル|カード|市場|ポイント|経済圏|グループ|銀行|トラベル|ペイ|ブックス|マガジン|ラクマ|リンク|ふるさと|モ|の三木谷)|日ハム|日本ハム(?!の(ハム|ウインナー))|オリックス(?!生命|銀行|レンタ|不動産|グループ)|ソフトバンク(?!G|グループ|モバイル|の孫|携帯|回線)|ホークス|ライオンズ|ファイターズ|イーグルス|マリーンズ|バファローズ|スワローズ|ドラゴンズ|タイガース|ジャイアンツ|カープ|ベイスターズ/;
const BB_MONEY = /\d[\d,.]*\s*(?:万|億)円?\s*(?:→|⇒|から|➡)\s*\d[\d,.]*\s*(?:万|億)/; // 契約更改の「840万円→6300万円」
// 記事にした野球の記事の tags（選手名・監督名）を名前の一覧に足して育てる（自分の記事から学ぶ。外のまとめは見ない）
const BB_GENERIC = /^(巨人|阪神|中日|広島|ヤクルト|DeNA|ロッテ|西武|楽天|日本ハム|オリックス|ソフトバンク|ドラフト|プロ野球|野球|MLB|NPB|WBC|メジャーリーグ|甲子園|高校野球|契約更改|FA|ポスティング|.{0,1})$/;
let BB_NAMES = [];
const BB_OTHER = new Set();
try {
  const dir = new URL('../content/articles/', import.meta.url);
  for (const f of await fs.readdir(dir)) {
    if (!f.endsWith('.json')) continue;
    const a = JSON.parse(await fs.readFile(new URL(f, dir), 'utf8'));
    for (const tg of a.tags || []) if (a.cat === 'baseball') { if (!BB_GENERIC.test(tg) && tg.length >= 3 && tg.length <= 10 && !BB_TEAM.test(tg)) BB_NAMES.push(tg); } else BB_OTHER.add(tg);
  }
  BB_NAMES = BB_NAMES.filter((w) => !BB_OTHER.has(w) && !/結婚|離婚|熱愛|筋トレ|ラジオ|馬鹿力|サッカー|代表$/.test(w)); // ほかのカテゴリでも使う語（結婚・芸能人の名前 等）は野球の目印にしない
} catch (e) { console.log('NG bb names', e.message); }
BB_NAMES = [...new Set(BB_NAMES)];
const BB_NAME_RX = BB_NAMES.length ? new RegExp(BB_NAMES.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')) : /(?!)/;
// 野球まとめで記事になりやすい型（契約・移籍・MLB・OBの発言・不祥事・順位ネタ）。点を足す
const BB_HOT = /契約|更改|年俸|万円|億|FA|自由契約|戦力外|移籍|残留|人的補償|トレード|ポスティング|譲渡金|メジャー|MLB|ロックアウト|「|」|監督|OB|解説|不祥事|体罰|謹慎|Aクラス|Bクラス|最下位|優勝|この中で|順位|流行語|悲報|朗報/;
const isBaseball = (title) => BB_TEAM.test(title) || BB_NAME_RX.test(title) || (BB_MONEY.test(title) && /選手|投手|野手|更改|契約|年俸/.test(title));
const classify = (title) => {
  const tag = (title.trim().match(/^【([^】]+)】/) || [])[1];
  if (tag && TAGS[tag]) return TAGS[tag];
  // ほかの意味で使われるゲームの言葉（親ガチャ・ゲームチェンジャー 等）は外してから見る（2026-12-28 週次見直し）
  const t2 = title.replace(/[親子国顔上司配属席]ガチャ|ガチャ(?:に外れ|ハズレ)|ゲームチェンジャー|ゲーム理論|電気スイッチ|スイッチ2個/g, '');
  const c = Object.keys(KW).filter((c) => !c.startsWith('_')).find((c) => KW[c].some((k) => t2.includes(k))) || null;
  // アイマス系（ミリシタ等）は「アイドル」の語で idol に入ってしまうのでゲームへ（2026-12-21 週次見直し）
  if (c === 'idol' && /アイドルマスター|アイマス|ミリシタ|デレステ|シャニマス|学マス/.test(title) && !/声優/.test(title)) return 'game';
  if ((!c || c === 'news' || c === 'other' || c === 'anime' || c === 'game') && isBaseball(title) && !/漫画|アニメ|ゲーム|パワプロ|プロスピ/.test(title)) return 'baseball';
  return c;
};
const UA = 'Mozilla/5.0 (compatible; reco-soku-fetcher/1.0; +https://reco-soku.com/about/)';
const sjis = new TextDecoder('shift_jis');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowSec = Date.now() / 1000;

async function get(url, utf8 = false) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return utf8 || /open2ch/.test(url) || /utf-8/i.test(res.headers.get('content-type') || '') ? buf.toString('utf8') : sjis.decode(buf);
}

const decode = (s) => s
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<a [^>]*>(.*?)<\/a>/gi, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&')
  .split('\n').map((l) => l.replace(/^ /, '').replace(/ $/, '')).join('\n').trim();

function parseSubback(html, board) {
  const out = [];
  const re = /<a href="(\d{9,10})\/l50">\d+:\s*([\s\S]*?)\s*\((\d+)\)<\/a>/g;
  const host = board.url.replace(/\/[^/]+\/$/, '');
  const bbs = board.url.split('/').slice(-2)[0];
  let m;
  while ((m = re.exec(html))) {
    const key = Number(m[1]);
    if (key > nowSec) continue;
    const res = Number(m[3]);
    const days = Math.max((nowSec - key) / 86400, 1 / 24);
    out.push({ id: `${bbs}_${m[1]}`, key: m[1], bbs, title: decode(m[2]), res, ageHours: Math.round((nowSec - key) / 360) / 10, ikioi: Math.round(res / days), url: `${host}/test/read.cgi/${bbs}/${m[1]}/`, cat: board.cat, board: board.label });
  }
  return out;
}

// おーぷん2ちゃんねる（2026-12-16 運営者「どこからでも拾って。限界を勝手に作らないで」）：スレ一覧は subject.txt、本文は dt/dd
function parseSubjectTxt(txt, board) {
  const host = board.url.replace(/\/[^/]+\/$/, '');
  const bbs = board.url.split('/').slice(-2)[0];
  const out = [];
  for (const line of txt.split('\n')) {
    const m = line.match(/^(\d{9,10})\.dat<>(.*)\s*\((\d+)\)\s*$/);
    if (!m || Number(m[1]) > nowSec) continue;
    const res = Number(m[3]);
    const days = Math.max((nowSec - Number(m[1])) / 86400, 1 / 24);
    out.push({ id: `o2${bbs}_${m[1]}`, key: m[1], bbs: 'o2' + bbs, title: decode(m[2]), res, ageHours: Math.round((nowSec - Number(m[1])) / 360) / 10, ikioi: Math.round(res / days), url: `${host}/test/read.cgi/${bbs}/${m[1]}/`, cat: board.cat, board: board.label, src: 'open2ch' });
  }
  return out;
}
// 5ch の subject.txt（板の全スレ）。subback.html はなんJ・なんG で 60〜70 本しか出ず、キニ速・ラビット速報の元スレ（なんJ 49%・なんG 30%）の大半を見落としていた（2026-12-19 点検）
function parseSubject5ch(txt, board) {
  const host = board.url.replace(/\/[^/]+\/$/, '');
  const bbs = board.url.split('/').slice(-2)[0];
  const out = [];
  for (const line of txt.split('\n')) {
    const m = line.match(/^(\d{9,10})\.dat<>(.*)\s*\((\d+)\)\s*$/);
    if (!m || Number(m[1]) > nowSec) continue;
    const res = Number(m[3]);
    const days = Math.max((nowSec - Number(m[1])) / 86400, 1 / 24);
    out.push({ id: `${bbs}_${m[1]}`, key: m[1], bbs, title: decode(m[2]), res, ageHours: Math.round((nowSec - Number(m[1])) / 360) / 10, ikioi: Math.round(res / days), url: `${host}/test/read.cgi/${bbs}/${m[1]}/`, cat: board.cat, board: board.label });
  }
  return out;
}
function parseOpen2ch(html) {
  const title = decode((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  const posts = [];
  const re = /<dt [^>]*res="(\d+)"[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g;
  let m;
  while ((m = re.exec(html))) {
    const head = m[2];
    const name = decode((head.match(/class="name">([\s\S]*?)<\/font>/) || [])[1] || '');
    const date = decode((head.match(/<\/a>：([^<]*)/) || [])[1] || '').trim();
    const id = (head.match(/ID:([^<\s]+)/) || [])[1] || '';
    const body = m[3].replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<a [^>]*href="(https?:[^"]+)"[^>]*>\s*<img[^>]*>\s*<\/a>/gi, '\n$1\n').replace(/<img [^>]*src="(https?:[^"]+\.(?:jpe?g|png|gif|webp))[^"]*"[^>]*>/gi, '\n$1\n').replace(/<span class="imgnum"[\s\S]*?<\/span>/gi, '');
    posts.push({ no: Number(m[1]), name, date, id, text: decode(body).replace(/\n{3,}/g, '\n\n') });
  }
  return { title, posts };
}

function parseThread(html) {
  if (/<dt [^>]*res="\d+"/.test(html)) return parseOpen2ch(html);
  const title = decode((html.match(/<h1 id="threadtitle"[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  const posts = [];
  const re = /<div id="(\d+)"[^>]*class="[^"]*\bpost\b[^"]*"[\s\S]*?<span class="postusername"[\s\S]*?<b>([\s\S]*?)<\/b>[\s\S]*?<time class="date"[^>]*>([\s\S]*?)<\/time>([\s\S]*?)<div class="post-content"[^>]*>([\s\S]*?)<\/div><\/div>/g;
  let m;
  while ((m = re.exec(html))) {
    posts.push({ no: Number(m[1]), name: decode(m[2]), date: decode(m[3]), id: (m[4].match(/ID:([^<\s]+)/) || [])[1] || '', text: decode(m[5]) });
  }
  return { title, posts };
}

// 指定したスレだけを取る（THREADS="URL,URL" と CAT を渡す。手で見つけた画像の多いスレ用）
if (process.env.THREADS) {
  const tdir = path.join(DATA, 'threads');
  await fs.mkdir(tdir, { recursive: true });
  // 「find:板のURL|題名の一部|何時間以内」で、その板の一覧から題名に合うスレを全部取る（Mリーグの夜にブラウザがなくても今夜の本スレを拾えるように。2026-12-18）
  const URLS = [];
  for (const u of process.env.THREADS.split(',').map((x) => x.trim()).filter(Boolean)) {
    const f = u.match(/^find:(https:\/\/[^|]+\/)\|([^|]+)\|(\d+)$/);
    if (!f) { URLS.push(u); continue; }
    try { const host = f[1].match(/^https:\/\/[^/]+/)[0]; const bbs = f[1].match(/\/([^/]+)\/$/)[1]; const since = Date.now() / 1000 - (+f[3]) * 3600;
      const list = parseSubback(await get(f[1] + 'subback.html'), { url: f[1], label: bbs });
      for (const t of list) if (t.title.includes(f[2]) && +t.key >= since - 6 * 3600) { URLS.push(`${host}/test/read.cgi/${bbs}/${t.key}/`); console.log('find', t.key, t.title, t.res); }
    } catch (e) { console.log('find NG', e.message); }
  }
  for (const url of URLS) {
    const m = url.match(/^(https:\/\/[^/]+)\/test\/read\.cgi\/([^/]+)\/(\d+)/);
    if (!m) { console.log('NG url', url); continue; }
    const [, host, bbs, key] = m;
    // 落ちたスレ（404）や一時的な混雑（503）で全体を失敗にしない：1回だけ待って再挑戦し、だめなら飛ばす
    let html = null;
    for (let i = 0; i < 2 && !html; i++) { try { html = await get(`${host}/test/read.cgi/${bbs}/${key}/`); } catch (e) { console.log('skip?', e.message); if (i === 0) await sleep(8000); } }
    if (!html) { console.log('取れなかったので飛ばす', url); continue; }
    const th = parseThread(html);
    const IMG = /(?:h?ttps?|(?<![\w.:/])):\/\/[^\s"<>]+\.(?:jpe?g|png|gif|webp)/gi;
    const board = (BOARDS.find((b) => b.url.includes(`/${bbs}/`)) || {}).label || bbs;
    const t = { id: `${bbs}_${key}`, key, bbs, title: th.title, res: th.posts.length, url: `${host}/test/read.cgi/${bbs}/${key}/`, cat: process.env.CAT || 'other', board,
      images: new Set(th.posts.flatMap((p) => p.text.match(IMG) || [])).size, fetchedAt: new Date().toISOString() };
    await fs.writeFile(path.join(tdir, `${t.id}.json`), JSON.stringify({ ...t, ...th }, null, 1));
    console.log('fetched', t.id, t.res, 'images', t.images);
    await sleep(2000);
  }
  process.exit(0);
}

async function readJson(f, fallback) { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return fallback; } }

// Googleトレンド（日本）の急上昇ワード
let trends = [];
try {
  const xml = await get('https://trends.google.co.jp/trending/rss?geo=JP', true);
  trends = [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map((m) => decode(m[1].replace(/<!\[CDATA\[|\]\]>/g, ''))).filter(Boolean);
} catch (e) { console.log(`NG trends: ${e.message}`); }

// 急上昇ワードを語に分けて照合（例：「モンスターハンターワイルズ アセンダンス…」→「モンスターハンターワイルズ」）
const trendWords = [...new Set(trends.flatMap((w) => w.split(/[\s　・]+/)).filter((w) => w.length >= 3 && !/^(対|vs|fc|sc|結果|ニュース)$/i.test(w)))];
const snapPath = path.join(DATA, 'snapshot.json');
const snap = await readJson(snapPath, {});
const published = new Set(await readJson(path.join(DATA, 'published.json'), []));
const newSnap = {};
const all = [];

for (const b of BOARDS) {
  try {
    let list = /open2ch/.test(b.url) ? parseSubjectTxt(await get(b.url + 'subject.txt', true), b) : parseSubback(await get(b.url + 'subback.html'), b);
    if (!/open2ch/.test(b.url)) { try { const full = parseSubject5ch(await get(b.url + 'subject.txt'), b); if (full.length > list.length) { console.log(`subject.txt ${b.url} ${list.length} -> ${full.length}`); list = full; } } catch (e) { console.log(`NG subject ${b.url}: ${e.message}`); } }
    for (const t of list) {
      if (t.cat === 'auto') { t.autoCat = true; t.cat = classify(t.title) || 'other'; }
      newSnap[t.id] = { res: t.res, at: nowSec };
      const prev = snap[t.id];
      const hours = prev ? Math.max((nowSec - prev.at) / 3600, 0.25) : null;
      t.growth = prev ? Math.round((t.res - prev.res) / hours) : null; // 1時間あたりの増加
      t.trend = trendWords.find((w) => t.title.includes(w)) || null;
      t.periodic = PERIODIC.test(t.title);
      all.push(t);
    }
  } catch (e) { console.log(`NG board ${b.url}: ${e.message}`); }
  await sleep(1200);
}
// 全板が取れなかった（403 等で拒否）ときは何も書かず、前回の candidates・snapshot を残す（2027-01-01 見張り。12/30 19:37・12/31 03:12 に空の候補で上書きされた再発防止）
if (all.length === 0) { console.log('全板の取得に失敗（threads 0）。前回のデータを残して終了'); process.exit(0); }


// 体の話題（胸・脚）の画像スレ（2026-12-14 運営者の指示：キニ速のように積極的に取る。ops/SELECTION.md 3.58）。下着・パンチラ・透け・盗撮の話題は取らない
const BODY_TOPIC = /巨乳|爆乳|貧乳|おっぱい|ちっぱい|谷間|胸|美脚|脚|生足|太もも|ふともも|太腿|むっちり|ムチムチ|むちむち|スタイル|美尻|お尻|ケツ|くびれ|エロ|えっち|エッチ|スケベ|ドスケベ|えちえち|エチエチ|色気|セクシー|水着|黒タイツ|タイツ|ニーソ|網タイツ|ガーター|パンツ|ぱんつ|パンチラ|下着|ランジェリー/;
// 2次元（アニメ・漫画・ゲームのキャラ）の話題。キャラ（大人に見えるもの）ならパンツ・下着の話題も取る（2026-12-16 運営者の指示「パンツの話題、足の話題、二次元のアニメとか漫画、エロいソシャゲ」）
const TWO_D = new RegExp('キャラ|アニメ|漫画|マンガ|エロゲ|ソシャゲ|ガチャ|ゲーム|二次元|2次元|２次元|イラスト|絵師|ヒロイン|作画|ラノベ|ポケモン|ジムリーダー|' + FAN.keywords.join('|'));
// 実在の人の下着・盗撮などは取らない。2次元でも乳首・盗撮・逆さ撮り・子どもの話題は取らない
const BODY_NG_REAL = /パンチラ|パンツ|下着|透け|盗撮|逆さ|ハミ|乳首|ノーブラ/;
// 2次元でも未成年・未成年に見えるキャラは扱わない（SELECTION 3.586）
const BODY_NG_2D = /ヘブバン|ヘブンバーンズ|盗撮|逆さ|乳首|ロリ|幼女|小学生|中学生|高校生|女子高生|JK|JS|JC|メスガキ|ブルアカ|ブルーアーカイブ|ウマ娘|閃乱カグラ|シノビマスター|デレマス|シャニマス|学マス|学園アイドル|プリキュア|子供|子ども/;
const BODY_NG = { test: (s) => (TWO_D.test(s) ? BODY_NG_2D.test(s) : BODY_NG_REAL.test(s)) };
const GRAV_RX = new RegExp(JSON.parse(await fs.readFile(new URL('../config/keywords.json', import.meta.url)))._gravure.join('|'));
const isBodyPic = (t) => BODY_TOPIC.test(t.title) && !BODY_NG.test(t.title) && (/画像|ｶﾞｿﾞｳ|貼って|貼れ|うｐ|好き|最高|いいよな|エロすぎ|えっちすぎ|スケベすぎ/.test(t.title) || TWO_D.test(t.title));
// キニ速・ラビット速報型のエロ系スレ（2026-12-16。ラビット速報 2025-07〜2026-12 の 15,100 記事を分析：エロ系 3,858 本の元スレは なんJ 49%・なんG 30%・VIP 9%・ニュー速 3%、ニュース板はほぼ 0。
// 元スレの題名は「【画像】＋女性・体の言葉」がほとんどで、>>1 は画像と一言だけ。カテゴリはアイドル・女優・モデル 40%、美女 10%、声優・フェチ・スポーツ・コスプレ・2次元 各3〜5%）
const WOMAN = /女の子|女さん|女子|女性|美女|美人|お姉さん|ギャル|人妻|奥さん|彼女|嫁|ママ|OL|女医|看護師|グラドル|グラビア|アイドル|女優|モデル|レイヤー|コスプレ|女子アナ|Vtuber|VTuber|配信者|インフルエンサー|看板娘|チア|レースクイーン|ラウンドガール|キャラ|ヒロイン|水着|ビキニ/;
const ERO_STRONG = /おっぱい|巨乳|爆乳|乳袋|乳|お胸|谷間|エロ|エ□|エッチ|えっち|えち|ドスケベ|スケベ|シコ|ケツ|お尻|美尻|太もも|ふともも|太腿|むちむち|ムチムチ|むっちり|生足|美脚|ビキニ|水着|グラビア|セクシー|色気|ボディ|体型|スタイル|性的|ｴｯ|エッッ|ドエ|デッ/;
// 体・エロの言葉だけで十分な題名（キニ速型の「このおっぱいいいよな」「パンツ最高だよな」「この胸すき」等。【画像】や女性の言葉がなくても拾う）
const ERO_CORE = /おっぱい|巨乳|爆乳|貧乳|ちっぱい|美乳|乳袋|乳揺れ|(?<![牛豆母粉授])乳(?!がん|癌|製品|業|酸|児|幼)|お胸|胸元|谷間|下乳|横乳|エロ|エッチ|えっち|えちえち|ドスケベ|スケベ|シコ|ケツ|お尻|美尻|デカ尻|太もも|ふともも|太腿|絶対領域|むちむち|ムチムチ|むっちり|パンツ|ぱんつ|パンチラ|下着|ランジェリー|黒タイツ|ニーソ|網タイツ|ガーター|イメージビデオ|イメージDVD|グラビアDVD|ドエ|ﾄﾞｴ|ｴｯ|エッッ|デッッ|たまらん|フェチ|性癖|ムラムラ|ドスケベ衣装/;
// 体験・雑談型のエロスレ（2026-12-18 運営者「キニ速が拾えるエロ系がなぜ拾えない」：「旦那とのHに飽きた」「デート中のセ●クス確定演出」「AI製のエロ同人ゲーム」「懐かしいAV女優」等。画像がなくても中身がエロなら作る）
const ERO_TALK = /セックス|セッ[●○]?クス|セ[●○]クス|ｾｯｸｽ|SEX|(?<![A-Za-z])H(?=に|が|を|する|した|の|な|で|だ)|夜の営み|性欲|性癖|童貞|処女|風俗|ソープ|デリヘル|ピンサロ|AV女優|ＡＶ女優|AV(?=で|に|の|女|男|見|観)|セクシー女優|抜ける(?=.{0,12}(?:エロ|同人|ゲー|画像|動画|AV|女))|めっちゃ抜ける|オナ[ニホ]|フェラ|フ[●○]ラ|手コキ|パイズリ|ワンナイト|ヤリモク|ヤリ[たマチ]|ヤった|ヤれ|エロ同人|同人誌|エロゲ|エロ漫画|エロ動画|エロ本|エチエチ|ｴﾁｴﾁ|えちち|すけべ|ドスケベ|ちんぽ|おちんちん|射精|ムラムラ|いちゃいちゃ|イチャイチャ|キス(?=が|を|し|魔|顔)/;
const REAL_UNDER = /パンツ|ぱんつ|パンチラ|下着|ランジェリー/;
const PICWORD = /【画像】|【動画】|画像|動画|ｶﾞｿﾞｳ|貼|うｐ/;
const MINOR = /性的暴行|性被害|強制わいせつ|不同意|逮捕|被告|容疑|求刑|書類送検|女児|男児|幼|園児|赤ちゃん|ベビー|キッズ|春高|高校|インハイ|高専|(?<!大)学生|部活|JK|JC|JS|女子高生|女子中学|中学生|小学生|高校生|幼女|ロリ|メスガキ|子供|子ども|児童|[（(]1[0-7][）)]|1[0-7]歳/;
// 2026-12-19 運営者「キニ速・ラビット速報のエロ記事を逃さない」：ラビット速報の直近30本のうち、うちの候補に入らなかった型を足す。
// 「【画像】宇垣美里さん、デカかった」「38歳のおばさん、サンタコス」「山崎邦正の娘、可愛すぎる」「顔面偏差値50.0の女」のように、女性の言葉が「〇〇さん、」「娘」「おばさん」「(44)」で、体・見た目の言葉が「デカ」「可愛」「コス」の題名
const WOMAN2 = /娘|おばさん|おばちゃん|熟女|美魔女|人妻|嬢|ねーちゃん|姉ちゃん|姉さん|の女(?![将王])|女$|女[、,ｗw！!]|さん[、,（(　 ]|ちゃん[、,（(　 ]|[（(](?:[2-9]\d)[）)]|(?:[2-9]\d)歳/;
const ERO_LOOK = /デカ|でか|お乳|恵体|豊満|ボディ|むっち|美人|美女|美少女|可愛|かわい|カワイイ|綺麗|きれい|美しすぎ|顔面偏差値|偏差値|コス|サンタ|バニー|ニット|ミニスカ|衣装|写真集|グラビア|水着|ビキニ|色っぽ|艶|大胆|攻め|解禁|露出|ドレス|スタイル|とかいう/;
const isEro0 = (t) => PICWORD.test(t.title) && WOMAN2.test(t.title) && ERO_LOOK.test(t.title) && !MINOR.test(t.title) && !BODY_NG_REAL.test(t.title);
const isEro = (t) => !MINOR.test(t.title) && !BODY_NG_2D.test(t.title) && !(REAL_UNDER.test(t.title) && !TWO_D.test(t.title) && (PICWORD.test(t.title) || WOMAN.test(t.title) || REAL.test(t.title))) && (ERO_CORE.test(t.title) || ERO_TALK.test(t.title) || (TWO_D.test(t.title) && ERO_STRONG.test(t.title)) || ERO_STRONG.test(t.title) && (PICWORD.test(t.title) || WOMAN.test(t.title)) || (PICWORD.test(t.title) && WOMAN.test(t.title)) || isEro0(t));
const score = (t) => {
  let s = 0;
  if (isEro(t)) { s += 4; t.ero = true; }
  if (isBodyPic(t)) { s += 3; if (TWO_D.test(t.title)) t.fanservice = true; else t.bodypic = true; }
  // グラドル・コスプレイヤーの名前やグラビアの話題（【巨胸】の対象。2026-12-15 運営者の指示）
  if (GRAV_RX.test(t.title) && !BODY_NG.test(t.title)) { s += 3; t.kyokyo = true; }
  // 胸・脚を売りにしている作品（ソシャゲ・アニメ）の話題
  if (FAN_RX.test(t.title) && !BODY_NG.test(t.title)) { s += 3; t.fanservice = true; }
  if (t.ikioi >= 3000) s += 4; else if (t.ikioi >= 1000) s += 3; else if (t.ikioi >= 300) s += 2;
  if (t.growth >= 150) s += 3; else if (t.growth >= 50) s += 2;
  if (t.trend) s += 3;
  if (t.ageHours <= 6) s += 1;
  if (POLITICS.test(t.title)) s -= 3;
  // ゲームの記事は2週続けて1本あたりの閲覧がいちばん多い（12/14〜20 0.9、12/21〜27 1.8。ops/STATS.md）。2026-12-28 週次見直しで +1
  if (t.cat === 'game') s += 1;
  // なんJ・なんGの野球スレ（2026-12-19 ops/BASEBALL_STUDY.md）
  if (QUICK_B.includes(t.bbs) && t.cat === 'baseball') s += BB_HOT.test(t.title) ? 3 : 2;
  return s;
};
for (const t of all) { t.must = mustOf(t.title); if (t.must) { const p = MUST_RE.find((x) => x.name === t.must); if (['ana', 'idol', 'seiyu'].includes(p.cat) && t.cat !== 'news' || MUST_ONLY.includes(t.bbs)) t.cat = p.cat; } } // 2026-12-28 週次見直し：「その他」に入った指名の人のスレ（あのちゃん・えなこ）も指名のカテゴリへ。ニュースの話題はニュースのまま
// 外す：アンチスレ、転載禁止、動いていない古いスレ（ニュース板は30日より前のもの。個人の板は続きスレ〈Part〜〉か半年以内のもの）
const MUST_NG = /アンチ|転載禁止|【転載】.*【禁止】/; // 性的な題名のスレも拾う（2026-12-14 運営者の指示：題名は付け直し、中身は持ってくる）
const mustCands = all.filter((t) => t.must && t.res >= 10 && t.res < 1002 && !published.has(t.id) && !MUST_NG.test(t.title) && (t.ageHours < 30 * 24 || (t.growth ?? 0) >= 1 || (!/plus$/.test(t.bbs) && (t.ageHours < 180 * 24 || /part\s*\d+|★\s*\d+|[\s　]\d+$/i.test(t.title))))).map((t) => ({ ...t, score: 100 }));
const candidates0 = all
  .filter((t) => !MUST_ONLY.includes(t.bbs))
  .filter((t) => !FAN_ONLY.includes(t.bbs) || (FAN_RX.test(t.title) && t.res >= 30))
  .filter((t) => t.res < 1002 && !EXCLUDE.test(t.title) && !published.has(t.id))
  .filter((t) => !(((t.cat === 'ana' || t.cat === 'seiyu') || REAL.test(t.title)) && BODY.test(t.title)))
  // アナウンサー板は流れがゆっくりで、ほぼ全部が個人ごとの続きスレ。1時間に10レス以上伸びていれば候補にする
  // 麻雀板：Mリーグ本スレ（実況）は夜のMリーグ実況まとめで扱うので毎時の候補から外す。Mリーガー・チームのスレは基本取り上げる（運営者の指示 2026-12-14）
  .filter((t) => !(t.bbs === 'mj' && /【プロ麻雀リーグ】Mリーグ Part/.test(t.title)))
  // エロキャラの作品（麻雀一番街・雀魂・アズレン等）の総合スレは、流れがゆっくりでも新しいレスがあれば候補に入れて本文を見る（2026-12-16 運営者「麻雀一番街もエロい画像多いから狙って」）
  .filter((t) => (FAN_RX.test(t.title) && !BODY_NG_2D.test(t.title) && t.res >= 30 && (t.growth ?? 0) >= 1) || (t.bbs === 'mj' ? (MLEAGUER.test(t.title) ? (t.res >= 30 && (t.growth ?? 0) >= 1) : (t.res >= 80 && (t.growth ?? 0) >= 10)) : true))
  // 投資・マネー（2026-12-14 運営者の指示）：投資系の板は200レス以上を目安に、短くない限りまとめる
  .filter((t) => !INVEST_B.includes(t.bbs) || t.res >= 200)
  // なんJ・なんG・VIP・ニュー速の【画像】エロスレは1時間ほどで落ちて80レスに届かないことが多い（キニ速の元スレの大半）。10レス以上あれば候補にして、落ちる前に本文を取る（2026-12-17 運営者「このへんのエロ取ってこれてる？」）
  .filter((t) => (QUICK_B.includes(t.bbs) && t.cat === 'baseball' && t.res >= 30 && !t.periodic) || (QUICK_B.includes(t.bbs) && isEro(t) && (PICWORD.test(t.title) ? t.res >= 10 : t.res >= 20)) || (t.src === 'open2ch' && t.res >= 10) || (FAN_RX.test(t.title) && t.res >= 30 && (t.growth ?? 0) >= 1) || FAN_ONLY.includes(t.bbs) || INVEST_B.includes(t.bbs) || (t.bbs === 'mj' || ['ana', 'idol', 'nogizaka', 'keyakizaka46', 'morningcoffee', 'idolplus', 'volley', 'skate', 'athletics', 'gymnastics', 'pingpong', 'voiceactor', 'voice'].includes(t.bbs) ? (t.res >= 50 && (t.growth ?? 0) >= 3) : (t.res >= MIN_RES && t.ikioi >= MIN_IKIOI && (!t.periodic || (t.growth ?? 0) >= 150))))
  .map((t) => { const sc = score(t); return { ...t, score: sc }; })
  .sort((a, b) => b.score - a.score || b.ikioi - a.ikioi);
const watchCands = all.filter((t) => !t.must && (t.watch = watchOf(t.title)) && t.res >= 10 && t.res < 1002 && !published.has(t.id) && !EXCLUDE.test(t.title) && !BODY.test(t.title) && ((t.growth ?? 0) >= 1 || (t.ageHours < 72 && t.res >= 30))).map((t) => ({ ...t, score: score(t) }));
{ const wm = all.filter((t) => watchOf(t.title)); console.log('watch 題名一致', wm.length, wm.slice(0, 12).map((t) => `${t.bbs}:${t.res}:g${t.growth ?? '-'}:${t.title.slice(0, 24)}`).join(' / ')); }
// 必ず追う人のスレは基準に関係なく先頭に、続いて watch の人（同じスレが両方にあれば前の方を残す）
const candidates = [...mustCands, ...watchCands.filter((t) => !mustCands.some((m) => m.id === t.id)), ...candidates0.filter((t) => !mustCands.some((m) => m.id === t.id) && !watchCands.some((m) => m.id === t.id))];

const stamp = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, '');
const tdir = path.join(DATA, 'threads');
await fs.mkdir(tdir, { recursive: true });
const fetched = [];
// カテゴリごとに上位を選ぶ（ニュース板は勢いの桁が違うため）
const CATS_ALL = ['anime', 'game', 'slot', 'baseball', 'mahjong', 'ana', 'idol', 'athlete', 'seiyu', 'invest', 'news', 'other'];
// 女子アナ・アイドルは「画像がたっぷり貼られたスレ」だけを記事にするので、本文を多めに取って画像の数を数える
const PER_GAL = Number(process.env.PER_GAL || 10);
const PER_CAT = Number(process.env.PER_CAT || 5);
// 運営者 2026-12-16「12本とか勝手に決めないで、端から端まで全部」：本数の上限はなし。Actions の月の予算（$30）を超えないよう、取りに行く時間（FETCH_MIN 分）で区切り、前回から伸びていないスレは本文を取り直さない
const ERO_N = Number(process.env.ERO_N || 100000);
// 事件・事故のニュース（「女性死亡」「勤務中にアダルト動画で減給」等）はエロ系の枠に入れない
const ERO_NEWS_NG = /死亡|死去|逮捕|容疑|書類送検|減給|懲戒|事故|滑落|殺|被害|判決/;
// 題名でエロと分かるスレ。作品名だけのスレ（fanservice の印だけ）は fanScan で本文を見て、盛り上がっていれば byContent で入る
const eroCands = candidates.filter((t) => (t.ero || t.bodypic || (t.fanservice && ERO_CORE.test(t.title))) && !ERO_NEWS_NG.test(t.title) && !MINOR.test(t.title)).slice(0, ERO_N);
// エロキャラの多い作品（アズレン・ブラダス・NIKKE・麻雀一番街 等）の総合スレは、題名にエロの言葉がなくても本文で盛り上がる。
// 本文を取って「画像レス＋それへのエロの反応」が集まっている所（eroHot）を探す
const FAN_SCAN = Number(process.env.FAN_SCAN || 100000);
const fanScan = candidates.filter((t) => FAN_RX.test(t.title) && !BODY_NG_2D.test(t.title) && !eroCands.includes(t)).slice(0, FAN_SCAN);
const bbQuick = candidates.filter((t) => t.cat === 'baseball' && QUICK_B.includes(t.bbs));
const toFetch = [...mustCands, ...watchCands, ...eroCands, ...bbQuick, ...CATS_ALL.flatMap((c) => candidates.filter((t) => t.cat === c).slice(0, ['ana', 'idol', 'athlete', 'seiyu'].includes(c) ? PER_GAL : PER_CAT))].filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
const coreN = FETCH_TOP + PER_GAL * 2 + mustCands.length;
const fetchList = [...toFetch.filter((t) => mustCands.includes(t) || watchCands.includes(t) || eroCands.includes(t) || bbQuick.includes(t)), ...toFetch.filter((t) => !mustCands.includes(t) && !watchCands.includes(t) && !eroCands.includes(t)).slice(0, coreN), ...fanScan].filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
const FETCH_MIN = Number(process.env.FETCH_MIN || 9);
const t0 = Date.now();
const scannedPath = path.join(DATA, 'scanned.json');
const scanned = JSON.parse(await fs.readFile(scannedPath, 'utf8').catch(() => '{}'));
for (const t of fetchList) {
  if (Date.now() - t0 > FETCH_MIN * 60e3) { console.log('時間切れ：残り', fetchList.length - fetchList.indexOf(t), '本は次回'); break; }
  // 前回取ってから 15 レス未満しか伸びていないスレは、保存済みの本文の数え方（画像数・反応・eroHot）を使い回す
  const prev = scanned[t.id];
  if (prev && t.res - prev < 15 && !mustCands.includes(t)) {
    try { const o = JSON.parse(await fs.readFile(path.join(tdir, `${t.id}.json`), 'utf8')); for (const k of ['images', 'reactions', 'eroHot', 'eroOK', 'eroByContent']) if (o[k] !== undefined) t[k] = o[k]; if (t.eroByContent && !eroCands.some((x) => x.id === t.id)) { t.ero = true; eroCands.push(t); } fetched.push(t.id); continue; } catch {}
  }
  await sleep(1500);
  try {
    const th = parseThread(await get(t.url));
    if (!th.posts.length) continue;
    const IMG = /(?:h?ttps?|(?<![\w.:/])):\/\/[^\s"<>]+\.(?:jpe?g|png|gif|webp)/gi;
    t.images = new Set(th.posts.flatMap((p) => p.text.match(IMG) || [])).size;
    // エロ系の反応（ドエッ・デッッ・シコ・たまらん等）の数。ラビット速報型の記事は >>1 の画像＋この反応で成り立つ
    t.reactions = th.posts.filter((p) => /ｴｯ|エッ|ドエ|デッ|でっか|デカ|シコ|たまらん|たまんね|最高|ええやん|ええな|すこ|抜け|エロ|えっろ|えち|乳|ちち|ケツ|ムホ|けしからん|ええべ|いいべ|ｲｲﾍﾞ|イイベ/.test(p.text.replace(/>>\d+/g, ''))).length;
    if (t.ero) t.eroOK = t.images >= 3 && t.reactions >= 5;
    // 画像レスごとに、その画像へのエロの反応（>>番号つき、または直後10レス以内の短い反応）を数え、1つでもあれば「反応のあった画像」（運営者 2026-12-16「盛り上がってなくてもエロい画像は極限まで」）。3枚以上あれば byContent
    const ER = /ｴｯ|エッ|ｴｯﾛ|えっ[ろち]|ドエ|ﾄﾞｴ|デッ|ﾃﾞｯ|でっか|デカ|たまらん|たまんね|エロ|えろ|えち|スケベ|乳|おっぱい|ケツ|尻|太もも|ムホ|むほ|けしからん|ちち|チチ|ええべ|いいべ|ｲｲﾍﾞ|イイベ|ええぞ|ｴｴﾃﾞ|えっど|ｴｯｯ|ﾑﾁﾑﾁ|むちむち|ムチムチ|デッカ|ﾃﾞｯｶ|おほ|ｵﾎ/;
    const hot = [];
    th.posts.forEach((p, i) => {
      if (!IMG.test(p.text)) return; IMG.lastIndex = 0;
      const rx = new RegExp('>>' + p.no + '(?!\\d)');
      const n = th.posts.filter((q, j) => q.no > p.no && ER.test(q.text.replace(/>>\d+/g, '')) && (rx.test(q.text) || (j > i && j <= i + 10 && q.text.replace(/>>\d+/g, '').trim().length <= 40))).length;
      if (n >= 1) hot.push(p.no);
    });
    IMG.lastIndex = 0;
    t.eroHot = hot.slice(0, 100);
    if (!t.ero && !BODY_NG_2D.test(t.title) && !MINOR.test(t.title) && !ERO_NEWS_NG.test(t.title) && hot.length >= 3 && !eroCands.some((x) => x.id === t.id)) { t.ero = true; t.eroByContent = true; t.eroOK = true; eroCands.push(t); }
    // 芸スポ等で女子アナ・選手の名前から分類されたスレでも、画像10枚未満なら画像記事にならないので「その他」（発言・話題の記事）
    if (t.autoCat && !t.must && ['ana', 'athlete', 'seiyu'].includes(t.cat) && t.images < 10) t.cat = 'other';
    await fs.writeFile(path.join(tdir, `${t.id}.json`), JSON.stringify({ ...t, fetchedAt: new Date().toISOString(), ...th }, null, 1));
    fetched.push(t.id);
    scanned[t.id] = t.res;
  } catch (e) { console.log(`NG thread ${t.url}: ${e.message}`); }
}

// 古いスレ本文（3日より前）は削除して容量を抑える
for (const f of await fs.readdir(tdir)) {
  const st = await fs.stat(path.join(tdir, f));
  if (Date.now() - st.mtimeMs > 3 * 86400e3) await fs.unlink(path.join(tdir, f));
}

await fs.writeFile(snapPath, JSON.stringify(newSnap));
for (const k of Object.keys(scanned)) if (!candidates.some((t) => t.id === k)) delete scanned[k];
await fs.writeFile(scannedPath, JSON.stringify(scanned));
await fs.writeFile(path.join(DATA, 'trends.json'), JSON.stringify({ at: stamp, words: trends }, null, 1));
// なんJ・なんG・VIP・ニュー速の全スレ題名（取りこぼしの点検用。2026-12-19）
// 見たスレの記録（日ごと）：まとめブログの記事の元スレを「一覧で見たか」あとで照合するため（2026-12-19 運営者「拾えた割合を毎日」）
{ const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); const f = path.join(DATA, 'seen', `${day}.json`);
  await fs.mkdir(path.join(DATA, 'seen'), { recursive: true }); let m = {}; try { m = JSON.parse(await fs.readFile(f, 'utf8')); } catch {}
  for (const t of all.filter((t) => QUICK_B.includes(t.bbs) || ['mnewsplus', 'newsplus', 'news'].includes(t.bbs))) m[t.id] = [t.title, Math.max(t.res, (m[t.id] || [])[1] || 0), isEro(t) ? 1 : 0];
  await fs.writeFile(f, JSON.stringify(m)).catch(() => {}); }
await fs.writeFile(path.join(DATA, 'quick_titles.json'), JSON.stringify(all.filter((t) => QUICK_B.includes(t.bbs)).map((t) => [t.id, t.title, t.res, isEro(t) ? 1 : 0]))).catch(() => {});
await fs.writeFile(path.join(DATA, 'candidates.json'), JSON.stringify({ at: stamp, fetched, must: mustCands.map((t) => ({ id: t.id, must: t.must, cat: t.cat, title: t.title, res: t.res, url: t.url })), watch: watchCands.map((t) => ({ id: t.id, watch: t.watch, cat: t.cat, title: t.title, res: t.res, url: t.url, images: t.images })), ero: eroCands.filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i).map((t) => ({ id: t.id, title: t.title, res: t.res, url: t.url, board: t.board, images: t.images, reactions: t.reactions, eroOK: t.eroOK, fanservice: t.fanservice, byContent: t.eroByContent || false, eroHot: t.eroHot || [] })), baseball: bbQuick.map((t) => ({ id: t.id, title: t.title, res: t.res, url: t.url, board: t.board, score: t.score })), top: CATS_ALL.flatMap((c) => candidates.filter((t) => t.cat === c).slice(0, 10)) }, null, 1));
console.log(`kyokyo ${candidates.filter((t) => t.kyokyo).length}, fanservice ${candidates.filter((t) => t.fanservice).length}: ${candidates.filter((t) => t.kyokyo || t.fanservice).slice(0, 15).map((t) => t.title.slice(0, 30)).join(' / ')}`);
console.log(`boards ${BOARDS.length}, threads ${all.length}, candidates ${candidates.length}, fetched ${fetched.length}, trends ${trends.length}`);
