// Mリーグ実況記事の組み方（2026-12-16 作り直し。ops/mleague/PAIRING.md）
// 1. 画像ごとに「場面」を決める：卓・試合・局・種類（play 途中 / result 結果 / pre 試合前 / post 試合後 / side 局と関係ない）・場面の時刻
//    clip.scene に手で（または定期実行の AI が画像を見て）書いた値があればそれを最優先。無いところだけ注記から推定する
// 2. 結果の場面時刻は「実況スレのレスが急に増えた瞬間」から決める（X の切り抜きの遅れは 0〜10 分ばらつく）
// 3. レスは卓 → 局 → 画像 の順に決める。画像が先、レスが後。局と関係ない画像（対局者・データ・結果表など）にはレスを付けない（試合前・試合後を除く）
// 4. 局の見出しには a.handCtx[局キー] の状況の一言を出す（運営者 2026-12-16「見出しはいれていい」）。レスは畳まずに全部出す（運営者「畳まない」）

const TEAM = { '風林火山': ['内川', '勝又', '二階堂', '松ヶ瀬', '亜樹'], 'BEAST': ['鈴木大', '大介', '中田', '東城', '下石', '猿川'], 'フェニックス': ['茅森', '醍醐', '竹内', '浅井', '魚谷', '近藤', '佐野'], 'JETS': ['HIRO', '柴田', '三浦', '石井', '逢川'], 'ABEMAS': ['多井', '白鳥', '松本', '日向'], 'ドリブンズ': ['園田', '渡辺', '浅見', 'たろう'], '雷電': ['萩原', '瀬戸熊', '黒沢', '本田'], 'サクラナイツ': ['岡田', '堀', '渋川', '阿久津'], 'Pirates': ['小林', '瑞原', '仲林', '朝倉', '鈴木優'], 'KONAMI': ['佐々木', '高宮', '伊達', '滝沢'] };
// 選手の呼び名。1文字の愛称は前後を絞る（「太い」「尻尾」などを拾わない）
const ALIAS = {
  '多井': ['多井', 'たかはる', 'タカハル', 'チャカハル', 'たいたか'], '渡辺': ['渡辺', /太(?![いくかけさっ鼓陽平郎])/, 'ふとし', 'フトシ'], '萩原': ['萩原', 'ハギ', 'はぎ', 'ハギー', 'ホギー', /萩(?!原)/], '岡田': ['岡田', 'さやか', 'おかだ', 'オカダ', 'おかぴ', 'サヤカ'],
  '内川': ['内川', 'うっちー', 'ウッチー'], '鈴木大': ['大介', 'ダイスケ', 'だいすけ', 'ブルドーザー', /鈴木(?!\s?(?:た|タ|優))/], '鈴木優': ['鈴木優', '優くん', 'ゆうくん'], '鈴木た': ['たろう', 'タロウ', 'ゼウス', /鈴木\s?(?:た|タ)/], '醍醐': ['醍醐', 'だいご', 'ダイゴ', 'ディエゴ'], '柴田': ['HIRO', 'ＨＩＲＯ', '柴田', 'ヒロ', 'バター', '🧈'], '三浦': ['三浦', 'みうみう', 'ミウミウ', '智博'],
  '勝又': ['勝又', 'かつまた', 'カツマタ', 'アザラシ', 'あざらし', '🦭'], '茅森': ['茅森', 'かやもり', 'カヤモリ', 'かやも'], '下石': ['下石', 'げき', 'ゲキ', '戟'], '本田': ['本田', 'ほんだ', 'ホンダ', 'ともくん'], '尻無濱': ['尻無濱', 'しりなし', 'シリナシ', '航', /尻(?!尾|目|込|拭|軽)/, 'ヴァース', 'Siri'],
  '浅見': ['浅見', 'あさみ', 'アサミ', 'あさげ', 'まきどん', 'まき丼', 'マギー'], '白鳥': ['白鳥', 'しらとり', 'ショー', '🦢', '翔ちゃん', 'しょーちゃん', 'しょーざむらい', '鳳凰位'], '瀬戸熊': ['瀬戸熊', 'クマ', 'くま', 'KKT', 'ｋｋｔ'], '黒沢': ['黒沢', 'セレブ'], '堀': ['堀', 'ほりぽよ', 'ポヨ', 'ぽよ'], '渋川': ['渋川'], '仲林': ['仲林', 'じゃが', 'ジャガ'], '小林': ['小林'], '瑞原': ['瑞原', 'みずちゃん', 'ミズちゃん', '明奈', 'みずにゃん', '🍊', 'ミズゴリ'], '佐々木': ['寿人', '佐々木', 'ひさと', 'ヒサト', '魔王'], '高宮': ['高宮', 'まりしゃん'], '伊達': ['伊達', 'だてこ', '朱里紗', '伊達ちゃん'], '滝沢': ['滝沢', 'タッキー', 'たきぴ', 'たっきー'], '日向': ['日向', 'ひなたん'], '松本': ['松本', 'マツ', '松'], '園田': ['園田'], '竹内': ['竹内', '元太', 'げんた', 'ゲンタ', '運太'], '浅井': ['浅井'], '魚谷': ['魚谷'], '二階堂': ['二階堂', '亜樹'], '松ヶ瀬': ['松ヶ瀬'], '中田': ['中田', 'かなりん'], '佐野': ['佐野', 'ひなこ'], '朝倉': ['朝倉', 'あさぴん', 'ポコ'], '東城': ['東城', 'りお', 'リオ', 'とうじょう', 'カーニバル', 'とじょ'], '猿川': ['猿川'], '石井': ['石井', '一馬', 'ステラ', 'かづま', 'カドゥマ'], '逢川': ['逢川', 'めぐむ', '恵夢', 'エム', 'むーこ', '運川'], '阿久津': ['阿久津', 'あくつ', 'アクツ'], '近藤': ['近藤']
};
export const who = (txt) => Object.keys(ALIAS).filter((n) => ALIAS[n].some((w) => (typeof w === 'string' ? txt.includes(w) : w.test(txt))));

export const tweetTime = (c) => { const m = (c.url || '').match(/status\/(\d+)/); return m ? Number(BigInt(m[1]) >> 22n) + 1288834974657 : 0; };
export const postTime = (p) => { const m = (p.date || '').match(/(\d{4})\/(\d\d)\/(\d\d)\D+(\d\d):(\d\d):(\d\d)(?:\.(\d+))?/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], m[4] - 9, +m[5], +m[6]) + (m[7] ? Math.round(+('0.' + m[7]) * 1000) : 0) : 0; };
const hhmm = (t) => new Date(t + 9 * 3600e3).toISOString().slice(11, 19);
const KI = (h) => { const m = (h || '').match(/([東南])(\d)局(?:(\d+)本場)?/); return m ? (m[1] === '南' ? 4 : 0) * 100 + (+m[2]) * 10 + (+(m[3] || 0)) : -1; };
const handName = (w, n, hb) => `${w}${n}局${+hb ? hb + '本場' : ''}`;

