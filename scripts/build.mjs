// content/articles/*.json から静的サイトを public/ に生成する
// type: "thread"（5chまとめ） / "original"（オリジナル記事）
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import fsSync from 'node:fs';
const CSSV = createHash('md5').update(await fs.readFile('public/assets/matome.css')).digest('hex').slice(0, 8);
import path from 'node:path';
import { mleagueBody } from './mleague_layout.mjs';

const SITE = JSON.parse(await fs.readFile('config/site.json', 'utf8'));
const CATS = SITE.categories;
const OUT = 'public';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cat = (id) => CATS.find((c) => c.id === id);
let APPROVED = new Set();
// 5ch では「ttps://」と h を抜いて貼る人が多いので、h を補って扱う
const fixUrl = (u) => (u.startsWith('ttp') ? 'h' + u : u.startsWith('://') ? 'https' + u : u); // 「://pbs…」と頭を欠いた書き方も画像として扱う（2026-12-17）
// 動画（2026-12-14 運営者の指示：キニ速のように記事内で再生）。画像と同じく確認済み（approvedImages）のものだけプレーヤーにする
const IS_VID = /\.mp4(\?.*)?$/i;
const YT = (u) => (u.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
const IS_IMG = /\.(jpe?g|png|gif|webp)(:(orig|large|medium|small))?(\?.*)?$/i;
// 画像は自前の保存先（R2、config/site.json の imgBase）から出す。まだ保存されていない・読めないときは元のURL、それもだめなら隠す
const imgUrl = (u) => { if (!SITE.imgBase || u.startsWith('/')) return u; const ext = (u.match(/\.(jpe?g|png|gif|webp)/i) || ['.jpg'])[0].toLowerCase(); return `${SITE.imgBase}/${createHash('sha1').update(u).digest('hex')}${ext}`; };
const GONE_ERR = `onerror="if(this.dataset.o&&this.src!==this.dataset.o){this.src=this.dataset.o}else{var a=this.closest('a');if(a)a.remove()}"`; // 読めない画像は枠ごと消す（ランキング・タイル）
const IMG_ERR = `onerror="if(this.dataset.o&&this.src!==this.dataset.o){this.src=this.dataset.o}else{this.parentNode.classList.add('broken')}"`;
const ALT_CTX = { v: '' };
const linkify = (s) => esc(s)
  .replace(/(?:h?ttps?|(?<![\w.:/])):\/\/(?:(?!h?ttps?:\/\/)[^\s<])+/g, (raw) => { const u = fixUrl(raw); return IS_IMG.test(u) && (APPROVED.has(u) || APPROVED.has(raw))
    ? `<a class="img" href="${imgUrl(u)}" target="_blank" rel="noopener ugc"><img src="${imgUrl(u)}" data-o="${u}" alt="${esc(ALT_CTX.v)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${IMG_ERR}></a>`
    : IS_VID.test(u) && (APPROVED.has(u) || APPROVED.has(raw)) ? `<span class="vid"><video src="${u}" controls playsinline preload="metadata" referrerpolicy="no-referrer"></video><a class="vid-src" href="${u}" target="_blank" rel="noopener ugc">${raw}</a></span>`
    : YT(u) ? `<span class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${YT(u)}" title="YouTube" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></span>`
    : IS_IMG.test(u) ? `` : /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+/.test(u) ? `<blockquote class="twitter-tweet" data-lang="ja" data-dnt="true"><a href="${u.replace(/\?.*$/, '').replace('://x.com', '://twitter.com')}">${raw}</a></blockquote>` : `<a href="${u}" target="_blank" rel="noopener ugc">${raw}</a>`; })
  .replace(/&gt;&gt;(\d+)/g, '<a class="anc" href="#r$1">&gt;&gt;$1</a>')
  .replace(/\n/g, '<br>');
const jst = (iso) => { const d = new Date(iso); const t = new Date(d.getTime() + 9 * 3600e3); return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`; };
const num = (n) => Number(n).toLocaleString('ja-JP');
// 返信を相手のレスの直下に並べ替える（>>1 への返信はまとめない）
function threadOrder(posts) {
  const by = new Map(posts.map((p) => [p.no, p]));
  const children = new Map();
  const roots = [];
  for (const p of posts) {
    const anchors = (p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2)) + (p.part || 0) * 10000); // 次スレの続き（part）はその part の中の番号
    const parent = anchors.find((n) => n % 10000 !== 1 && n < p.no && by.has(n)) || (p.under && p.under !== p.no && by.has(p.under) ? p.under : undefined);
    if (parent) { if (!children.has(parent)) children.set(parent, []); children.get(parent).push(p); } else roots.push(p);
  }
  const out = [];
  // 画像への感想（react）は画像のすぐ下に先に集める（2026-12-15 運営者）
  for (const [k, list] of children) children.set(k, [...list.filter((c) => c.react), ...list.filter((c) => !c.react)]);
  const walk = (p, depth, parent) => { out.push({ ...p, depth, parent }); for (const c of children.get(p.no) || []) walk(c, depth + 1, p.no); };
  for (const r of roots) walk(r, 0);
  return out;
}


const files = (await fs.readdir('content/articles').catch(() => [])).filter((f) => f.endsWith('.json'));
// 公開時刻をずらす（2026-12-19 Muse 提案・運営者「全部やって」）。17:30 以降の記事だけが対象。
// 勢い3000以上はすぐ出す。他は15分おきに1本ずつ（遅らせるのは最大45分）。同じ人物（tags の先頭）は前の記事から3時間空ける。
// 時刻が来ていない記事は一覧・RSS・ページに出さない。release workflow が30分おきに作り直して順に出す。
const STAGGER_FROM = Date.parse('2026-12-19T17:30:00+09:00');
const jstIso = (t) => new Date(t + 9 * 3600e3).toISOString().replace(/\.\d+Z$/, '+09:00');
function stagger(list) {
  const lastBy = new Map();
  const note = (a, t) => { const k = (a.tags || [])[0]; if (k && t > (lastBy.get(k) || 0)) lastBy.set(k, t); };
  for (const a of list) if (Date.parse(a.publishedAt) < STAGGER_FROM) note(a, Date.parse(a.publishedAt));
  const neu = list.filter((a) => Date.parse(a.publishedAt) >= STAGGER_FROM).sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt) || (b.ikioi || 0) - (a.ikioi || 0));
  let slot = 0, hotSlot = 0;
  for (const a of neu) {
    const base = Date.parse(a.publishedAt), hot = (a.ikioi || 0) >= 3000;
    const k = (a.tags || [])[0], last = k && lastBy.get(k);
    // 勢いの高い記事もすぐ出すが、同じ時刻に重ならないよう5分ずつ空ける（2026-12-19 Muse：RSSに同時刻の束が残っていた）
    let rel = hot ? Math.max(base, hotSlot) : Math.min(Math.max(base, slot), base + 45 * 60e3); // 溜まりすぎないよう最大45分
    if (hot) hotSlot = rel + 5 * 60e3;
    if (last && rel < last + 3 * 3600e3) rel = last + 3 * 3600e3; // 同じ人物：枠は使わない
    else slot = Math.max(slot, rel + 15 * 60e3);
    note(a, rel);
    if (rel !== base) a.publishedAt = jstIso(rel);
  }
  return list;
}
const NOW = Date.now();
// publishedAt が無い記事は一覧に出ないまま消えていた（2026-12-20 見張り：12/19 19:33 以降の16本）。無ければ git に入った時刻、それも無ければ今を使う
const { execFileSync } = await import('node:child_process');
const withPub = (a, f) => {
  if (a.publishedAt && !Number.isNaN(Date.parse(a.publishedAt))) return a;
  let t = 0; try { t = Number(String(execFileSync('git', ['log', '--diff-filter=A', '--format=%ct', '--', path.join('content/articles', f)])).trim().split('\n').pop()) * 1000; } catch {}
  a.publishedAt = jstIso(t || NOW); console.warn(`publishedAt が無い記事: ${f} → ${a.publishedAt}`); return a;
};
const arts = stagger(await Promise.all(files.map(async (f) => withPub(JSON.parse(await fs.readFile(path.join('content/articles', f), 'utf8')), f))))
  .filter((a) => Date.parse(a.publishedAt) <= NOW)
  .sort((a, b) => (b.updatedAt || b.publishedAt).localeCompare(a.updatedAt || a.publishedAt)); // 次スレの続きを追記した記事は上に上がる（機能7）
const threads = arts.filter((a) => a.type === 'thread');
// 取り下げた記事のページを残さない（content/articles に無い public/a/◯◯ を消す）
{ const keep = new Set(arts.map((a) => a.slug));
  for (const d of await fs.readdir(path.join(OUT, 'a')).catch(() => [])) if (!keep.has(d)) await fs.rm(path.join(OUT, 'a', d), { recursive: true, force: true }); }
let views = {};
try { const pj = JSON.parse(await fs.readFile('config/popular.json', 'utf8')); views = pj.day || {}; } catch {} // アクセスランキングは過去24時間（2026-12-17 運営者「日次単位に」）
const hasViews = Object.keys(views).length > 0;
const hot = [...threads].sort((a, b) => hasViews ? (views[`/a/${b.slug}/`] || 0) - (views[`/a/${a.slug}/`] || 0) : (b.ikioi || 0) - (a.ikioi || 0)).slice(0, 10);

// 勢いメーター：1日あたりのレス数を5段階で表す
const heatLevel = (n) => (n >= 3000 ? 5 : n >= 1000 ? 4 : n >= 300 ? 3 : n >= 50 ? 2 : 1);
const heat = (a) => a.type === 'thread'
  ? `<span class="heat h${heatLevel(a.ikioi || 0)}" title="1日あたりのレス数"><b>${num(a.ikioi || 0)}</b><small>レス/日</small></span>`
  : `<span class="heat orig"><b>特集</b></span>`;
const tagUrl = (t) => `/t/${encodeURIComponent(t)}/`;
const tagLinks = (a) => (a.tags || []).length ? `<p class="tags">${a.tags.map((t) => `<a href="${tagUrl(t)}">#${esc(t)}</a>`).join('')}</p>` : '';
const chip = (c) => `<a class="chip" href="/c/${c.id}/" style="--c:${c.color}">${esc(c.label)}</a>`;

// 一覧のサムネ：記事の写真。写真がない・読み込めないときは、記事の話題を表す短い言葉のタイル（カテゴリ名は出さない）
// ニュースが元のスレ：>>1 の位置に、元記事の題名・要点・全文リンクを灰色の枠で出す
const markup = (txt, src) => { let h = esc(txt).replace(/\n/g, '<br>');
  for (const w of src.bold || []) if (w) h = h.split(esc(w)).join(`<b>${esc(w)}</b>`);
  for (const w of src.red || []) if (w) h = h.split(esc(w)).join(`<b class="sr">${esc(w)}</b>`);
  return h; };
const sourceBox = (a, p1) => !a.source ? '' : `<div class="res" id="r1"><div class="rh">1：<span class="nm">${esc(p1?.name || '名無し')}</span> ：${esc(p1?.date || '')}${p1?.id ? ` ID:${esc(p1.id)}` : ''}</div>
<div class="srcbox"><p class="st">${esc(a.source.title)}</p>${(a.source.images || []).filter((u) => APPROVED.has(u)).map((u) => `<p>${linkify(u)}</p>`).join('')}<p>${markup(a.source.text, a.source)}</p>${a.source.url ? `<p class="sl">全文はこちら<br><a href="${a.source.url}" target="_blank" rel="noopener">${esc(a.source.url)}</a></p>` : ''}</div></div>`;
const heroOf = (a) => {
  const ok = new Set(a.approvedImages || []);
  const posts = a.posts || [];
  const urlsOf = (p) => (p.text.match(/(?:h?ttps?|(?<![\w.:/])):\/\/[^\s"<>]+/g) || []).filter((u) => ok.has(u) || ok.has(fixUrl(u))).map(fixUrl).filter((u) => !IS_VID.test(u)); // 動画はサムネにできない（2026-12-20）
  let best = null, bestN = 0;
  for (const p of posts) {
    const us = urlsOf(p); if (!us.length) continue;
    const n = posts.filter((q) => q.react && (q.under === p.no || new RegExp('>>' + p.no + '(?!\\d)').test(q.text))).length;
    if (n > bestN) { bestN = n; best = us[0]; }
  }
  return best || a.thumb || (a.approvedImages || [])[0] || (a.clips || []).flatMap((c) => c.img || [])[0] || null;
};
const thumbWord = (a) => a.thumbText || (a.tags || [])[0] || a.title.replace(/【[^】]*】/g, '').split(/[、。「」！？!?→←\s　…]/).filter(Boolean)[0]?.slice(0, 10) || '';
// サムネ：代表画像が読めないとき（元画像の期限切れ・保存失敗）は、記事のほかの画像を順に試す（2026-12-17 運営者「サムネないよ」）
// 2026-12-20 運営者「吹き出しと集中線のサムネは二度とやらないで。ちゃんと適切な画像探してきて」→ 題名から作る SVG のサムネ（cardSvg）は使わない。
// 画像のない記事は、元記事の og:image・記事の話題の写真（review/thumbs.json の候補）を目で見て thumb に入れる。build はサムネの無い記事を一覧で警告する
const svgEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cardSvg = (a) => {
  const c = cat(a.cat) || { color: '#e0245e', name: '' }; const word = thumbWord(a) || 'レコ速';
  const quote = ((a.title.match(/「([^」]{2,16})」/) || [])[1]) || '';
  const tag = ((a.title.match(/【([^】]+)】/) || [])[1]) || c.name;
  const fs1 = Math.min(118, Math.floor(560 / Math.max(2, [...word].length)));
  const rays = Array.from({ length: 18 }, (_, i) => { const t1 = (i * 20) * Math.PI / 180, t2 = (i * 20 + 9) * Math.PI / 180; return `<path d="M300 250 L${300 + 700 * Math.cos(t1)} ${250 + 700 * Math.sin(t1)} L${300 + 700 * Math.cos(t2)} ${250 + 700 * Math.sin(t2)}Z" fill="#fff" opacity=".13"/>`; }).join('');
  const qfs = Math.min(44, Math.floor(480 / Math.max(4, [...quote].length + 2)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" width="600" height="450"><defs><radialGradient id="g" cx=".5" cy=".55" r=".75"><stop offset="0" stop-color="${c.color}" stop-opacity=".75"/><stop offset="1" stop-color="${c.color}"/></radialGradient></defs><rect width="600" height="450" fill="url(#g)"/>${rays}`
    + `<rect x="18" y="18" rx="10" width="${Math.min(560, 30 + ([...tag].length + 2) * 31)}" height="52" fill="#111"/><text x="38" y="55" font-family="'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif" font-weight="900" font-size="30" fill="#ffd400">【${svgEsc(tag)}】</text>`
    + `<text x="300" y="${quote ? 235 : 265}" text-anchor="middle" font-family="'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif" font-weight="900" font-size="${fs1}" fill="#fff" stroke="#111" stroke-width="10" paint-order="stroke" stroke-linejoin="round">${svgEsc(word)}</text>`
    + (quote ? `<rect x="40" y="300" rx="34" width="520" height="92" fill="#fff" stroke="#111" stroke-width="5"/><path d="M120 300 L100 270 L160 300Z" fill="#fff" stroke="#111" stroke-width="5"/><rect x="104" y="296" width="60" height="10" fill="#fff"/><text x="300" y="${346 + qfs / 3}" text-anchor="middle" font-family="'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif" font-weight="900" font-size="${qfs}" fill="#111">「${svgEsc(quote)}」</text>` : '')
    + `<text x="582" y="436" text-anchor="end" font-family="sans-serif" font-weight="700" font-size="18" fill="#fff" opacity=".8">レコ速</text></svg>`;
};
const CARD_DONE = new Set();
const cardOf = (a) => { const f = `/tc/${a.slug}.svg`; if (!CARD_DONE.has(a.slug)) { fsSync.mkdirSync('public/tc', { recursive: true }); fsSync.writeFileSync('public' + f, cardSvg(a)); CARD_DONE.add(a.slug); } return f; };
const thumbCands = (a) => { const h = heroOf(a); const list = [h, a.thumb, ...(a.approvedImages || []).filter((u) => IS_IMG.test(fixUrl(u))).map(fixUrl), ...(a.clips || []).flatMap((c) => c.img || [])].filter(Boolean); return [...new Set(list)].slice(0, 10); };
const THUMB_ERR = `onerror="var a=(this.dataset.alt||'').split('|').filter(Boolean);if(this.dataset.o&&this.src!==this.dataset.o){this.src=this.dataset.o}else if(a.length){var n=a.shift();this.dataset.alt=a.join('|');this.dataset.o=n.split('^')[1];this.src=n.split('^')[0]}else{this.parentNode.classList.add('th-word');this.remove()}"`;
const thumb = (a) => { const cs = thumbCands(a); const img = cs[0]; const c = cat(a.cat); const w = esc(thumbWord(a));
  const alt = cs.slice(1).map((u) => `${imgUrl(u)}^${u}`).join('|');
  return img ? `<span class="th" style="--c:${c.color}" data-w="${w}"><img src="${imgUrl(img)}" data-o="${img}" data-alt="${esc(alt)}" alt="" loading="lazy" referrerpolicy="no-referrer" ${THUMB_ERR}></span>`
    : `<span class="th th-word" style="--c:${c.color}" data-w="${w}"></span>`; };
// 広告枠：config/ads.json の html が空なら何も出さない
const GAL = ['ana', 'idol', 'athlete', 'seiyu'];
// ── エロ系の見せ方（2026-12-17 運営者が選んだ機能 9〜14・1。ops/FEATURES.md） ──
const URL_RX = /(?:h?ttps?|(?<![\w.:/])):\/\/[^\s"<>]+/g;
const ERX = /[エｴえ][ッｯっ]{2,}|ドエ[ッｯ]|デ[ッｯ]{2,}|たまらん|でっっ|でっか|でかすぎ|国宝|えちえち|エッチ|ドスケベ|けしからん|いいべ|ええべ/;
const imgPosts = (a) => { if (a._ip) return a._ip; const ok = new Set(a.approvedImages || []); const posts = a.posts || [];
  const out = []; for (const p of posts) { const us = (p.text.match(URL_RX) || []).filter((u) => ok.has(u) || ok.has(fixUrl(u))).map(fixUrl).filter((u) => IS_IMG.test(u)); if (!us.length) continue;
    const re = new RegExp('>>' + p.no + '(?!\\d)'); const n = posts.filter((q) => q !== p && (q.under === p.no || re.test(q.text)) && (q.react || (ERX.test(q.text) && q.text.length <= 40))).length; out.push({ no: p.no, us, n }); }
  return (a._ip = out); };
const statsOf = (a) => { if (a._st) return a._st; const ip = imgPosts(a); const img = ip.reduce((s, x) => s + x.us.length, 0) + (a.clips || []).length; const ero = (a.posts || []).filter((p) => p.react || (ERX.test(p.text) && p.text.length <= 40)).length; return (a._st = { img, ero }); };
const isEroArt = (a) => a.cat !== 'mahjong' && statsOf(a).img >= 3 && (statsOf(a).ero >= 3 || (GAL.includes(a.cat) && statsOf(a).img >= 10)); // 画像のない記事を大きくしない
const NOWB = Date.now();
const badges = (a) => { const s = statsOf(a); return `<b class="bd bd-ero" data-rx="${a.slug}" hidden>エッッ<i></i></b>`; };
const is2D = (a) => ['anime', 'game'].includes(a.cat);
// 今日のエッッ画像（機能10）：直近3日の記事の画像を、ぶら下がった反応レス（エッッ・たまらん等）の数で並べる。1記事2枚まで
const eroRank = (days = 3, lim = 20) => { const since = NOWB - days * 86400e3; const all = [];
  for (const a of arts) { if (new Date(a.publishedAt).getTime() < since || a.cat === 'mahjong') continue; imgPosts(a).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).slice(0, 2).forEach((x) => all.push({ a, no: x.no, u: x.us[0], n: x.n })); }
  return all.sort((x, y) => y.n - x.n).slice(0, lim); };
// エッッ記事ランキング（2026-12-17 運営者「画像ではなく記事のランキングに」）：直近N日の記事を、スレの反応レス（エッッ・たまらん等）の数で
const eroArtRank = (days = 7, lim = 20) => { const since = NOWB - days * 86400e3;
  return arts.filter((a) => a.cat !== 'mahjong' && new Date(a.updatedAt || a.publishedAt).getTime() >= since && thumbCands(a)[0] && statsOf(a).ero > 0 && (isEroArt(a) || GAL.includes(a.cat) || is2D(a)))
    .map((a) => ({ a, u: thumbCands(a)[0], n: statsOf(a).ero })).sort((x, y) => y.n - x.n).slice(0, lim); };
// 画像レスへの反応レス（本文はそのまま。URL入りは除く）
const reactsOf = (a, no) => { const re = new RegExp('>>' + no + '(?!\\d)'); return (a.posts || []).filter((q) => q.no !== no && (q.under === no || re.test(q.text)) && !/h?ttps?:\/\//.test(q.text) && (q.react || ERX.test(q.text) || q.text.replace(/>>\d+\s*/g, '').length <= 25)).map((q) => q.text.replace(/>>\d+\s*/g, '').trim()).filter(Boolean).slice(0, 5); };
// 機能（2026-12-17 運営者「1/4/6」）1：画像だけ縦スワイプ。画像と、その画像への反応レスを字幕に
const swipeData = (a) => { const ip = imgPosts(a); const n = ip.reduce((k, x) => k + x.us.length, 0); if (n < 6 || a.cat === 'mahjong' || !(isEroArt(a) || GAL.includes(a.cat) || is2D(a))) return '';
  const slides = ip.flatMap((x) => x.us.map((u, i) => ({ u: imgUrl(u), o: u, no: x.no, rx: i ? [] : reactsOf(a, x.no) })));
  const tag0 = (a.tags || [])[0]; const nx = (tag0 && arts.find((y) => y.slug !== a.slug && (y.tags || []).includes(tag0) && thumbCands(y)[0])) || eroArtRank(7, 5).map((y) => y.a).find((y) => y.slug !== a.slug);
  const d = { slides, next: nx ? { s: nx.slug, t: nx.title, u: imgUrl(thumbCands(nx)[0]) } : null };
  return `<button class="sw-open" type="button">▶ 画像だけ縦スワイプで見る（${slides.length}枚）</button><script type="application/json" id="sw-data">${JSON.stringify(d).replace(/</g, '\\u003c')}</script><script src="/assets/swipe.js?v=${CSSV}" defer></script>`; };
// 4：衣装・シーン別アルバム（スレの書き込みと題名の言葉で自動で分ける）
const ALBUM = [['水着', /水着|ビキニ|競泳|ハイレグ/], ['コスプレ', /コスプレ|コス(?![トパメ])|レイヤー/], ['浴衣・ドレス', /浴衣|振袖|着物|ドレス|和装/], ['私服・オフショ', /私服|普段着|オフショ/], ['グラビア誌', /グラビア|表紙|写真集|雑誌|週プレ|ヤンジャン|FRIDAY|FLASH/]];
const albumOf = (t, list) => { const items = []; if (list.filter((x) => isEroArt(x) || GAL.includes(x.cat) || is2D(x)).length * 2 < list.length) return '';
  for (const x of list) { if (x.cat === 'mahjong') continue; for (const y of imgPosts(x)) { const p = (x.posts || []).find((q) => q.no === y.no); const txt = (p ? p.text : '') + ' ' + reactsOf(x, y.no).join(' ');
    const c = (ALBUM.find(([, rx]) => rx.test(txt)) || ALBUM.slice(0, 3).find(([, rx]) => rx.test(x.title)) || ['その他'])[0]; items.push({ c, x, no: y.no, u: y.us[0] }); } }
  const cats = ALBUM.map(([k]) => k).filter((k) => items.filter((i) => i.c === k).length >= 3); if (!cats.length) return '';
  const shown = items.filter((i) => cats.includes(i.c)); const per = {}; const keep = shown.filter((i) => (per[i.c] = (per[i.c] || 0) + 1) <= 60);
  return `<section class="album"><h2 class="sec">${esc(t)}のアルバム</h2><p class="al-note">スレの書き込みと題名から自動で分けています</p><div class="al-tabs">${cats.map((k, i) => `<button type="button" data-c="${k}"${i ? '' : ' class="on"'}>${k}<i>${keep.filter((j) => j.c === k).length}</i></button>`).join('')}</div><div class="al-grid">${keep.map((i) => `<a href="/a/${i.x.slug}/#r${i.no}" data-c="${i.c}"${i.c === cats[0] ? '' : ' hidden'}><img src="${imgUrl(i.u)}" data-o="${esc(i.u)}" alt="${esc(t)}の${i.c}の画像" loading="lazy" referrerpolicy="no-referrer" ${GONE_ERR}></a>`).join('')}</div><script>(function(){var s=document.currentScript.parentNode;s.querySelectorAll('.al-tabs button').forEach(function(b){b.onclick=function(){s.querySelectorAll('.al-tabs button').forEach(function(x){x.classList.toggle('on',x===b)});s.querySelectorAll('.al-grid a').forEach(function(a){a.hidden=a.getAttribute('data-c')!==b.getAttribute('data-c')})}})})()</script></section>`; };
const rankStrip = (list, title, more = '') => list.length ? `<section class="ero-rank" data-wk="strip"><h2 class="sec">${esc(title)}${more}</h2><div class="er-strip">${list.map((x, i) => `<a href="/a/${x.a.slug}/${x.no ? `#r${x.no}` : ''}" title="${esc(x.a.title)}"><span class="er-img"><img src="${imgUrl(x.u)}" data-o="${esc(x.u)}" alt="${esc((x.a.tags || [])[0] || x.a.title)}" loading="lazy" referrerpolicy="no-referrer" ${GONE_ERR}></span><b class="er-no"></b><span class="er-n">エッッ${x.n}</span><span class="er-t">${esc(x.a.title)}</span></a>`).join('')}</div></section>` : '';
// 画像タイルの入口（機能12）：カテゴリごとに、いちばん新しいエロ系記事の代表画像
const tileOf = (href, label, list) => { const a = list.find((x) => thumbCands(x)[0]); if (!a) return ''; const u = thumbCands(a)[0]; return `<a class="tile" href="${href}"><img src="${imgUrl(u)}" data-o="${esc(u)}" alt="${esc(label)}" loading="lazy" referrerpolicy="no-referrer" ${IMG_ERR}><span>${esc(label)}<i>${list.length}</i></span></a>`; };

const ADS = JSON.parse(await fs.readFile('config/ads.json', 'utf8').catch(() => '{}'));
const ad = (k) => { const h = ADS.slots?.[k]?.html; return h ? `<div class="ad ad-${k}" data-slot="${k}">${h}</div>` : ''; };
// 記事下の関連商品（PR）：主人物・作品名で楽天／Amazon／DMMの検索結果へ。ID が無いものは出さない
const AFF = ADS.affiliate || {};
const SHOPI = JSON.parse(await fs.readFile('config/shop_items.json', 'utf8').catch(() => '{}')); const SHOPQ = [];
// 物販ボックス（2026-12-14 運営者の指示＋Museと相談）：人名ではなく「スレを読んだ直後の読者の欲求」に合わせる
//  記事を作る Claude がスレを読んで a.shop = { title: 'スレの言葉の見出し', items: [{ t: 'ボタン', q: '楽天の検索語', k: 'thread|solve|deep|staple' }] } を決める（ops/SELECTION.md 5.5）
//  a.shop.none = true なら出さない（事件・訃報・政治など物販が不謹慎なもの）。a.shop がない記事だけ下の自動選択
// 定番の物販（2026-12-16 運営者「〜の入門書的、とかダサい。ズバリの売れてる商品名」「（）の言葉はダサいからいらない」）：実在の売れ筋の商品名だけ
const STAPLE = {
  baseball: [['パワプロ2024-2025', 'パワフルプロ野球2024-2025'], ['プロスピ2024-2025', 'プロ野球スピリッツ2024-2025']],
  anime: [['『チェンソーマン』全巻', 'チェンソーマン 全巻セット'], ['『葬送のフリーレン』全巻', '葬送のフリーレン 全巻セット']],
  game: [['PS5本体', 'PlayStation5 本体'], ['Switch 2本体', 'Nintendo Switch 2 本体']],
  slot: [['パチスロ必勝ガイド', 'パチスロ必勝ガイド']],
  mahjong: [['家庭用 全自動麻雀卓', '全自動麻雀卓 家庭用'], ['麻雀牌', '麻雀牌']],
  invest: [['『お金の大学』', '本当の自由を手に入れる お金の大学'], ['会社四季報 最新号', '会社四季報 最新号']],
  news: [['『嫌われる勇気』', '嫌われる勇気']], other: [['『嫌われる勇気』', '嫌われる勇気']],
};
const GAL_WORD = { ana: ['写真集', '写真集'], idol: ['写真集・CD', '写真集'], athlete: ['写真集', '写真集'], seiyu: ['写真集・CD', '写真集'] };
const hashN = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const rkUrl = (q) => `https://hb.afl.rakuten.co.jp/hgc/${AFF.rakutenId}/?pc=${encodeURIComponent('https://search.rakuten.co.jp/search/mall/' + encodeURIComponent(q) + '/')}`;
const SHOP_NG = /死亡|死去|訃報|殺|逮捕|事故|災害|地震|被害|事件|容疑|遺体|自殺/; // 事件・災害・訃報には物販を出さない（2026-12-17 Muse）
// DMM（2026-12-21 承認、af_id recosoku-001）：アニメ・ゲーム・声優・アイドル・女子アナ・スポーツ選手の記事に、話題（tags の先頭）の DMM.com 検索（一般向け）へのボタンを1つ足す。二次元エロ記事は DLsite のまま
const dmmBtn = (a) => { const n = (a.tags || [])[0]; if (!AFF.dmmAffiliateId || !n || !['anime', 'game', 'seiyu', 'idol', 'ana', 'athlete'].includes(a.cat)) return '';
  const to = `https://www.dmm.com/search/=/searchstr=${encodeURIComponent(n)}/`;
  return `<div class="shop-btns"><a class="sb sb-dmm" href="https://al.dmm.com/?lurl=${encodeURIComponent(to)}&amp;af_id=${AFF.dmmAffiliateId}&amp;ch=search_link&amp;ch_id=text" target="_blank" rel="sponsored noopener" data-k="dmm">DMMで「${esc(n)}」を探す<small>PR</small></a></div>`; };
const shopBox = (a, mid = false) => {
  // 二次元エロ記事は A8・楽天（アダルトページ不可）を出さず、DLsite（全年齢の検索）だけ（2026-12-19。config/ads.json affiliate.dlsite.on で切り替え）
  if (AFF.dlsite?.on && isEroArt(a) && ['anime', 'game'].includes(a.cat)) { if (mid) return '<script>window.__FB=[]</script>'; const n = (a.tags || [])[0] || cat(a.cat).label; const to = `https://www.dlsite.com/home/fsr/=/keyword/${encodeURIComponent(n)}/`;
    return `<script>window.__FB=[]</script><section class="shop" data-slug="${a.slug}"><p class="shop-pr"><span class="pr">PR</span></p><div class="shop-btns"><a class="sb sb-dl" href="https://dlaf.jp/home/dlaf/=/aid/${AFF.dlsite.aid}/url/${encodeURIComponent(to)}" target="_blank" rel="sponsored noopener" data-k="dlsite">DLsiteで「${esc(n)}」の作品を見る<small>PR</small></a></div></section>`; }
  if (!AFF.rakutenId || a.shop?.none || (!a.shop?.items && SHOP_NG.test(a.title))) return '<script>window.__FB=[]</script>';
  let title, items;
  if (a.shop?.items?.length) { title = a.shop.title; items = a.shop.items; }
  else if (GAL_WORD[a.cat] && (a.tags || [])[0]) { const n = a.tags[0]; title = `${n}の${GAL_WORD[a.cat][0]}`; items = [{ t: `${n}の${GAL_WORD[a.cat][1]}`, q: `${n} ${GAL_WORD[a.cat][1]}`, k: 'deep' }]; }
  else { const L = STAPLE[a.cat] || STAPLE.other; const h = hashN(a.slug); items = [L[h % L.length], L[(h + 1) % L.length]].filter((x, i, arr) => arr.indexOf(x) === i).map(([t, q]) => ({ t, q, k: 'staple' })); title = `${cat(a.cat).label}好きの定番`; }
  // 見出しの文言（〜したくなった人へ 等）は画面に出さない（2026-12-19 運営者「ダサいから無くていい」）。PR 表示だけ残す
  // 見出しは記事ごとに少しふざけて（2026-12-17 運営者「最適でユーモアの効いた」）。記事を作る Claude が a.shop.title を付けていればそれを使う
  if (!a.shop?.title) { const n = (a.tags || [])[0] || ''; const W = {
      ana: [`${n}にやられた人の次の一手`, `この流れで${n}の写真集を見ないのは無理`, `${n}をもっと見たい人へ`],
      idol: [`${n}にやられた人の次の一手`, `${n}をもっと見たい人へ`, `ここまで見たら${n}の写真集も`],
      athlete: [`${n}を応援したくなった人へ`, `${n}をもっと見たい人へ`],
      seiyu: [`${n}の声とビジュにやられた人へ`, `${n}をもっと見たい人へ`],
      anime: [`${n}を一気見・一気読みしたい人へ`, `${n}にハマった人の沼の入り口`],
      game: [`${n}を今すぐ遊びたくなった人へ`, `${n}民の必需品`],
      baseball: [`${n}を応援したくなった人へ`, `今年こそ${n}を球場で`],
      mahjong: [`今日の${n}を見て卓を囲みたくなった人へ`, `${n}ロスの人へ`],
      slot: [`${n}の余韻で家打ちしたい人へ`],
      invest: [`含み損で泣いた人の次の一手`, `このスレ読んで投資したくなった人へ`],
      news: [`スレを読み終わったら気分転換に`, `ニュースに疲れた人の癒やし`], other: [`スレを読み終わったら気分転換に`] };
    const L = W[a.cat] || W.other; if (n || !/\$\{n\}/.test(L[0])) title = L[hashN(a.slug + 't') % L.length].replace(/^を|^の/, ''); }
  // 画像・商品名・値段つきのカード（Yahoo!ショッピング、もしもアフィリエイト経由。scripts/shop_yahoo.mjs が貯めたもの）
  const yq = items.map((x) => x.q).filter(Boolean); SHOPQ.push(...yq);
  let cards = yq.flatMap((q) => (SHOPI[q]?.items || []).slice(0, yq.length > 1 ? 3 : 6)).slice(0, 6);
  // 商品が見つからない記事は、カテゴリの定番の商品で埋める（全部の記事にカードを出す。2026-12-17 運営者）
  const stq = (STAPLE[a.cat] || STAPLE.other).map(([, q]) => q); SHOPQ.push(...stq);
  if (!cards.length) { cards = stq.flatMap((q) => (SHOPI[q]?.items || []).slice(0, 3)).slice(0, 6); if (cards.length && !a.shop?.title) title = `${cat(a.cat).label}好きの定番`; }
  if (cards.length) {
    const mo = (u) => `https://af.moshimo.com/af/c/click?a_id=${AFF.moshimoYahoo}&p_id=1225&pc_id=1925&pl_id=18502&url=${encodeURIComponent(u)}`;
    const a8l = (AFF.a8 || []).filter((x) => x.cats.includes(a.cat)); const a8c = a8l.length ? a8l[hashN(a.slug) % a8l.length] : null;
    const a8h = a8c?.ban ? `<a class="shop-a8b" href="https://px.a8.net/svt/ejp?a8mat=${a8c.ban.mat}" target="_blank" rel="sponsored noopener"><img src="https://www27.a8.net/svt/bgt?aid=${a8c.ban.aid}&amp;wid=${a8c.ban.wid}&amp;eno=${a8c.ban.eno}&amp;mid=${a8c.ban.mid}&amp;mc=1" width="${a8c.ban.w}" height="${a8c.ban.h}" alt="${esc(a8c.text)}" loading="lazy" onerror="var a=this.parentNode;a.className='sb sb-a8 shop-a8';a.textContent=this.alt"></a><img border="0" width="1" height="1" src="https://www15.a8.net/0.gif?a8mat=${a8c.ban.mat}" alt="">` : a8c ? `<a class="sb sb-a8 shop-a8" href="https://px.a8.net/svt/ejp?a8mat=${a8c.mat}" target="_blank" rel="sponsored noopener">${esc(a8c.text)}<small>PR</small></a><img border="0" width="1" height="1" src="https://${a8c.img}.a8.net/0.gif?a8mat=${a8c.mat}" alt="">` : '';
    if (mid) return `<section class="shop shop-mid" data-slug="${a.slug}"><p class="shop-pr"><span class="pr">PR</span></p><div class="shop-cards">${cards.slice(0, 4).map((c) => `<a class="sc" href="${mo(c.u)}" target="_blank" rel="sponsored noopener" data-k="mid"><img src="${esc(c.i)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('a').remove()"><b>${esc(c.n)}</b><span>${c.p ? '¥' + Number(c.p).toLocaleString('ja-JP') : ''}</span><small>Yahoo!ショッピング</small></a>`).join('')}</div>${dmmBtn(a)}</section>`;
    const fb = cards.slice(0, 6).map((c) => ({ i: c.i, n: c.n, p: c.p, u: mo(c.u) }));
    return `<script>window.__FB=${JSON.stringify(fb).replace(/</g, '\\u003c')}</script><section class="shop" data-slug="${a.slug}"><p class="shop-pr"><span class="pr">PR</span></p>${a8h}<div class="shop-cards">${cards.map((c) => `<a class="sc" href="${mo(c.u)}" target="_blank" rel="sponsored noopener" data-k="card"><img src="${esc(c.i)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('a').remove()"><b>${esc(c.n)}</b><span>${c.p ? '¥' + Number(c.p).toLocaleString('ja-JP') : ''}</span><small>Yahoo!ショッピング</small></a>`).join('')}</div><img src="https://i.moshimo.com/af/i/impression?a_id=${AFF.moshimoYahoo}&p_id=1225&pc_id=1925&pl_id=18502" width="1" height="1" style="border:none" alt="" loading="lazy"></section><script>document.querySelectorAll('.shop[data-slug]').forEach(function(s){s.addEventListener('click',function(e){var b=e.target.closest('a.sc,a.sb');if(!b)return;try{navigator.sendBeacon('/api/shopclick',JSON.stringify({s:s.dataset.slug,k:b.dataset.k||(s.classList.contains('shop-mid')?'mid':'card'),t:(b.querySelector('b')||b).textContent.slice(0,40)}))}catch(_){}})})</script>`;
  }
  if (mid) return '';
  const links = items.slice(0, 3).map((x) => [x.t, rkUrl(x.q), 'rk', '', x.k, x.q]);
  // A8 の提携案件（作品を観る・読むなど）は、枠が空いていれば1件だけ足す
  const a8L = (AFF.a8 || []).filter((x) => x.cats.includes(a.cat)); const a8 = a8L.length ? a8L[hashN(a.slug) % a8L.length] : null;
  if (a8 && links.length < 3) links.push([a8.text, `https://px.a8.net/svt/ejp?a8mat=${a8.mat}`, 'a8', `<img border="0" width="1" height="1" src="https://${a8.img}.a8.net/0.gif?a8mat=${a8.mat}" alt="">`, 'a8']);
  return `<section class="shop" data-slug="${a.slug}"><p class="shop-pr"><span class="pr">PR</span></p><div class="shop-btns">${links.map(([t, u, c, px, k, q]) => `<a class="sb sb-${c}" href="${u}" target="_blank" rel="sponsored noopener" data-k="${k}"${q ? ` data-q="${esc(q)}"` : ''}>${esc(t)}<small>${c === 'rk' ? '楽天で見る' : 'PR'}</small></a>${px || ''}`).join('')}</div><div class="shop-w"><iframe width="300" height="250" frameborder="0" scrolling="no" title="楽天の商品" src="https://static.affiliate.rakuten.co.jp/widget/html/mw_dynamic_view.html?rakuten_design=slide&amp;rakuten_affiliateId=${ADS.affiliate.rakutenId}&amp;rakuten_items=ctsmatch&amp;rakuten_genreId=0&amp;rakuten_size=300x250&amp;rakuten_pattern=H2A&amp;rakuten_target=_blank&amp;rakuten_theme=gray&amp;rakuten_border=off&amp;rakuten_auto_mode=on&amp;rakuten_genre_title=off&amp;rakuten_recommend=on&amp;rakuten_pointbackId=_RTmtlk20000102&amp;rakuten_pUrl=${encodeURIComponent(`https://reco-soku.com/a/${a.slug}/`)}&amp;rakuten_deviceType=SP&amp;rakuten_version=20230106&amp;rakuten_datatype=json&amp;rakuten_deeplink=on"></iframe></div>${dmmBtn(a)}</section><script src="/assets/shopcard.js?v=${CSSV}" defer></script><script>document.querySelector('.shop[data-slug]')?.addEventListener('click',function(e){var b=e.target.closest('a.sb');if(!b)return;try{navigator.sendBeacon('/api/shopclick',JSON.stringify({s:this.dataset.slug,k:b.dataset.k,t:b.childNodes[0].textContent}))}catch(_){}})</script>`;
};
const commentBox = (a) => `<section class="cmts" id="comments" data-slug="${a.slug}"><h2 class="sec">コメント<span class="cm-cnt"></span></h2><div class="cm-top"></div><div class="cm-list"><p class="cm-empty">読み込み中…</p></div>
<form class="cm-form" autocomplete="off"><h3 class="cm-sub">コメントを書く</h3><input name="nm" maxlength="20" placeholder="名前（空欄で「名無しのレコ速民」）"><textarea name="body" maxlength="1000" rows="4" required placeholder="コメント（1000文字まで）。>>番号 で返信できます"></textarea><input name="website" class="cm-hp" tabindex="-1" aria-hidden="true"><div class="cm-row"><button type="submit">書き込む</button><span class="cm-msg" aria-live="polite"></span></div><p class="cm-rule">URL・殺害予告・差別語・個人情報を含む書き込みはできません。通報が3件集まったコメントは自動で非表示になります。</p></form></section><script src="/assets/comments.js?v=${CSSV}" defer></script>`;
const bigRow = (a) => isEroArt(a) || (GAL.includes(a.cat) && !!thumbCands(a)[0]) || ((a.tags || []).some((t) => /グラビア|グラドル|コスプレ|水着/.test(t)) && !!thumbCands(a)[0]); // 女性・エロ系は全部デカサムネ（2026-12-17 06:48 運営者）
const row = (a) => `<li class="row${bigRow(a) ? ' big' : ''}"><a href="/a/${a.slug}/">${thumb(a)}<span class="rt"><span class="ttl">${esc(a.title)}</span><span class="meta">${badges(a)}${jst(a.publishedAt)}<i style="--c:${cat(a.cat).color}">${esc(cat(a.cat).label)}</i><span class="cm-l" data-s="${a.slug}" role="link">コメント(<b>0</b>)</span></span></span></a></li>`;

const PARTNERS = JSON.parse(await fs.readFile('config/antennas.json', 'utf8')).partners.filter((p) => p.active || p.link).sort((a, b) => (b.listed ? 1 : 0) - (a.listed ? 1 : 0)); // 掲載してくれている先を上に
// 記事下「他のまとめサイトの新着」：静的HTMLにも提携先（相互RSS）の名前とリンクを出す。JSが読めたら見出しに差し替える（2026-12-19：アンテナの掲載確認はJSを読まないことがあるため）
// 薄い記事は検索に出さない（2026-12-19 Muse：レス100未満かつ画像10枚未満。新しい記事は48時間は様子を見る）
const thin = (a) => (a.res || 0) < 100 && (a.approvedImages || []).length < 10 && Date.now() - new Date(a.publishedAt) > 48 * 3600e3;
const othersSec = (g) => { const ps = PARTNERS.filter((p) => p.active && p.rss && (p.g || ['general']).includes(g)); return `<section class="list-sec others" data-g="${g}"><h2 class="sec">他のまとめサイトの新着</h2><ul class="list ext">${ps.map((p) => `<li class="row"><a href="/go?p=${encodeURIComponent(p.id)}&amp;c=${g}&amp;u=${encodeURIComponent(p.url)}" rel="noopener" target="_blank"><span class="rt"><span class="ttl">${esc(p.name)}の新着記事</span><span class="meta">${esc(p.name)}（外部サイト）</span></span></a></li>`).join('')}</ul></section>`; };
const sidebar = (canonical) => `<aside class="side">
${canonical === '/' ? '' : `<section class="box"><h2>人気のスレ</h2>${hot.length ? `<ol class="rank">${hot.map((a) => `<li><a href="/a/${a.slug}/"><span>${esc(a.title)}</span></a></li>`).join('')}</ol>` : '<p class="muted">まとめ記事の公開後に表示します。</p>'}</section>`}
<section class="box"><h2>カテゴリ</h2><ul class="cats">${CATS.map((c) => `<li><a href="/c/${c.id}/" style="--c:${c.color}">${esc(c.label)}<span>${arts.filter((a) => a.cat === c.id).length}</span></a></li>`).join('')}</ul></section>
${PARTNERS.length ? `<section class="box"><h2>相互リンク</h2><ul class="cats">${PARTNERS.map((p) => `<li><a href="${p.url}" target="_blank" rel="noopener">${esc(p.name)}</a></li>`).join('')}</ul></section>` : ''}<section class="box"><h2>更新情報</h2><p class="muted">新着記事は RSS で受け取れます：<a href="/rss.xml">すべて</a>／<a href="/rss-general.xml">話題</a>／<a href="/rss-gallery.xml">女子アナ・アイドル・スポーツ</a></p></section>
${ad('side-sticky') ? `<div class="side-sticky">${ad('side-sticky')}</div>` : ''}</aside>`;

const layout = ({ title, desc, canonical, body, active, wide, noindex, image, ld }) => `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">${canonical === '/' ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, alternateName: ['れこそく', 'レコソク', 'reco-soku', 'レコ速 5chまとめ'], url: SITE.url + '/' })}</script>` : ''}${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}<meta name="viewport" content="width=device-width,initial-scale=1">${noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="max-image-preview:large">'}${image ? `<meta property="og:image" content="${esc(image.startsWith('/') ? SITE.url + image : image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE.url}${canonical}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta name="theme-color" content="#23308C">
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)}" href="${SITE.url}/rss.xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap&text=${encodeURIComponent('レコ速')}">
<link rel="stylesheet" href="/assets/matome.css?v=${CSSV}"></head><body${/<article class="art/.test(body) ? ' class="is-art"' : ''}>
<header class="hd"><div class="wrap hd-in"><a class="logo" href="/">レコ速</a><form class="sbox" action="/search/" method="get" role="search"><input type="search" name="q" placeholder="記事・レスを検索" aria-label="サイト内検索" autocomplete="off"><button type="submit" aria-label="検索"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg></button></form></div>
<nav class="gnav"><div class="wrap"><a href="/" class="${active === 'top' ? 'on' : ''}">新着</a>${CATS.filter((c) => c.label !== 'スポーツ選手').map((c) => `<a href="/c/${c.id}/" style="--c:${c.color}" class="${active === c.id ? 'on' : ''}">${esc(c.label)}</a>`).join('')}</div></nav></header>
<div class="wrap grid${wide ? ' wide' : ''}"><main>${/data-slot="5ch-required"/.test(body) ? '' : ad('5ch-required')}${body}</main>${sidebar(canonical)}</div>
<footer class="ft"><div class="wrap"><a class="logo small" href="/">レコ速</a><nav><a href="/about/">運営者情報・削除依頼</a><a href="/privacy/">プライバシーポリシー</a><a href="/rss.xml">RSS</a></nav>
<p>まとめ記事は5ちゃんねるのスレッドを、書き込みを改変せずに引用元を明記して掲載しています。削除のご依頼は運営者情報のページからお送りください。当サイトはアフィリエイト広告（Amazonアソシエイト含む）を利用しています。Amazonのアソシエイトとして、レコ速は適格販売により収入を得ています。</p></div></footer>${ad('sticky-sp') ? `<div class="sticky-sp" id="stsp"><button class="stsp-x" aria-label="広告を閉じる" onclick="this.parentNode.remove()">×</button>${ad('sticky-sp')}</div>` : ''}${/class="cm-l"/.test(body) ? `<script src="/assets/counts.js?v=${CSSV}" defer></script>` : ''}${/class="img"|class="(vid|yt)/.test(body) ? `<script src="/assets/nextimg.js?v=${CSSV}" defer></script>` : ''}${/class="res"/.test(body) ? `<script src="/assets/seek.js?v=${CSSV}" defer></script>` : ''}${/data-wk=|id="wk-ero"/.test(body) ? `<script src="/assets/weekly.js?v=${CSSV}" defer></script>` : ''}<script src="/assets/adfill.js?v=${CSSV}" defer></script><script src="/assets/nav.js?v=${CSSV}" defer></script><script>try{var r=document.referrer&&new URL(document.referrer).hostname;if(r&&r!==location.hostname&&!sessionStorage.getItem('in')){sessionStorage.setItem('in',1);navigator.sendBeacon('/api/in',r)}}catch(e){}</script></body></html>`;

async function write(p, html) { const f = path.join(OUT, p, 'index.html'); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, html); }

// 記事ページ
const todayRankA = eroArtRank(7, 20);
for (const a of arts) {
  ALT_CTX.v = ((a.tags || [])[0] ? a.tags[0] + ' ' : '') + a.title.replace(/【[^】]*】/g, '').replace(/[ｗw]{3,}/g, '').slice(0, 40);
  APPROVED = new Set(a.approvedImages || []);
  const c = cat(a.cat);
  // 代表サムネ（2026-12-16 運営者「記事を選んだら最初に題名の上に代表サムネ」）：エロの反応がいちばん多く付いた画像、なければサムネ
  const hero = heroOf(a);
  const head = `${hero ? `<a class="art-hero" href="${imgUrl(hero)}" target="_blank" rel="noopener"><img src="${imgUrl(hero)}" data-o="${esc(hero)}" data-alt="${esc(thumbCands(a).filter((u) => u !== hero).map((u) => `${imgUrl(u)}^${u}`).join('|'))}" alt="${esc(a.title)}" decoding="async" fetchpriority="high" referrerpolicy="no-referrer" ${THUMB_ERR.replace("this.parentNode.classList.add('th-word');this.remove()", "this.parentNode.remove()")}></a>` : ''}<div class="art-head"><p class="art-meta">${chip(c)}<time>${jst(a.publishedAt)}</time></p><h1>${esc(a.title)}</h1>${tagLinks(a)}</div>`;
  const prNote = '<p class="pr-note">※当サイトはアフィリエイト広告を利用しています</p>';
  let main;
  if (a.type === 'live') {
    // アニメ実況まとめ：放送の流れどおりの「場面」（画像1枚＋反応最大5件）、頭に盛り上がりグラフ
    const REJ = new Set(a.rejectedImages || []); const W = '日月火水木金土';
    const hm = (t) => { const d = new Date(t + 9 * 3600e3); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
    const okP = (p) => !p || ![...REJ].some((u) => p.text.includes(u));
    const scenes = a.scenes.filter((s) => okP(s.head)).map((s) => ({ ...s, posts: s.posts.filter(okP) }));
    const max = Math.max(1, ...a.heat); const first = {}; scenes.forEach((s, i) => { const b = Math.floor((s.at - a.start) / 300000); if (first[b] === undefined) first[b] = i; });
    const chart = `<div class="lv-heat"><p class="lv-heat-t">実況の盛り上がり（5分ごと）</p><div class="lv-bars">${a.heat.map((n, i) => `<a class="lv-bar" ${first[i] !== undefined ? `href="#m${first[i]}"` : ''} title="${i * 5}〜${i * 5 + 5}分 ${n}レス"><i style="height:${Math.round(n / max * 100)}%"></i><span>${i % 2 === 0 ? i * 5 + '分' : ''}</span></a>`).join('')}</div></div>`;
    const line = (p, cls) => `<div class="lv-r ${cls}"><div class="lv-b${p.style ? ' s-' + p.style : ''}">${linkify(p.text)}</div><span class="lv-t">${esc((p.date.match(/\d{2}:\d{2}:\d{2}/) || [''])[0])}</span></div>`;
    const body = scenes.map((s, i) => `<section class="lv-scene" id="m${i}"><p class="lv-at">${hm(s.at)}</p>${s.head ? line(s.head, 'lv-head') : ''}${s.posts.map((p) => line(p, '')).join('')}</section>`).join('');
    const srcs = `<p class="src">引用元：${(a.parts || [{ url: a.threadUrl, title: a.threadTitle }]).map((x) => `<a href="${x.url}" target="_blank">${esc(x.title)}</a>`).join('、')}（5ちゃんねる ${esc(a.board)}板）</p>`;
    main = `${head}${ad('5ch-required')}${chart}<div class="lv">${body}</div>${srcs}${prNote}${ad('article-bottom')}${shopBox(a)}${commentBox(a)}${/twitter-tweet/.test(body) ? '<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>' : ''}${/class="rx"/.test(body) ? `<script src="/assets/rx.js?v=${CSSV}" defer></script>` : ''}`;
  } else if (a.type === 'thread') {
    const news = a.newsUrl && !a.source ? `<p class="src">元記事：<a href="${a.newsUrl}" target="_blank" rel="noopener">${esc(a.newsUrl.replace(/^https?:\/\//, '').slice(0, 40))}…</a></p>` : '';
    const src = `<p class="src">引用元：${(a.parts && a.parts.length > 1 ? a.parts : [{ title: a.threadTitle || a.title, url: a.threadUrl }]).map((x) => `<a href="${x.url}" target="_blank">${esc(x.title || '')}</a>`).join('、')}（5ちゃんねる ${esc(a.board)}板）</p>`;
    const REJECTED = new Set(a.rejectedImages || []);
    const visible = a.posts.filter((p) => ![...REJECTED].some((u) => p.text.includes(u)) && !(a.source && p.no === 1));
    const ordered = threadOrder(visible);
    // その瞬間の公式映像（a.clips = [{after: レス番号, url: X の投稿 or YouTube, note: 一言}]）。麻雀の実況まとめなどで、山場のレスの直後に差し込む（2026-12-15 運営者の指示）
    // X の画像は自前の保存先（R2）から出す（imgUrl。保存前は元の画像）。見出しは「いつ・どの場面か」の注釈だけ（2026-12-16 運営者「この瞬間は不要」「すべての画像にいつのどのシーンか」「切り抜いて自前で保存」）
    const clipBody = (c) => c.img && c.img.length ? `<div class="clip-imgs${c.img.length > 1 ? ' multi' : ''}">${c.img.map((u) => `<a class="img" href="${imgUrl(u)}" target="_blank" rel="noopener"><img src="${imgUrl(u)}" data-o="${esc(u)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="${esc(c.note || '')}" ${IMG_ERR}></a>`).join('')}</div><p class="clip-by">${c.video ? `▶ 動画${c.cap ? `「${esc(c.cap)}」` : ''}：` : '出典：'}<a href="${esc(c.url)}" target="_blank" rel="noopener">@${esc(c.by || c.url.split('/')[3])} の投稿${c.video ? '（Xで再生）' : ''}</a></p>` : linkify(c.url);
    // 同じ場所に3枚以上続く画像は、横にスワイプする帯にまとめる（運営者 2026-12-16「画像ばっかりでバランスが悪い。キンマWebみたいな見せ方を」）
const clipHtml = (c) => `<div class="clip">${c.note ? `<p class="clip-h">${esc(c.note)}</p>` : ''}${clipBody(c)}</div>`;
const sceneOf = (no) => {
  const cs = (a.clips || []).filter((c) => c.after === no); if (!cs.length) return '';
  // 局ごとにまとめる（注釈に局がない画像は直前の局に入れる）
  const groups = []; let key = '';
  for (const c of cs) { const m = (c.note || '').match(/(白卓|黒卓)?\s*[東南]\d局(\d本場)?/); const k = m ? m[0].trim() : key || ((c.note || '').split('｜')[1] || '').slice(0, 12); if (!groups.length || k !== key) groups.push({ k, cs: [] }); key = k; groups[groups.length - 1].cs.push(c); }
  return groups.map((g) => g.cs.length < 2 ? g.cs.map(clipHtml).join('') : `<section class="clip-strip-w"><p class="clip-strip-h">${esc(g.k || 'この間の場面')}　<b>${g.cs.length}枚</b>　横にスワイプ ▶</p><div class="clip-strip">${g.cs.map(clipHtml).join('')}</div></section>`).join('');
};
    // 広告の位置：3レス目の後／途中2か所（画像記事は画像約18枚ごと、通常記事は40%・70%）
    const isGal = GAL.includes(a.cat); const cut = new Set();
    if (isGal) { let n = 0, k = 0; ordered.forEach((p, i) => { n += (p.text.match(/h?ttps?:\/\/\S+\.(?:jpe?g|png|gif|webp)/gi) || []).length; if (n >= 18 * (k + 1) && k < 2 && i < ordered.length - 3) { cut.add(i + 1); k++; } }); }
    else if (ordered.length >= 15) { cut.add(Math.floor(ordered.length * 0.4)); cut.add(Math.floor(ordered.length * 0.7)); }
    // 機能13：画像10枚ごとに「同じ人の他の記事」を挟む。機能14：画像レスの下に「エッッ」「草」ボタン。機能7：次スレの続きは区切りを入れる
    const tag0 = (a.tags || [])[0]; const sameE = tag0 ? arts.filter((x) => x.slug !== a.slug && (x.tags || []).includes(tag0)) : [];
    const imgNos = new Set(imgPosts(a).map((x) => x.no)); let imgSeen = 0, relK = 0, lastPart = ordered[0]?.part || 0;
    const inlineRel = () => { if (!sameE.length || !isEroArt(a)) return ''; const pick = sameE.slice(relK * 3, relK * 3 + 3); relK++; if (!pick.length) return ''; return `<aside class="inline-rel"><h3>${esc(tag0)}の他の記事</h3><div class="ir">${pick.map((x) => `<a href="/a/${x.slug}/">${thumb(x)}${esc(x.title.replace(/【[^】]*】/g, '').slice(0, 34))}</a>`).join('')}</div></aside>`; };
    const posts = ordered.map((p, i) => {
      let pre = (i === 3 && !ad('5ch-required') ? ad('article-early') : '') + (cut.has(i) ? ad(i === Math.min(...cut) ? 'article-mid' : 'article-mid2') + (i === Math.min(...cut) ? shopBox(a, true) : '') : '');
      if ((p.part || 0) !== lastPart && !p.parent) { pre += `<p class="next-part">ここから次のスレ${p.partTitle ? `：${esc(p.partTitle)}` : ''}</p>`; lastPart = p.part || 0; }
      let post = '';
      if (imgNos.has(p.no)) { const k = imgPosts(a).find((x) => x.no === p.no).us.length; const before = Math.floor(imgSeen / 10); imgSeen += k; post += `<div class="rx" data-s="${a.slug}" data-n="${p.no}"><button type="button" data-k="e">エッッ <b></b></button><button type="button" data-k="w">草 <b></b></button></div>`; if (Math.floor(imgSeen / 10) > before) post += inlineRel(); }
      return pre + `<div class="res" id="r${p.no}"><div class="rh">${p.dno ?? p.no}：<span class="nm">${esc(p.name)}</span> ：${esc(p.date)} ID:${esc(p.id)}</div><div class="rb${p.style ? ' s-' + p.style : ''}">${linkify(p.text)}</div></div>` + post + sceneOf(p.no);
    }).join('\n');
    // Mリーグ記事は「局ごと」に組む（2026-12-16 運営者「局ごとという考え方は素晴らしい。横でなく縦に。画像の時間とレスの内容からどの局のどのシーンへのレスか判断して、対応する画像の下にレスを並べて」）
    let body = posts;
    if ((a.clips || []).length >= 15) {
      // 作り直し（2026-12-16）：scripts/mleague_layout.mjs（ops/mleague/PAIRING.md）
      const resHtml = (p) => `<div class="res" id="r${p.no}"><div class="rh">${p.part ? `<span class="pt">前スレ</span>` : ''}${p.dno ?? p.no}：<span class="nm">${esc(p.name)}</span> ：${esc(p.date)} ID:${esc(p.id)}</div><div class="rb${p.style ? ' s-' + p.style : ''}">${linkify(p.text)}</div></div>`;
      // 画像の一言：時刻と、見出しと重なる卓・局は消す。「対局中」だけなら動画のひと言（cap）を出す（雷電観戦記の一言キャプションの型）
      const shortNote = (c) => { let t = (c.note || '').replace(/^\d\d:\d\d｜/, '').replace(/^(白卓|黒卓)?\s*([東南]\d局(\d+本場)?)?\s*/, '').trim(); if ((!t || /^対局中$/.test(t)) && c.cap) t = `「${c.cap}」`; return t || (c.note || '').replace(/^\d\d:\d\d｜/, ''); };
      const APPR = new Set(a.approvedImages || []);
      // 中身のないレス（承認していない画像のURLだけ・アンカーだけ）は出さない（Muse「空レスが残っている」）
      const hasBody = (p) => { const t = p.text || ''; const imgs = t.match(/h?ttps?:\/\/\S+/g) || []; const rest = t.replace(/h?ttps?:\/\/\S+/g, '').replace(/>>\d+(-\d+)?/g, '').replace(/[\s\-ー・.。、]/g, ''); return rest.length > 0 || imgs.some((u) => APPR.has(u.replace(/^ttp/, 'http'))); };
      body = mleagueBody(a, ordered.filter(hasBody), { clipHtml: (c, kind) => clipHtml({ ...c, note: shortNote(c) }).replace('<div class="clip">', `<div class="clip k-${kind}">`), resHtml, esc });
    }
    main = `${head}${(a.clips || []).length >= 15 ? `<button class="rp-open" type="button">▶ スレで追体験（試合を早送りで再生）</button><script src="/assets/replay.js?v=${CSSV}" defer></script>` : ''}${news}${ad('5ch-required')}<div class="thread">${sourceBox(a, a.source?.p1)}${body}</div>${src}${prNote}${ad('article-bottom')}${shopBox(a)}${commentBox(a)}${/twitter-tweet/.test(body) ? '<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>' : ''}${/class="rx"/.test(body) ? `<script src="/assets/rx.js?v=${CSSV}" defer></script>` : ''}`;
  } else {
    const body = a.sections.map((s) => `<h2>${esc(s.h)}</h2>${s.items ? `<ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${s.text ? `<p>${esc(s.text)}</p>` : ''}`).join('');
    main = `${head}<div class="orig-body">${body}<div class="sources"><h2>情報元</h2><ul>${a.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul></div></div>`;
  }
  const person = (a.tags || [])[0];
  const same = person ? arts.filter((x) => x.slug !== a.slug && (x.tags || []).includes(person)) : [];
  const related = same.length ? `<section class="list-sec"><h2 class="sec">${esc(person)}の関連記事</h2><ul class="list">${same.slice(0, 12).map(row).join('')}</ul>${same.length > 12 ? `<p class="more-link"><a href="${tagUrl(person)}">${esc(person)}の記事をすべて見る（${same.length}本）</a></p>` : ''}</section>` : '';
  // 次に読む：関連度順（2026-12-19 Muse の式。3×タグ一致＋1×同カテゴリ＋1.5×新しさ(48時間で減衰)。同じ人物の記事は関連記事の側で出すので除く）
  const at = new Set(a.tags || []); const now = Date.now();
  const more = arts.filter((x) => x.slug !== a.slug && !same.includes(x)).map((x) => ({ x, sc: 3 * (x.tags || []).filter((t) => at.has(t)).length + (x.cat === a.cat ? 1 : 0) + 1.5 * Math.exp(-Math.max(0, now - new Date(x.publishedAt)) / 3600e3 / 48) })).filter((o) => o.sc >= 1).sort((p, q) => q.sc - p.sc).slice(0, 8).map((o) => o.x);
  const ogi = thumbCands(a)[0]; const og = ogi ? imgUrl(ogi) : '';
  const tcnt = (t) => arts.filter((x) => (x.tags || []).includes(t)).length;
  const personLink = (a.tags || []).filter((t) => tcnt(t) >= 5).slice(0, 2).map((t) => `<a class="ppl-go" href="${tagUrl(t)}">${esc(t)}の画像まとめを見る（${tcnt(t)}本）</a>`).join('');
  await write(`a/${a.slug}`, layout({ title: `${a.title}｜${SITE.name}`, desc: a.lead || a.title, canonical: `/a/${a.slug}/`, active: a.cat, image: og, noindex: thin(a),
    // 記事の情報（構造化データ）：検索エンジンに「ニュース記事・公開日・画像・題名」を伝える（2026-12-19 運営者の依頼）
    ld: { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.title.slice(0, 110), datePublished: a.publishedAt, dateModified: a.updatedAt || a.publishedAt, ...(og ? { image: [og.startsWith('/') ? SITE.url + og : og] } : {}), mainEntityOfPage: `${SITE.url}/a/${a.slug}/`, articleSection: cat(a.cat).label, keywords: (a.tags || []).join(','), author: { '@type': 'Organization', name: SITE.name, url: SITE.url + '/' }, publisher: { '@type': 'Organization', name: SITE.name, url: SITE.url + '/' } },
    body: `<article class="art${['ana', 'idol', 'athlete', 'seiyu'].includes(a.cat) ? ' gal' : ''}" data-slug="${a.slug}" data-title="${esc(a.title)}">${main}</article>${personLink ? `<p class="ppl-gos">${personLink}</p>` : ''}${isEroArt(a) ? rankStrip(todayRankA, '今週のエッッ記事', ' <a class="sec-more" href="/ero/">もっと見る</a>') : ''}${related}${more.length ? `<section class="list-sec"><h2 class="sec">次に読む</h2><ul class="list">${more.map(row).join('')}</ul></section>` : ''}${othersSec(GAL.includes(a.cat) ? 'gallery' : (['anime', 'game'].includes(a.cat) ? 'anime' : 'general'))}<script src="/assets/others.js?v=${CSSV}" defer></script>` }));
}

// 一覧のページ分け：30本ずつ。1ページ目は base、2ページ目以降は base/page/N/
const PER_PAGE = 30;
const pager = (base, n, cur) => n <= 1 ? '' : `<nav class="pager">${cur > 1 ? `<a class="pg-prev" href="${cur === 2 ? base : `${base}page/${cur - 1}/`}">← 前へ</a>` : ''}${Array.from({ length: n }, (_, i) => i + 1).filter((i) => i === 1 || i === n || Math.abs(i - cur) <= 2).map((i, k, arr) => `${k && i - arr[k - 1] > 1 ? '<span class="pg-gap">…</span>' : ''}${i === cur ? `<span class="pg-cur">${i}</span>` : `<a href="${i === 1 ? base : `${base}page/${i}/`}">${i}</a>`}`).join('')}${cur < n ? `<a class="pg-next" href="${base}page/${cur + 1}/">次へ →</a>` : ''}</nav>`;
async function writeList(dir, base, list, headHtml, meta) {
  const n = Math.max(1, Math.ceil(list.length / PER_PAGE));
  for (let i = 1; i <= n; i++) {
    const items = list.slice((i - 1) * PER_PAGE, i * PER_PAGE);
    await write(i === 1 ? dir : `${dir ? dir + '/' : ''}page/${i}`, layout({ ...meta, title: i === 1 ? meta.title : `${meta.title}（${i}ページ目）`, canonical: i === 1 ? base : `${base}page/${i}/`,
      body: `${headHtml}<ul class="list">${items.map((x, j) => row(x) + ((j + 1) % 8 === 0 && ad('list-infeed') ? `<li class="row-ad">${ad('list-infeed')}</li>` : '')).join('') || '<li class="empty">まだ記事がありません。</li>'}</ul>${pager(base, n, i)}` }));
  }
}

// トップ
// アクセス上位10（2026-12-16 運営者「新着の上にアクセス上位10個。幅は取りすぎるな」）：1行ずつ・小さめ
const top10 = hot.length ? `<section class="top10"><h2 class="sec">今日のアクセスランキング<span class="t10b"><button type="button" onclick="this.closest('.top10').querySelector('ol').scrollTo({top:0,behavior:'smooth'})">1〜5位</button><button type="button" onclick="var o=this.closest('.top10').querySelector('ol');o.scrollTo({top:o.scrollHeight,behavior:'smooth'})">6〜10位</button></span></h2><ol>${hot.map((a, i) => `<li><a href="/a/${a.slug}/"><b>${i + 1}</b><span>${esc(a.title)}</span></a></li>`).join('')}</ol></section>` : '';
const eroArts = arts.filter(isEroArt);
const tiles = `<nav class="tiles">${[
  tileOf('/ero/', 'エッッ記事ランキング', eroArtRank(7, 60).map((x) => x.a)),
  tileOf('/c/idol/', 'グラドル・アイドル', eroArts.filter((a) => a.cat === 'idol')),
  tileOf('/2d/', '2次元のエッッ', eroArts.filter(is2D)),
  tileOf('/c/ana/', '女子アナ', arts.filter((a) => a.cat === 'ana' && thumbCands(a)[0])),
  tileOf('/c/seiyu/', '声優', arts.filter((a) => a.cat === 'seiyu' && thumbCands(a)[0])),
  tileOf('/c/athlete/', 'スポーツ選手', arts.filter((a) => a.cat === 'athlete' && thumbCands(a)[0])),
].join('')}</nav>`;
const todayRank = eroArtRank(7, 20);
if (arts.length) await writeList('', '/', arts, `<h1 class="site-h1">レコ速｜まとめ速報</h1>${rankStrip(todayRank, '今週のエッッ記事', ' <a class="sec-more" href="/ero/">もっと見る</a>')}${top10}<h2 class="sec">新着</h2>`, { title: `${SITE.name}｜まとめ速報`, desc: SITE.tagline, active: 'top' });
else await write('', layout({ title: SITE.name, desc: SITE.tagline, canonical: '/', active: 'top', body: `<div class="soon"><p class="big">近日オープン</p><p>5ちゃんねるで盛り上がっているスレッドを、いちばん読みやすくまとめるサイトです。</p></div>` }));
// エッッ画像ランキングのページ（直近3日・7日）
{ const d3 = eroArtRank(3, 60), d7 = eroArtRank(7, 60);
  const grid = (list) => `<div class="er-grid">${list.map((x, i) => `<a href="/a/${x.a.slug}/"><span class="er-img"><img src="${imgUrl(x.u)}" data-o="${esc(x.u)}" alt="${esc((x.a.tags || [])[0] || x.a.title)}" loading="lazy" referrerpolicy="no-referrer" ${GONE_ERR}></span><b class="er-no"></b><span class="er-n">エッッ${x.n}</span><span class="er-t">${esc(x.a.title)}</span></a>`).join('')}</div>`;
  await write('ero', layout({ title: `エッッ記事ランキング｜${SITE.name}`, desc: '5ちゃんねるで「エッッ」「たまらん」の反応がいちばん多く付いた記事の週間ランキング', canonical: '/ero/', active: '', body: `<h1 class="cat-h" style="--c:#E03131">エッッ記事ランキング</h1><p class="lead-s">読者のみなさんがエッッボタンを押した数で、1週間ごとに記事を並べています。押された数がまだ少ないうちは、スレで「エッッ」「たまらん」の反応が多かった記事を出しています。</p><div id="wk-ero" hidden><h2 class="sec">今週エッッボタンがいちばん押された記事</h2><div class="er-grid wk-art"></div></div><div id="wk-fb"><h2 class="sec">ここ3日</h2>${grid(d3)}<h2 class="sec">ここ1週間</h2>${grid(d7)}</div>` }));
  // 週間ランキング用：記事ごとの画像（レス番号→画像）。ボタンの数はブラウザがAPIから取る
  const map = {}; for (const a of arts) { if (a.cat === 'mahjong') continue; const ip = imgPosts(a); if (!ip.length) continue; const o = {}; ip.forEach((x) => { o[x.no] = [imgUrl(x.us[0])]; }); map[a.slug] = [a.title, (a.tags || [])[0] || '', o, thumbCands(a)[0] ? imgUrl(thumbCands(a)[0]) : '']; }
  await fs.writeFile('public/rxmap.json', JSON.stringify(map));
  // 2次元のエッッ（アニメ・ゲームのエロ系記事）
  await writeList('2d', '/2d/', eroArts.filter(is2D), `<h1 class="cat-h" style="--c:#7048E8">2次元のエッッ</h1>`, { title: `2次元のエッッな画像まとめ｜${SITE.name}`, desc: 'アニメ・ゲームのキャラのエッッな画像まとめ', active: '' });
}

// カテゴリ
for (const c of CATS) {
  const list = arts.filter((a) => a.cat === c.id);
  await writeList(`c/${c.id}`, `/c/${c.id}/`, list, `<h1 class="cat-h" style="--c:${c.color}">${esc(c.label)}</h1>`, { title: `${c.label}｜${SITE.name}`, desc: `${c.label}の記事一覧`, active: c.id });
}

// タグ（人名・番組名など）
const TAGS = [...new Set(arts.flatMap((a) => a.tags || []))];
// 記事が5本未満のタグページは薄いので検索に出さない（noindex・サイトマップから外す。2026-12-14 Museと相談）
const TAG_MIN = 5; const tagCount = (t) => arts.filter((a) => (a.tags || []).includes(t)).length;
for (const t of TAGS) {
  const list = arts.filter((a) => (a.tags || []).includes(t));
  // 機能1：人物・キャラのページを検索の受け皿に（Muse 2026-12-17）。いちばん反応の多い画像を大きく、続いて画像、記事一覧
  const pics = list.flatMap((x) => imgPosts(x).map((y) => ({ x, no: y.no, u: y.us[0], n: y.n }))).sort((p1, p2) => p2.n - p1.n || new Date(p2.x.publishedAt) - new Date(p1.x.publishedAt)).slice(0, 13);
  const twoD = list.filter(is2D).length > list.length / 2; const eroy = list.some(isEroArt);
  const h1 = twoD && eroy ? `${t}のエロい画像まとめ` : pics.length >= 3 ? `${t}の画像まとめ` : `${t}の記事一覧`;
  const hero = pics.length >= 3 ? `<div class="tag-hero">${pics.map((y) => `<a href="/a/${y.x.slug}/#r${y.no}"><img src="${imgUrl(y.u)}" data-o="${esc(y.u)}" alt="${esc(t)}の画像（${esc(y.x.title.replace(/【[^】]*】/g, '').slice(0, 30))}）" loading="lazy" referrerpolicy="no-referrer" ${GONE_ERR}></a>`).join('')}</div>` : '';
  const upd = list[0] ? `<p class="lead-s">最終更新 ${jst(list[0].publishedAt)}・記事${list.length}本・画像${list.reduce((n, x) => n + statsOf(x).img, 0)}枚</p>` : '';
  await writeList(`t/${t.replace(/[\/\\?#%]/g, "")}`, tagUrl(t), list, `<h1 class="cat-h" style="--c:#E64980">${esc(h1)}<span class="cnt">${list.length}本</span></h1>${upd}${hero}${albumOf(t, list)}`, { title: `${h1}｜${SITE.name}`, desc: `${t}の${pics.length >= 3 ? '画像と' : ''}記事${list.length}本をまとめています。最新：${(list[0]?.title || '').slice(0, 60)}`, active: '', noindex: list.length < TAG_MIN });
}

// サイト内検索：/search/ の画面と索引。サーバーがないので、読者のブラウザで部分一致検索する
// 索引：search/meta.json（題名・カテゴリ・日付・サムネ・分割数）、search/t-N.json（本文。記事ごとに [slug, [[レス番号, 本文], ...]]、新しい順に約1.2MBずつ）
{
  const strip = (t) => t.replace(/h?ttps?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const meta = arts.map((a) => ({ s: a.slug, t: a.title, c: cat(a.cat).label, k: cat(a.cat).color, d: jst(a.publishedAt), g: (a.tags || []).join(' ') }));
  const shards = []; let cur = [], size = 0;
  for (const a of arts) {
    const posts = (a.posts || (a.scenes || []).flatMap((sc) => [sc.head, ...sc.posts].filter(Boolean))).map((p) => [p.no, strip(p.text)]).filter((x) => x[1]);
    if (a.source?.text) posts.unshift([1, strip(a.source.title + ' ' + a.source.text)]);
    const item = [a.slug, posts]; const n = JSON.stringify(item).length;
    if (size + n > 1200000 && cur.length) { shards.push(cur); cur = []; size = 0; }
    cur.push(item); size += n;
  }
  if (cur.length) shards.push(cur);
  await fs.mkdir(path.join(OUT, 'search'), { recursive: true });
  const ver = createHash('md5').update(JSON.stringify(meta) + shards.length).digest('hex').slice(0, 8);
  await fs.writeFile(path.join(OUT, 'search', 'meta.json'), JSON.stringify({ v: ver, n: shards.length, a: meta }));
  for (let i = 0; i < shards.length; i++) await fs.writeFile(path.join(OUT, 'search', `t-${i}.json`), JSON.stringify(shards[i]));
  await write('search', layout({ title: `検索｜${SITE.name}`, desc: 'レコ速の記事を検索', canonical: '/search/', active: '',
    body: `<section class="list-sec"><h1 class="cat-h" style="--c:#16C21C">検索<span class="cnt" id="sq"></span></h1><p class="muted" id="sstat">記事名とレスの中身から、言葉の一部が合う記事をすべて探します。</p><ul class="list" id="sres"></ul></section>
<script>
(async () => {
  const q0 = new URLSearchParams(location.search).get('q') || '';
  const box = document.querySelector('.sbox input'); if (box) box.value = q0;
  const norm = (x) => x.normalize('NFKC').toLowerCase();
  const q = norm(q0.trim()); const stat = document.getElementById('sstat'), res = document.getElementById('sres');
  if (!q) return;
  document.getElementById('sq').textContent = '「' + q0 + '」';
  const esc = (x) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const meta = await (await fetch('/search/meta.json')).json();
  const by = Object.fromEntries(meta.a.map((m, i) => [m.s, { ...m, i }]));
  const hits = new Map();
  const show = () => {
    const list = [...hits.values()].sort((a, b) => a.i - b.i);
    res.innerHTML = list.map((h) => '<li class="row srow"><a href="/a/' + h.s + '/' + (h.no ? '#r' + h.no : '') + '"><span class="rt"><span class="ttl">' + esc(h.t) + '</span>' + (h.snip ? '<span class="snip">' + h.snip + '</span>' : '') + '<span class="meta">' + esc(h.d) + '<i style="--c:' + h.k + '">' + esc(h.c) + '</i>' + (h.cnt > 1 ? ' ほか' + (h.cnt - 1) + 'か所' : '') + '</span></span></a></li>').join('');
  };
  const snip = (text) => { const i = norm(text).indexOf(q); const a = Math.max(0, i - 30); return (a ? '…' : '') + esc(text.slice(a, i)) + '<mark>' + esc(text.slice(i, i + q0.trim().length)) + '</mark>' + esc(text.slice(i + q0.trim().length, i + q0.trim().length + 50)) + '…'; };
  for (const m of meta.a) if (norm(m.t + ' ' + m.g).includes(q)) hits.set(m.s, { ...by[m.s], cnt: 1 });
  show(); stat.textContent = '題名で ' + hits.size + ' 件。本文を探しています…';
  for (let i = 0; i < meta.n; i++) {
    const shard = await (await fetch('/search/t-' + i + '.json?v=' + meta.v)).json();
    for (const [slug, posts] of shard) {
      const found = posts.filter(([, t]) => norm(t).includes(q));
      if (!found.length) continue;
      const h = hits.get(slug) || { ...by[slug], cnt: 0 };
      if (!h.snip) { h.snip = snip(found[0][1]); h.no = found[0][0]; }
      h.cnt += found.length; hits.set(slug, h);
    }
    show(); stat.textContent = hits.size + ' 件の記事が見つかりました' + (i < meta.n - 1 ? '（さらに探しています…）' : '');
  }
  if (!hits.size) stat.textContent = '「' + q0 + '」を含む記事は見つかりませんでした。言葉を短くすると見つかることがあります。';
})();
</script>` }));
}

// RSS：全体（rss.xml）、一般の話題（rss-general.xml）、画像系＝女子アナ・アイドル・スポーツ選手（rss-gallery.xml）
// GAL は先頭で定義
// アンテナの新着をレコ速だけで埋めないよう、1時間あたり最大4本までに絞る（Museとの相談）
// アンテナに出す件数の上限（2026-12-14 Museと相談：記事は全部作り、RSSだけ絞る。つべこ・キターの「更新が異常に多いサイト」扱いを避ける）
//  [日中の1時間あたり, 深夜0〜6時の1時間あたり, 1日あたり]。同じ人物・作品（tags[0]）は3時間以内に重ねない
const capFeed = (list, [hour, night, day]) => { const ch = {}, cd = {}, last = {}; return list.filter((a) => {
  const hk = a.publishedAt.slice(0, 13), dk = a.publishedAt.slice(0, 10), hh = +a.publishedAt.slice(11, 13), t = Date.parse(a.publishedAt), k = (a.tags || [])[0];
  if ((ch[hk] || 0) >= (hh < 6 ? night : hour) || (cd[dk] || 0) >= day) return false;
  if (k && last[k] && Math.abs(last[k] - t) < 3 * 3600e3) return false;
  ch[hk] = (ch[hk] || 0) + 1; cd[dk] = (cd[dk] || 0) + 1; if (k) last[k] = t; return true; }); };
// RSS は公開時刻の新しい順（2026-12-19 Muse：追記で上がった古い記事が混ざり、順が乱れていた）
const rssOf = (list0, title, lim = [4, 2, 60]) => { const list = capFeed([...list0].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)), lim); return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(title)}</title><link>${SITE.url}/</link><description>${esc(SITE.tagline)}</description>${list.slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${SITE.url}/a/${a.slug}/</link><guid>${SITE.url}/a/${a.slug}/</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate><category>${esc(cat(a.cat).label)}</category>${heroOf(a) ? `<enclosure url="${esc(imgUrl(heroOf(a)))}" type="image/jpeg" length="0"/>` : ''}<description>${esc(`${a.threadTitle || ''}（5ちゃんねる ${a.board || ''}板）`)}</description></item>`).join('')}</channel></rss>`; };
// 本物の404（2026-12-19）：404.html が無いと Cloudflare Pages は存在しないURLにトップを200で返す（ソフト404）
await fs.writeFile(path.join(OUT, '404.html'), layout({ title: `ページが見つかりません｜${SITE.name}`, desc: 'お探しのページは見つかりませんでした', canonical: '/404/', active: '', noindex: true, body: `<div class="soon"><p class="big">ページが見つかりません</p><p>記事が削除されたか、URLが変わった可能性があります。</p><p><a href="/">トップへ</a>／<a href="/search/">記事を検索</a></p></div>` }));
// IndexNow の鍵ファイル（2026-12-19：新しい記事を Bing・Yahoo! 等にすぐ知らせる。scripts/indexnow.mjs）
if (SITE.indexnowKey) await fs.writeFile(path.join(OUT, `${SITE.indexnowKey}.txt`), SITE.indexnowKey);
await fs.writeFile(path.join(OUT, 'rss.xml'), rssOf(arts, SITE.name));
await fs.writeFile(path.join(OUT, 'rss-general.xml'), rssOf(arts.filter((a) => !GAL.includes(a.cat)), `${SITE.name}（話題）`, [2, 1, 30]));
await fs.writeFile(path.join(OUT, 'rss-gallery.xml'), rssOf(arts.filter((a) => GAL.includes(a.cat)), `${SITE.name}（女子アナ・アイドル・スポーツ選手・声優）`, [1, 1, 12]));
// カテゴリ別RSS（2026-12-19）：ジャンル特化アンテナに申請するため。/rss-<カテゴリid>.xml。絞りは話題と同じ程度
for (const c of CATS) { const l = arts.filter((a) => a.cat === c.id); if (l.length) await fs.writeFile(path.join(OUT, `rss-${c.id}.xml`), rssOf(l, `${SITE.name}（${c.label}）`, [2, 1, 30])); }
// 画像検索から人が来るように：画像サイトマップ（運営者 2026-12-18 #36）
{ const xe = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // noindex の薄い記事は画像サイトマップにも入れない（2026-12-25 Search Console「サイトマップ内のページが noindex」）
  const rows = arts.filter((a) => a.cat !== 'mahjong' && !thin(a)).map((a) => { const us = [...new Set([...(a.approvedImages || []).filter((u) => IS_IMG.test(fixUrl(u))).map(fixUrl)])].slice(0, 30); if (!us.length) return ''; const cap = ((a.tags || [])[0] ? a.tags[0] + ' ' : '') + a.title.replace(/【[^】]*】/g, '').slice(0, 60);
    return `<url><loc>${SITE.url}/a/${a.slug}/</loc>${us.map((u) => `<image:image><image:loc>${xe(imgUrl(u))}</image:loc><image:caption>${xe(cap)}</image:caption></image:image>`).join('')}</url>`; }).join('');
  await fs.writeFile(path.join(OUT, 'sitemap-images.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${rows}</urlset>`); }
// 人物・キャラの一覧ページ（運営者 2026-12-18 #35）
{ const ppl = TAGS.map((t) => ({ t, list: arts.filter((a) => (a.tags || []).includes(t)) })).filter((x) => x.list.length >= 5 && !CATS.some((c) => c.label === x.t) && !/Mリーグ|ニュース|まとめ/.test(x.t))
    .map((x) => ({ ...x, img: x.list.map((a) => thumbCands(a)[0]).find((u) => u && !u.startsWith('/tc/')) })).sort((p1, p2) => p2.list.length - p1.list.length);
  const cards = ppl.map((x) => `<a class="ppl-card" href="${tagUrl(x.t)}">${x.img ? `<img src="${imgUrl(x.img)}" data-o="${esc(x.img)}" alt="${esc(x.t)}の画像" loading="lazy" referrerpolicy="no-referrer" ${GONE_ERR.replace("var a=this.closest('a');if(a)a.remove()", "this.remove()")}>` : ''}<b>${esc(x.t)}</b><span>${x.list.length}本・更新 ${jst(x.list[0].publishedAt).slice(0, 5)}</span></a>`).join('');
  await write('people', layout({ title: `人物・キャラの画像まとめ一覧｜${SITE.name}`, desc: `グラドル・女子アナ・声優・アニメやゲームのキャラなど、レコ速で5本以上まとめた${ppl.length}人の画像と記事の一覧`, canonical: '/people/', active: '', body: `<h1 class="cat-h" style="--c:#E64980">人物・キャラの画像まとめ<span class="cnt">${ppl.length}</span></h1><p class="lead-s">記事が5本以上ある人物・キャラです。記事の多い順。</p><div class="ppl-grid">${cards}</div>` })); }
await fs.writeFile(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...CATS.map((c) => `/c/${c.id}/`), '/people/', ...TAGS.filter((t) => tagCount(t) >= TAG_MIN).map(tagUrl), ...arts.filter((a) => !thin(a)).map((a) => `/a/${a.slug}/`)].map((u) => `<url><loc>${SITE.url}${u}</loc></url>`).join('')}</urlset>`);
await fs.writeFile('config/shop_queries.json', JSON.stringify([...new Set(SHOPQ)])); // 物販カードの検索語（scripts/shop_yahoo.mjs が商品を取りに行く）
// 広告枠が空のときに出す商品カード（記事以外のページ用）。Yahoo!ショッピングの定番から（2026-12-18 運営者「広告の画像がない」）
{ const mo = (u) => `https://af.moshimo.com/af/c/click?a_id=${AFF.moshimoYahoo}&p_id=1225&pc_id=1925&pl_id=18502&url=${encodeURIComponent(u)}`;
  const qs = Object.values(STAPLE).flat().map(([, q]) => q); const fb = [];
  const seenU = new Set(); for (const q of [...new Set([...qs, ...SHOPQ])]) for (const it of (SHOPI[q]?.items || []).slice(0, 3)) { if (it && !seenU.has(it.u) && fb.length < 150) { seenU.add(it.u); fb.push({ i: it.i, n: it.n, p: it.p, u: mo(it.u) }); } } // 右の列を記事の終わりまで埋めるので多めに（2026-12-19）
  await fs.writeFile('public/fb.json', JSON.stringify(fb)); }
console.log(`built ${arts.length} articles (${threads.length} threads)`);
{ const nt = arts.filter((a) => !thumbCands(a).length).map((a) => a.slug); if (nt.length) console.log(`⚠ サムネ画像のない記事 ${nt.length}本（review/thumbs.json の候補を目で見て thumb に入れること）: ${nt.join(' ')}`); }


// 題名の管理画面（/admin/）用：女性の画像が載っている記事の印（2026-12-15 運営者の指示「女の画像が2次元3次元問わず載ってたら全部ほしい」）
{
  const fan = JSON.parse(await fs.readFile('config/fanservice.json', 'utf8'));
  const FAN = new RegExp((fan.keywords || []).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '$^');
  const WOMAN_CAT = new Set(['ana', 'idol', 'athlete', 'seiyu']);
  const flags = {};
  for (const a of arts) {
    const n = (a.approvedImages || []).length; if (!n) continue;
    const two = ['anime', 'game'].includes(a.cat) && FAN.test((a.title || '') + (a.threadTitle || ''));
    if (WOMAN_CAT.has(a.cat) || two) flags[a.slug] = { n, th: heroOf(a) || '', d2: two ? 1 : 0 };
  }
  await fs.mkdir(path.join(OUT, 'admin'), { recursive: true });
  await fs.writeFile(path.join(OUT, 'admin', 'flags.json'), JSON.stringify(flags));
}

// ads.txt（広告ネットワークの指定行）
// 忍者AdMax の管理画面「ads.txtを取得」の内容（2026-12-14）＋末尾に5ちゃんねる指定広告の行（2026-12-17 Loki 配布）。更新されたら貼り直す
await fs.copyFile('config/ads.txt', path.join(OUT, 'ads.txt'));