const PRE = /対局者|入場|開始前|試合前|本日登場|登板|出場|相性|メトリクス|お知らせ|いってらっしゃい|時から|お供|キャンペーン|実況は|開始\s*[AB]卓|配牌/;
const POST = /結果|1着|終了|順位表|インタビュー|NAGA|おかえり|ふり返り|振り返り|局に.*(決め|和了|アガ)|トップ\s|のトップ|差し入れ|\+\d+\.\d|pt$/;
const RESULT = /ロン|ツモ|流局|アガリ|アガり|和了|満貫|連チャン/;

// 1. 場面を決める
export function scenes(a, posts) {
  const cs = a.clips.map((c) => ({ c, tw: tweetTime(c) })).sort((x, y) => x.tw - y.tw);
  // 注記の選手名→卓
  const nameTable = {};
  for (const x of cs) { const m = (x.c.note || '').match(/(白卓|黒卓)/); if (!m) continue; for (const n of who(x.c.note)) nameTable[n] = m[1]; }
  const teamTable = {}; for (const [tm, ps] of Object.entries(TEAM)) { const n = Object.keys(nameTable).find((x) => ps.some((y) => x.includes(y) || y.includes(x))); if (n) teamTable[tm] = nameTable[n]; }
  const tableOfText = (txt) => {
    const m = txt.match(/(白卓|黒卓|[AB]卓)/); if (m) return m[1] === 'A卓' ? '白卓' : m[1] === 'B卓' ? '黒卓' : m[1];
    const ws = who(txt).map((n) => nameTable[n]).filter(Boolean); if (ws.length && ws.every((t) => t === ws[0])) return ws[0];
    const tm = Object.keys(teamTable).find((t) => txt.includes(t)); return tm ? teamTable[tm] : '';
  };
  // 注記の時刻（手で直した場面時刻。ツイートより2分以上前なら採用）
  const noteT = (x) => { const m = (x.c.note || '').match(/^(\d\d):(\d\d)｜/); if (!m) return 0; const d = new Date(x.tw + 9 * 3600e3); d.setUTCHours(+m[1], +m[2], 30, 0); const t = d.getTime() - 9 * 3600e3; return t < x.tw - 120e3 ? t : 0; };

  for (const x of cs) {
    const s = { ...(x.c.scene || {}) }; x.s = s;
    const body = (x.c.note || '').replace(/^\d\d:\d\d｜/, '');
    const all = body + ' ' + (x.c.cap || '');
    let m = body.match(/([東南])(\d)局(?:(\d+)本場)?/), g = 0;
    const jk = body.match(/(\d)G\s*([東南])(\d)(?:-(\d+))?/);
    if (!m && jk) { m = [null, jk[2], jk[3], jk[4]]; g = +jk[1]; }
    const gm = body.match(/第(\d)(?:戦|試合|回戦)|(\d)G/); if (gm) g = +(gm[1] || gm[2]);
    if (!s.tb) s.tb = tableOfText(body) || (x.c.cap ? tableOfText(x.c.cap) : '');
    if (!s.h && m) s.h = handName(m[1], m[2], m[3]);
    if (!s.g && g) s.g = g;
    if (!s.kind) {
      if (/yaginuma/.test(x.c.url || '') && RESULT.test(body)) s.kind = 'result';
      else if (m && RESULT.test(body) && /[ロツ]ン|ツモ|流局|アガ|和了|満貫|連チャン/.test(body)) s.kind = 'result';
      else if (PRE.test(body) && !m) s.kind = 'pre';
      else if (POST.test(body) && !(m && !/局に/.test(body))) s.kind = 'post';
      else if (/^視聴者|^ファン|^Mリーグ観賞/.test(body)) s.kind = 'side';
      else s.kind = 'play';
    }
    s._nt = noteT(x);
  }
  // 試合番号：卓ごとに局が戻ったら次の試合
  const lastKI = {}, curG = {};
  for (const x of cs) {
    const s = x.s; if (!s.tb) continue;
    curG[s.tb] = curG[s.tb] || 1;
    if (s.h) { const ki = KI(s.h); if (s.g) curG[s.tb] = s.g; else if (lastKI[s.tb] !== undefined && ki < lastKI[s.tb] - 15) curG[s.tb]++; lastKI[s.tb] = ki; s.g = s.g || curG[s.tb]; }
    else if (s.g) { if (s.kind === 'pre' && lastKI[s.tb] === undefined) curG[s.tb] = s.g; else if (s.kind === 'play') curG[s.tb] = s.g; }
    else s.g = curG[s.tb];
  }
  // 2. レスの急増から結果の場面時刻を決める
  const pts = posts.map(postTime).filter(Boolean).sort((p, q) => p - q);
  const t0 = pts[0] || 0; const BIN = 10e3; const nb = pts.length ? Math.ceil((pts[pts.length - 1] - t0) / BIN) + 4 : 0;
  const cnt = new Array(nb).fill(0); for (const t of pts) cnt[Math.floor((t - t0) / BIN)]++;
  // レスに出る選手名から、どちらの卓の盛り上がりかを数える
  const tcnt = {}; for (const p of posts) { const t = postTime(p); if (!t) continue; const tb = tableOfText(p.text); if (!tb) continue; (tcnt[tb] = tcnt[tb] || new Array(nb).fill(0))[Math.floor((t - t0) / BIN)]++; }
  const nameShare = (tb, i) => { let a2 = 0, b2 = 0; for (const [k, arr] of Object.entries(tcnt)) for (let j = i; j < i + 6 && j < nb; j++) { if (k === tb) a2 += arr[j]; else b2 += arr[j]; } return (a2 - b2) / (a2 + b2 + 2); };
  const s30 = cnt.map((_, i) => cnt[i] + (cnt[i + 1] || 0) + (cnt[i + 2] || 0));
  const base = [...s30].sort((p, q) => p - q)[Math.floor(s30.length / 2)] || 3; const thr = Math.max(base * 2.2, base + 8);
  const RW = /ロン(?!しろ|して|せ|牌|待)|ツモ(?![れっ切ら])|あがっ|アガっ|上がっ|和了っ|放銃|振り込|満貫|跳満|倍満|三倍満|役満|流局|\d{1,2}[,，]?[0-9]00(?:点|オール)?(?!\d)/;
  const sortedPosts = posts.map((p) => ({ t: postTime(p), p })).filter((x) => x.t).sort((x, y) => x.t - y.t);
  const resultWordAt = (from, to, tb) => { for (const x of sortedPosts) { if (x.t < from) continue; if (x.t > to) break; if (!RW.test(x.p.text) || x.p.text.length > 60 || /^>>/.test(x.p.text)) continue; const t2 = tableOfText(x.p.text); if (t2 && t2 !== tb) continue; return x.t; } return 0; };
  const TAME = /リーチ|立直|ダマ|テンパイ|聴牌|テンパ|待ち|来い|こい|出る|出ろ|刺さ|危な|ピンチ|追っかけ/;
  const tameRatio = (t) => { let tm = 0, rs = 0; for (const x of sortedPosts) { if (x.t < t) continue; if (x.t > t + 30e3) break; if (TAME.test(x.p.text)) tm++; if (RW.test(x.p.text) || /やった|きた[ぁあー]|ｷﾀ|おめ|ナイス|ｗｗｗ|www/.test(x.p.text)) rs++; } return tm >= 3 && tm > rs * 1.5; };
  const claimed = [];
  const onsetNear = (T, lo, tb, exact) => {
    let best = null;
    for (let i = Math.max(0, Math.floor((T - (exact ? 90e3 : +(process.env.MLW || 200) * 1e3) - t0) / BIN)); i <= Math.min(nb - 1, Math.floor((T + (exact ? +(process.env.MLE || 120) * 1e3 : 10e3) - t0) / BIN)); i++) {
      const t = t0 + i * BIN; if (t < lo) continue;
      // 急増＝直前30秒より直後30秒のレスが大きく増えた瞬間（盛り上がりが続いている途中でも拾える）
      const jump = s30[i] - (i >= 3 ? s30[i - 3] : 0);
      // 急増＝直前1分の勢いの2倍以上（遅い時間帯のスレでも拾えるよう、全体の平均ではなく直前と比べる）
      const prev = i >= 6 ? (s30[i - 3] + s30[i - 6]) / 2 : base; const LM = +(process.env.MLL || 1.8);
      if (s30[i] >= Math.max(5, prev * LM) && jump >= Math.max(3, prev * (LM - 1))) { const tame = tameRatio(t); // 溜め語（リーチ／ダマ／テンパイ…）ばかりの急増は「溜め」。瞬間の候補から外す（Muse 2026-12-16）
        let pk = 0; for (let j = i; j < i + 6 && j < nb; j++) pk = Math.max(pk, s30[j]);
        const PW = +(process.env.MLP || 1), DW = +(process.env.MLD || 60);
        const score = jump / Math.max(3, prev) + PW * pk / base - Math.abs(T - (exact ? 30e3 : 35e3) - t) / (DW * 1e3) + 3 * nameShare(tb, i) - (tame ? 6 : 0); if (!best || score > best.score) best = { t, score }; }
    }
    if (best) claimed.push(best.t);
    return best && best.t;
  };
  const lastRes = {};
  const delays = {};
  const toT = (x, v) => { if (typeof v !== 'string') return v; const d = new Date(x.tw + 9 * 3600e3); const [h, mi, se] = v.split(':'); d.setUTCHours(+h, +mi, Math.floor(+(se || 0)), Math.round((+(se || 0) % 1) * 1000)); return d.getTime() - 9 * 3600e3; };
  for (const x of cs) if (x.s.at) x.s.at = toT(x, x.s.at);
  // 同じ局の結果画像（柳沼さん・実況・公式・ファン）はまとめて1つの場面時刻
  const groups = new Map();
  for (const x of cs) { const s = x.s; if (s.kind !== 'result' || !s.tb || !s.h) continue; const k = `${s.tb}|${s.g || 1}|${s.h}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const gl = [...groups.entries()].sort((p, q) => Math.min(...p[1].map((x) => x.s._nt || x.tw)) - Math.min(...q[1].map((x) => x.s._nt || x.tw)));
  // 流局はレスが急増しない（盛り上がりは次のアガリのもの）ので、急増を探さずに「速報の投稿−いつもの遅れ」にする
  const isDraw = (xs) => xs.every((x) => /流局/.test(x.c.note || ''));
  const yDelays = [];
  for (const [k, xs] of gl) {
    const tg = k.split('|').slice(0, 2).join('|'); const lo = (lastRes[tg] || 0) + 45e3;
    const fixed = xs.find((x) => x.c.scene && x.c.scene.at);
    let at;
    if (fixed) at = fixed.s.at;
    else if (isDraw(xs)) {
      const twMin = Math.min(...xs.map((x) => x.tw)); const nt0 = Math.min(...xs.map((x) => x.s._nt || Infinity));
      const d = yDelays.length ? [...yDelays].sort((p, q) => p - q)[Math.floor(yDelays.length / 2)] : 35e3;
      at = Math.max(lo, (nt0 < twMin && nt0 >= lo + 120e3 ? nt0 : twMin - d));
    }
    else {
      const twMin = Math.min(...xs.map((x) => x.tw)); const nt = Math.min(...xs.map((x) => x.s._nt || Infinity));
      const T = !process.env.MLNONOTE && nt < twMin && nt >= lo + 120e3 ? nt : twMin; // 注記の時刻（手で直した場面時刻）は前の結果から2分以上あとのときだけ信じる
      const on = onsetNear(T, lo, k.split('|')[0], T === nt);
      at = on ? on - 10e3 : T - 120e3;
      // 二段判定（Muse 2026-12-16）：急増の前後に出る結果語（ロン／ツモ／あがった／放銃…）の初出を瞬間にする。リーチの急増と重なっても外しにくい
      // ただし、急増がリーチ（リーチ／立直／きた）で始まっているときだけ。普通は「あーー」「チョニー」が先に来るので急増の立ち上がりのままにする
      if (on) { const riichi = sortedPosts.filter((x) => x.t >= on - 5e3 && x.t < on + 15e3 && /リーチ|立直|追っかけ/.test(x.p.text)).length; const rw = riichi >= 3 && resultWordAt(on, on + 40e3, k.split('|')[0]); if (rw) at = rw - 2e3; }
      if (at < lo) at = lo;
    }
    lastRes[tg] = at;
    if (!isDraw(xs) && !fixed) { const y = xs.find((x) => /yaginuma/.test(x.c.url || '')); if (y && y.tw - at > 0 && y.tw - at < 300e3) yDelays.push(y.tw - at); }
    // 爆発の終わり：結果の30秒後から、レスの勢いが落ち着くまで（最長4分）
    let until = at + 60e3; for (let i = Math.floor((at + 30e3 - t0) / BIN); i < nb && t0 + i * BIN < at + 240e3; i++) { until = t0 + i * BIN; if (s30[i] < Math.max(base * 1.2, thr * 0.5)) break; }
    for (const x of xs) x.s.until = isDraw(xs) ? at + 60e3 : Math.max(until, at + 100e3);
    // 結果を伝える実況・公式の動画は、柳沼さんのカードの後に（2026-12-17 Muse「実況動画がカード直前でネタバレ」）
    for (const x of xs) { if (!(x.c.scene && x.c.scene.at)) x.s.at = at + (/yaginuma/.test(x.c.url || '') ? 0 : 3e3); const by = x.c.by || (x.c.url || '').split('/')[3]; (delays[by] = delays[by] || []).push(x.tw - at); }
  }
  const med = (v) => { const w = [...v].sort((p, q) => p - q); return w[Math.floor(w.length / 2)]; };
  for (const x of cs) {
    const s = x.s; if (s.at) continue;
    const by = x.c.by || (x.c.url || '').split('/')[3];
    const d = delays[by] ? Math.min(600e3, Math.max(30e3, med(delays[by]))) : (x.c.video ? 120e3 : 60e3);
    s.at = s._nt || (s.kind === 'play' ? x.tw - d : x.tw);
  }
  // 結果のツイートより後に出た「途中」の切り抜きは、結果の場面の振り返り（リプレイ）。結果の画像より後ろに置く
  const resTw = new Map(); for (const [k, xs] of groups) resTw.set(k, { tw: Math.min(...xs.map((x) => x.tw)), at: xs[0].s.at });
  for (const x of cs) { const s = x.s; if (s.kind !== 'play' || !s.tb || !s.h || (x.c.scene && x.c.scene.at)) continue; const r = resTw.get(`${s.tb}|${s.g || 1}|${s.h}`); if (r && x.tw >= r.at && s.at <= r.at) { s.at = r.at + 5e3; s.replay = true; } }
  return { cs, nameTable, tableOfText, yDelays };
}

// 3. レスを振り分けて HTML を組む
export function mleagueBody(a, ordered, { clipHtml, resHtml, esc }) {
  const { cs, nameTable, tableOfText, yDelays: yDelaysOut } = scenes(a, ordered);
  // 局の一覧（卓・試合ごと）
  const games = new Map(); // key 卓+試合 → { tb, g, hands: Map(h → {h, imgs:[], res}) , pre:[], post:[] }
  const gkey = (tb, g) => `${tb}|${g}`;
  const G = (tb, g) => { const k = gkey(tb, g); if (!games.has(k)) games.set(k, { tb, g, hands: new Map(), between: [] }); return games.get(k); };
  const pre = [], post = [], loose = [], pend = [], side = [];
  const seenImg = new Set();
  const firstHandAt = Math.min(...cs.filter((x) => x.s.h && x.s.tb && (x.s.kind === 'play' || x.s.kind === 'result')).map((x) => x.s.at));
  for (const x of cs) {
    { const u = (x.c.img || [])[0] || x.c.url; if (seenImg.has(u)) continue; seenImg.add(u);
      // 同じ局の同じ結果を伝えるファンの静止画（注記が同じ）は1枚だけ（Muse「同一画像5回」）。動画は残す
      const nb2 = (x.c.note || '').replace(/^\d\d:\d\d｜/, ''); if (x.s.kind === 'result' && !/yaginuma/.test(x.c.url || '') && seenImg.has('N' + nb2)) continue; seenImg.add('N' + nb2); }
    const s = x.s; const img = { c: x.c, at: s.at, until: s.until, kind: s.kind, ps: [], w: who((x.c.note || '') + ' ' + (x.c.cap || '')) };
    if ((s.kind === 'pre' || s.kind === 'post') && s.at < firstHandAt - 60e3) { pre.push(img); continue; }
    if (s.kind === 'pre' && !(s.tb ? [...games.values()].some((v) => v.tb === s.tb && v.hands.size) : games.size && [...games.values()].some((v) => v.hands.size) && s.g >= 2)) { pre.push(img); continue; }
    if (s.kind === 'pre' || s.kind === 'post') {
      if (s.tb) { const gg = s.kind === 'pre' ? Math.max(1, (s.g || 2) - 1) : (s.g || 1); G(s.tb, gg).between.push(img); } else if (s.g >= 2) pend.push([img, s.g]); else post.push(img);
      continue;
    }
    if (s.kind === 'side' || !s.tb || !s.h) { loose.push(img); continue; }
    const gm = G(s.tb, s.g || 1); if (!gm.hands.has(s.h)) gm.hands.set(s.h, { h: s.h, imgs: [], res: null, lead: [] });
    const hd = gm.hands.get(s.h); hd.imgs.push(img); img.hd = hd; if (s.kind === 'result' && (!hd.res || (/yaginuma/.test(img.c.url || '') && !/yaginuma/.test(hd.res.c.url || '')))) hd.res = img; // 局の結果は柳沼さんのカードを優先（チーム投稿で点数が消えた。2026-12-19 Muse）
  }
  for (const [img, g] of pend) { const v = [...games.values()].find((w) => w.g === g && w.hands.size); if (v) G(v.tb, g - 1).between.push(img); else post.push(img); }
  // 局番号順に並べ、局の始まり・終わりの時刻を決める（始まり＝前の局の結果、終わり＝この局の結果）
  for (const gm of games.values()) {
    gm.list = [...gm.hands.values()].sort((x, y) => KI(x.h) - KI(y.h));
    let prev = 0;
    for (const hd of gm.list) { hd.start = prev; hd.end = hd.res ? hd.res.at : Math.max(...hd.imgs.map((i) => i.at)); prev = hd.end; }
    gm.start = gm.list.length ? Math.min(...gm.list[0].imgs.map((i) => i.at), (gm.list[0].res ? gm.list[0].res.at : Infinity) - 8 * 60e3) : 0;
    if (gm.list[0]) gm.list[0].start = gm.start;
    gm.end = prev;
    gm.list.forEach((hd, i) => { const nx = gm.list.slice(i + 1).find((h) => h.res); if (hd.res && nx && hd.res.until > nx.res.at) hd.res.until = nx.res.at; });
  }
  const focusName = Object.keys(nameTable).find((n) => (a.title + (a.tags || []).join(' ')).includes(n) || (a.title).includes(n.slice(0, 2)));
  const tcount = {}; for (const v of games.values()) tcount[v.tb] = (tcount[v.tb] || 0) + v.list.reduce((s, h) => s + h.imgs.length, 0);
  const focus = a.focusTb || (focusName && nameTable[focusName]) || Object.keys(tcount).sort((x, y) => tcount[y] - tcount[x])[0] || '';
  // 局の印がない「対局中」の画像：卓が分かればその卓の進行中の局へ、分からなければレスの急増が近い卓へ
  const handAt = (gm, t) => gm.list.find((hd) => t > hd.start && t <= hd.end + 5e3);
  const gamesOf = (tb) => [...games.values()].filter((v) => v.tb === tb);
  const gameAt = (tb, t) => gamesOf(tb).find((v) => t >= v.start && t <= v.end + 20 * 60e3 && (!v.list.length || t <= v.end + 90e3 || !gamesOf(tb).some((w) => w.g === v.g + 1 && t >= w.start)));
  for (const img of loose) {
    if (img.kind === 'side') { post.push(img); continue; }
    let tb = img.c.scene?.tb || tableOfText((img.c.note || '') + ' ' + (img.c.cap || '')) || '';
    // 卓の書いていない結果（「1G 南1-1 3人聴牌で流局」など）は、同じ局名の結果が近い時刻にある卓へ
    const hn = img.c.scene?.h || (() => { const m = (img.c.note || '').match(/(\d)G\s*([東南])(\d)(?:-(\d+))?/); return m ? handName(m[2], m[3], m[4]) : ''; })();
    if (!tb && hn) { const v = [...games.values()].find((w) => w.hands.has(hn) && w.hands.get(hn).res && Math.abs(w.hands.get(hn).res.at - img.at) < 300e3); if (v) { v.hands.get(hn).imgs.push(img); img.hd = v.hands.get(hn); continue; } }
    const tbs = tb ? [tb] : [...new Set([...games.values()].map((v) => v.tb))].sort((x, y) => (y === focus) - (x === focus)).slice(0, 1).concat([...new Set([...games.values()].map((v) => v.tb))]);
    let bestH = null;
    for (const t2 of tbs) { const gm = gameAt(t2, img.at); const hd = gm && handAt(gm, img.at); if (hd) { bestH = hd; break; } }
    const put = !!bestH; if (bestH) { if (bestH.res && tweetTime(img.c) >= bestH.res.at && img.at <= bestH.res.at) img.at = bestH.res.at + 5e3; bestH.imgs.push(img); img.hd = bestH; }
    if (!put) post.push(img);
  }
  // 結果の直後（急増の波）：卓ごとの結果時刻
  const results = []; for (const v of games.values()) for (const hd of v.list) if (hd.res) results.push({ tb: v.tb, t: hd.res.at, u: hd.res.until || hd.res.at + 90e3 });
  const firstStart = Math.min(...[...games.values()].map((v) => v.start).filter(Boolean));
  const byNo = new Map();
  const replyN = new Map(); for (const p of ordered) for (const m of p.text.matchAll(/>>(\d+)/g)) { const k = +m[1] + (p.part || 0) * 10000; replyN.set(k, (replyN.get(k) || 0) + 1); }
  // 4. レス → 卓
  const tableOf = (p, t) => {
    const ex = tableOfText(p.text); if (ex) return ex;
    const anc = (p.text.match(/^>>(\d+)/) || [])[1]; if (anc) { const q = byNo.get(+anc + (p.part || 0) * 10000); if (q && Math.abs(t - q.t) < 300e3) return q.tb; }
    // 直前90秒に結果が出た卓（結果への反応）
    const r = results.filter((r2) => t >= r2.t && t < r2.u).sort((x, y) => y.t - x.t)[0]; if (r) return r.tb;
    // 主役の卓の試合が終わったあとは、まだ続いているもう一方の卓の話（2026-12-17 Muse「終局に別卓・次試合の話が混ざる」）
    const fEnd = Math.max(0, ...gamesOf(focus).map((v) => v.end || 0));
    if (fEnd && t > fEnd + 300e3) { const ot = [...new Set([...games.values()].map((v) => v.tb))].find((x) => x !== focus && gameAt(x, t)); if (ot) return ot; }
    return focus;
  };
  const place = [];
  for (const p of ordered) {
    const t = postTime(p); const tb = tableOf(p, t); byNo.set(p.no, { t, tb });
    if (/^【[２2]卓同時開催】|^次スレ|^>>?1\s*乙/.test(p.text)) { side.push(p); continue; }
    if (t < firstStart) { place.push([p, 'pre']); continue; }
    const anc = (p.text.match(/^>>(\d+)/) || [])[1]; const parent = anc && byNo.get(+anc + (p.part || 0) * 10000);
    if (parent && parent.img && t - parent.t < 300e3) {
      const ph = parent.img.hd; const spoil = ph && ph.res && parent.img !== ph.res && t >= ph.res.at; // 結果の後の返信は、結果の前の画像に戻さない
      if (!spoil) { parent.img.ps.push(p); byNo.get(p.no).img = parent.img; continue; }
    }
    if (parent && parent.hd && t - parent.t < 120e3 && !(parent.hd.res && t >= parent.hd.res.at)) { parent.hd.lead.push(p); byNo.get(p.no).hd = parent.hd; continue; }
    const gm = gameAt(tb, t) || gameAt(tb === '白卓' ? '黒卓' : '白卓', t);
    if (!gm) { place.push([p, 'post']); continue; }
    // 結果の反応（結果から90秒）はその局の結果画像へ
    let hd = [...gm.list].reverse().find((h) => h.res && t >= h.res.at && t < (h.res.until || h.res.at + 90e3));
    let img;
    if (hd) img = hd.res;
    else {
      hd = handAt(gm, t);
      if (!hd) { // 試合の終わり〜次の試合の間
        const imgs = gm.between.filter((i) => i.at <= t); img = imgs[imgs.length - 1] || gm.between[0];
        if (!img) { place.push([p, 'post']); continue; }
      } else {
        const cand = hd.imgs.filter((i) => i.kind !== 'result' && i.at <= t).sort((x, y) => x.at - y.at);
        const pw = who(p.text); const nm = pw.length && cand.filter((i) => i.w.some((n) => pw.includes(n)) && t - i.at < 180e3);
        img = (nm && nm.length ? nm[nm.length - 1] : cand[cand.length - 1]);
        if (!img && hd.res && t >= hd.res.at) img = hd.res;
        if (!img) { hd.lead.push(p); byNo.get(p.no).hd = hd; continue; } // この局の最初の画像より前＝結果を待つ実況（見出しのすぐ下、画像の前）
      }
    }
    img.ps.push(p); byNo.get(p.no).img = img;
  }
  for (const [p, w] of place) (w === 'pre' ? (pre[pre.length - 1] || post[0]) : (post.filter((i) => i.at <= postTime(p)).pop() || post[0] || pre[pre.length - 1]))?.ps.push(p);
  const byT = (x, y) => x.at - y.at;
  // レスの付かない画像が3枚以上続くところは横スワイプの帯にまとめる（Muse 2026-12-16「試合前24枚は多すぎる」）
  const imgsHtml = (imgs) => { const out = []; let run = []; const flush = () => { if (run.length >= 3) out.push(`<div class="clip-strip-w"><p class="clip-strip-h">${run.length}枚　横にスワイプ ▶</p><div class="clip-strip">${run.map((i) => cH(i)).join('')}</div></div>`); else out.push(...run.map((i) => cH(i))); run = []; };
    for (const i of imgs.sort(byT)) { if (!i.ps.length) { run.push(i); continue; } flush(); out.push(cH(i) + i.ps.sort((x, y) => postTime(x) - postTime(y)).map(resHtml).join('\n')); }
    flush(); return out.join(''); };
  const nps = (imgs) => imgs.reduce((s, i) => s + i.ps.length, 0);
  const scoreOf = (tb, g, h) => (a.handScores || {})[`${tb}${g > 1 ? ` 第${g}試合` : ''} ${h}`] || (a.handScores || {})[`${tb} ${h}`];
  let secN = 0;
  // 点数推移（Muse 2026-12-16「その局の開始時点までの推移だけを小さく。未来は描かない。全体は終局の後」）
  const COLORS = ['#D7263D', '#1B6FD8', '#0E8A3E', '#C77700'];
  const cH = (i) => clipHtml(i.gain ? { ...i.c, note: (i.c.note || '') + `　${i.gain}` } : i.c, i.kind);
  const parseSc = (str) => (str || '').split(/\s+/).map((x) => { const m = x.match(/^(.+?)(-?[\d,]+)$/); return m ? [m[1], +m[2].replace(/,/g, '')] : null; }).filter(Boolean);
  // 結果カードの一言に点数の動きを足す（Muse「事実ラベル」：多井→岡田 12,900）
  { const keys = Object.keys(a.handScores || {});
    for (const v of games.values()) for (const hd of v.list) { if (!hd.res) continue; const k = `${v.tb} ${hd.h}`; const i = keys.indexOf(k); if (i < 0 || i + 1 >= keys.length) continue;
      const now = parseSc(a.handScores[k]), nx = parseSc(a.handScores[keys[i + 1]]); const ws = who(hd.res.c.note || ''); const win = (hd.res.c.note || '').match(/([一-龥ぁ-んァ-ヶ]{1,4}?)が/);
      const wW = win ? who(win[1]) : []; const wn = win && now.find(([n]) => n.includes(win[1]) || win[1].includes(n) || who(n).some((x) => wW.includes(x))); if (!wn) continue; const nv = nx.find(([n]) => n === wn[0]); if (!nv) continue; const d = nv[1] - wn[1]; if (d > 0) hd.res.gain = `${wn[0]} +${d.toLocaleString('en-US')}`; } }
  const spark = (key, big) => {
    const keys = Object.keys(a.handScores || {}); const idx = keys.indexOf(key); if (idx < 1) return '';
    const hist = keys.slice(0, idx + 1).map((k) => parseSc(a.handScores[k])); const names = hist[0].map((x) => x[0]);
    const W = big ? 320 : 120, H = big ? 120 : 30, all = hist.flat().map((x) => x[1]); const mn = Math.min(...all, 0), mx = Math.max(...all);
    const X = (i) => (i / Math.max(1, hist.length - 1)) * (W - 4) + 2, Y = (v) => H - 2 - ((v - mn) / Math.max(1, mx - mn)) * (H - 4);
    const lines = names.map((n, j) => `<polyline fill="none" stroke="${COLORS[j]}" stroke-width="${big ? 2.5 : 1.6}" points="${hist.map((h, i) => `${X(i).toFixed(1)},${Y((h.find((x) => x[0] === n) || [0, 0])[1]).toFixed(1)}`).join(' ')}"/>`).join('');
    return `<svg class="sc-spark${big ? ' big' : ''}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="点数の推移">${lines}</svg>`;
  };
  const sec = (title, ctx, imgs, cls = '', lead = [], sc = '', id = '', spk = '') => imgs.length || lead.length ? `<section class="kyoku${cls}"${id ? ` id="${id}"` : ''}><h3 class="kyoku-h">${esc(title)}${ctx ? `<em class="ctx">${esc(ctx)}</em>` : `<span>${imgs.length}枚・${nps(imgs) + lead.length}レス</span>`}</h3>${sc ? `<p class="kyoku-sc">${parseSc(sc).map(([n, v], j) => `<b style="border-color:${COLORS[j]}"><i style="background:${COLORS[j]}"></i>${esc(n)} ${v.toLocaleString('en-US')}</b>`).join('')}${spk}</p>` : ''}${lead.sort((x, y) => postTime(x) - postTime(y)).map(resHtml).join('\n')}${imgsHtml(imgs)}</section>` : '';
  const ctxOf = (tb, g, h) => (a.handCtx || {})[`${tb}${g > 1 ? ` 第${g}試合` : ''} ${h}`] || (a.handCtx || {})[`${tb} ${h}`];
  const realGames = (tb) => gamesOf(tb).filter((v) => v.list.length);
  const tables = [...new Set([...games.values()].filter((v) => v.list.length).map((v) => v.tb))].sort((x, y) => (y === focus) - (x === focus));
  // 試合前：主役の卓の最初の局の10分前より古いレスは「その前のスレ」として資料編へ（運営者・Muse 2026-12-16「冒頭が別試合」）
  const fStart = Math.min(...realGames(focus).map((v) => v.start).filter(Boolean));
  // 主役の試合の4人（結果画像の注記から）。それ以外の選手の話は前の試合・別卓のレス
  const fPlayers = new Set(realGames(focus).flatMap((v) => v.list.flatMap((h) => h.imgs.filter((i) => i.kind === 'result').flatMap((i) => who(i.c.note || '')))));
  const otherTalk = (p) => { const ws = who(p.text); return ws.length && ws.every((n) => !fPlayers.has(n)); };
  const old = []; for (const i of pre) { const keep = []; for (const p of i.ps) (postTime(p) < fStart - 5 * 60e3 || otherTalk(p) ? old : keep).push(p); i.ps = keep; }
  { const h0 = realGames(focus).sort((x, y) => x.g - y.g)[0]?.list[0]; if (h0) { const firstImg = Math.min(...h0.imgs.map((i) => i.at)); const keep = []; for (const p of h0.lead) (postTime(p) < firstImg && otherTalk(p) ? old : keep).push(p); h0.lead = keep; } }
  const tableHtml = (tb, nav) => {
    let h = '';
    const rg = realGames(tb); const multi = rg.length > 1;
    const items = [];
    for (const gm of rg.sort((x, y) => x.g - y.g)) {
      const gl = multi ? `第${gm.g}試合 ` : '';
      let carry = [], carryLead = [], from = '';
      for (const hd of gm.list) {
        const n = nps(hd.imgs) + hd.lead.length;
        // レスの少ない局（5件未満）は次の局とまとめる（Muse「薄い局を短く畳んで山場に紙面を寄せる」）。結果カードと少ないレスはそのまま残る
        if (n < 5 && hd !== gm.list[gm.list.length - 1]) { carry.push(...hd.imgs); carryLead.push(...hd.lead); from = from || hd.h; continue; }
        const id = `k${++secN}`; items.push([gl + hd.h, id]);
        h += sec(gl + (from ? `${from}〜${hd.h}` : hd.h), ctxOf(tb, gm.g, from || hd.h), carry.concat(hd.imgs), '', carryLead.concat(hd.lead), scoreOf(tb, gm.g, from || hd.h), id, spark(`${tb}${multi && gm.g > 1 ? ` 第${gm.g}試合` : ''} ${from || hd.h}`)); carry = []; carryLead = []; from = '';
      }
      const eg = gamesOf(tb).filter((v) => v.g === gm.g || (!v.list.length && v.g === gm.g + 1));
      h += sec(`${gl}終局`, ctxOf(tb, gm.g, '終局'), eg.flatMap((v) => v.between), ' end', [], scoreOf(tb, gm.g, '終局'), '', spark(`${tb} 終局`, true));
      // 振り返り（Muse「回想編」の代わり）：各局でいちばん盛り上がったレスを1件ずつ、局名を付けて再掲
      if (nav) { const SW = { xl: 5, red: 4, orange: 3, blue: 2, green: 2, purple: 2, bold: 1 }; const usedTxt = new Set(); const rows = gm.list.filter((hd) => hd.res).map((hd) => {
          // Museの条件：結果の瞬間から60秒以内・群衆が拾った言葉（返信・同じ言い回しの連鎖）・短さと固有名。強調の強さは使わない
          const rs = hd.imgs.filter((i) => i.kind === 'result'); const y = rs.find((i) => /yaginuma/.test(i.c.url || '')) || hd.res; const ws = who(y.c.note || '');
          let pool = rs.flatMap((i) => i.ps).filter((p) => postTime(p) - hd.res.at < 120e3 && postTime(p) >= hd.res.at).sort((x, z) => postTime(x) - postTime(z));
          { const cut = pool.findIndex((p) => postTime(p) - hd.res.at > 30e3 && /配牌|次の局|親番|東\d|南\d/.test(p.text)); if (cut > 0) pool = pool.slice(0, cut); } // 次の局の話が出たら打ち切る
          const ALIAS_ONLY = (t) => t.replace(/萩原|ハギー|ハギ|多井|チョニ[ーキ]?|たかはる|太|渡辺|岡田|おかぴ|尻|本田|ホギー|浅見|白鳥|🦢|鈴木|大介|ハキー?/g, '').length <= 1;
          const allText = ordered.map((p) => p.text).join('\n'); const genericSeen = (c) => (allText.split(c).length - 1) > 6; // 試合全体で何度も出る言い回しは固有でない
          const core = (t) => t.replace(/[ｗwＷW笑！!？?。、…ー〜～\s]+/g, '').slice(0, 4);
          const sc = (p) => { const c = core(p.text.replace(/萩原|ハギー|ハギ|多井|チョニ[ーキ]?|たかはる|太|渡辺|岡田|おかぴ|尻|本田|ホギー|浅見|白鳥|🦢|鈴木|大介|ハキー?/g, '')); const rep = c.length >= 2 ? pool.filter((q) => q !== p && q.text.includes(c)).length : 0; const replies = replyN.get(p.no) || 0;
            const bare = p.text.replace(/[ｗwＷW笑！!？?。、…ー〜～\s]+/g, ''); const cheer = who(bare).length && ALIAS_ONLY(bare); // 名前＋歓声だけのレスは落とす（Muse「その局固有の言葉を」）
            const uniq = (core(p.text).length >= 3 && !genericSeen(core(p.text))) ? 2 : 0;
            const laugh = Math.min(8, (p.text.match(/[ｗwＷW草]/g) || []).length) / 2 + Math.min(6, (p.text.match(/[!！ーあぁおぉ━]/g) || []).length) / 2; // 長く伸びた笑い・叫び（Muse）
            const generic = /^(.{0,6})(きた|キタ|ｷﾀ)[ー〜ぁあ]*[!！]*$/.test(p.text.replace(/[ｗw]+$/, '')) ? 3 : 0; // 「〇〇きたー」だけの第一声は汎用
            const neg = /下手|ヘタ|ウンコ|うんこ|クソ|カス|ゴミ|雑魚|ザコ|ざこ|死ね|やめろ|引退/.test(p.text) && who(p.text).some((n) => ws.slice(0, 1).includes(n)) ? 8 : 0; // 和了者への否定は選ばない
            return replies * 3 + rep * 1.5 + uniq + laugh + (who(p.text).some((n) => ws.includes(n)) ? 1 : 0) - (cheer ? 3 : 0) - generic - neg - (bare.length < 4 ? 2 : 0) - Math.max(0, p.text.length - 30) / 5; };
          const cand = pool.filter((p) => !/^>>|https?:|\d+(\.\d+)?%|\d+位|乳|エロ|抱|美脚|スケベ|イケメン|ブス|ビジュ|顔/.test(p.text) && p.text.length <= 40 && !(who(p.text).length && !who(p.text).some((n) => fPlayers.has(n))));
          cand.sort((x, z) => sc(z) - sc(x));
          // 手で選んだレス（Museのレビューで決めた正解。a.recapPick = {局: レス番号}）を優先
          const pk = (a.recapPick || {})[hd.h]; if (pk) { const hit = ordered.filter((p) => (p.dno ?? p.no) === pk).sort((x, z) => Math.abs(postTime(x) - hd.res.at) - Math.abs(postTime(z) - hd.res.at))[0]; if (hit) cand.unshift(hit); }
          // 試合全体で同じ文は1回まで（Muse「南1-4と南4が同じ文」）
          while (cand.length && usedTxt.has(cand[0].text)) cand.shift(); if (cand[0]) usedTxt.add(cand[0].text);
          return cand[0] ? [hd.h + '　' + (y.c.note || '').replace(/^\d\d:\d\d｜(白卓|黒卓)?\s*[東南]\d局(\d+本場)?\s*/, '').replace(/（.*$/, ''), cand[0]] : null; }).filter(Boolean);
        if (rows.length >= 4) h += `<section class="kyoku end recap"><h3 class="kyoku-h">振り返り<span>各局のいちばん沸いたレス（再掲）</span></h3>${rows.map(([hn, p]) => `<p class="recap-h">${esc(hn)}</p>` + resHtml(p).replace(/ id="r\d+"/, '')).join('')}</section>`; }
    }
    // 局へ飛ぶ目次（オーラスへ）
    const navHtml = nav && items.length > 4 ? `<nav class="kyoku-nav">${items.map(([t, id], i) => `<a href="#${id}"${i === items.length - 1 ? ' class="last"' : ''}>${esc(i === items.length - 1 ? 'オーラスへ' : t.replace(/局(\d+)本場/, '-$1').replace('局', ''))}</a>`).join('')}</nav>` : '';
    return nav ? [navHtml, h] : h;
  };
  const [navTop, focusHtml] = tableHtml(focus, true);
  // 試合前は主役の卓の対局者紹介を中心に4枚まで（Muse「冒頭が画像だけ」）。他は資料編へ
  const preKeep = [], preMore = [];
  for (const i of pre.sort(byT)) { const tb2 = i.c.scene?.tb || tableOfText((i.c.note || '') + ' ' + (i.c.cap || '')); const want = (tb2 === focus || (!tb2 && /対局者|開始/.test(i.c.note || ''))) && preKeep.length < 4; (want || i.ps.length ? preKeep : preMore).push(i); }
  let html = navTop + sec('試合前', (a.handCtx || {})['試合前'], preKeep);
  html += `<h2 class="taku-h">${esc(focus)}</h2>` + focusHtml;
  for (const v of [...games.values()].filter((v) => !v.list.length && !tables.includes(v.tb))) post.push(...v.between);
  html += sec('試合後', (a.handCtx || {})['試合後'], post, ' end');
  const restN = [...games.values()].filter((v) => v.tb !== focus).reduce((n2, v) => n2 + v.list.reduce((m2, h2) => m2 + h2.lead.length + nps(h2.imgs), 0) + nps(v.between), 0) + old.length + side.length;
  html += `<p class="honpen-end">本編はここまで。ここから下は資料編（同じ時間の別の卓・試合前の画像・前の試合のスレ／約${restN}レス）</p>`;
  for (const tb of tables.filter((t) => t !== focus)) html += `<h2 class="taku-h side">資料編：その頃の${esc(tb)}</h2>` + tableHtml(tb, false);
  html += sec('資料編：試合前の画像', '', preMore, ' end');
  // 卓がつかめない無関係の画像（他の卓だけの試合）
  if (old.length || side.length) html += `<section class="kyoku end"><h3 class="kyoku-h">資料編：試合が始まる前のスレ<span>${old.length + side.length}レス</span></h3>${old.concat(side).sort((x, y) => postTime(x) - postTime(y)).map(resHtml).join('\n')}</section>`;
  // 自信度の低い局（Museとの壁打ち 2026-12-16）。MLCHECK=1 node scripts/build.mjs で一覧を出し、当たった局だけ目で確かめる
  if (process.env.MLCHECK) {
    if (yDelaysOut.length) { const d = [...yDelaysOut].sort((x, y) => x - y); console.error(`速報の遅れ ${a.slug}：中央値${Math.round(d[Math.floor(d.length / 2)] / 1000)}秒（${d.length}局）${d[Math.floor(d.length / 2)] > 90e3 ? ' ※いつもより遅い。瞬間の推定がずれている可能性' : ''}`); }
    const RWX = /ロン(?!しろ|して|せ|牌|待)|ツモ(?![れっ切ら])|あがっ|アガっ|上がっ|放銃|振り込/;
    for (const gm of realGames(focus)) {
      const per = gm.list.filter((h) => h.res && !/流局/.test(h.res.c.note || '')).map((h) => h.res.ps.filter((p) => postTime(p) - h.res.at < 60e3).length).sort((x, y) => x - y); const medN = per[Math.floor(per.length / 2)] || 0;
      for (const hd of gm.list) {
        if (!hd.res) { console.error(`要確認 ${a.slug} ${gm.tb} ${hd.h}：結果カードがない（速報が取れていない）`); continue; } const flags = []; const draw = /流局/.test(hd.res.c.note || '');
        const names = who(hd.res.c.note || ''); const after = hd.res.ps.filter((p) => postTime(p) - hd.res.at < 30e3);
        if (!draw && names.length && !after.some((p) => who(p.text).some((n) => names.includes(n)))) flags.push('カード直後30秒に和了者・放銃者の名前なし');
        if (!draw && hd.res.ps.filter((p) => postTime(p) - hd.res.at < 60e3).length < medN / 3) flags.push('爆発が小さい（中央値の1/3未満）');
        const before = [...hd.lead, ...hd.imgs.filter((i) => i !== hd.res && i.at < hd.res.at).flatMap((i) => i.ps)].filter((p) => hd.res.at - postTime(p) < 20e3 && RWX.test(p.text));
        if (!draw && before.length >= 2) flags.push(`カード直前20秒に結果語${before.length}件（カードが遅い疑い）`);
        const all = [...hd.lead, ...hd.imgs.flatMap((i) => i.ps)].filter((p) => !/^>>/.test(p.text)).map(postTime); if (all.some((t) => t > (hd.res.until || hd.res.at + 90e3) + 60e3)) flags.push('局の区間外のレスあり');
        if (flags.length) console.error(`要確認 ${a.slug} ${gm.tb} ${hd.h}：${flags.join('／')}`);
      }
    }
  }
  if (process.env.DEBUG_KY) for (const v of games.values()) console.error(v.tb, v.g, v.list.map((h) => `${h.h}[${hhmm(h.start)}-${hhmm(h.end)}] ${h.imgs.length}枚 前${h.lead.length} ` + h.imgs.sort(byT).map((i) => `${i.kind[0]}${i.ps.length}`).join(',')).join('\n  '), '\n  終局', nps(v.between));
  return html;
}
