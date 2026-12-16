// content/articles/*.json から静的サイトを public/ に生成する
// type: "thread"（5chまとめ） / "original"（オリジナル記事）
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
const CSSV = createHash('md5').update(await fs.readFile('public/assets/matome.css')).digest('hex').slice(0, 8);
import path from 'node:path';

const SITE = JSON.parse(await fs.readFile('config/site.json', 'utf8'));
const CATS = SITE.categories;
const OUT = 'public';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cat = (id) => CATS.find((c) => c.id === id);
let APPROVED = new Set();
// 5ch では「ttps://」と h を抜いて貼る人が多いので、h を補って扱う
const fixUrl = (u) => (u.startsWith('ttp') ? 'h' + u : u);
// 動画（2026-12-14 運営者の指示：キニ速のように記事内で再生）。画像と同じく確認済み（approvedImages）のものだけプレーヤーにする
const IS_VID = /\.mp4(\?.*)?$/i;
const YT = (u) => (u.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
const IS_IMG = /\.(jpe?g|png|gif|webp)(:(orig|large|medium|small))?(\?.*)?$/i;
// 画像は自前の保存先（R2、config/site.json の imgBase）から出す。まだ保存されていない・読めないときは元のURL、それもだめなら隠す
const imgUrl = (u) => { if (!SITE.imgBase) return u; const ext = (u.match(/\.(jpe?g|png|gif|webp)/i) || ['.jpg'])[0].toLowerCase(); return `${SITE.imgBase}/${createHash('sha1').update(u).digest('hex')}${ext}`; };
const IMG_ERR = `onerror="if(this.dataset.o&&this.src!==this.dataset.o){this.src=this.dataset.o}else{this.parentNode.classList.add('broken')}"`;
const linkify = (s) => esc(s)
  .replace(/h?ttps?:\/\/(?:(?!h?ttps?:\/\/)[^\s<])+/g, (raw) => { const u = fixUrl(raw); return IS_IMG.test(u) && APPROVED.has(u)
    ? `<a class="img" href="${imgUrl(u)}" target="_blank" rel="noopener ugc"><img src="${imgUrl(u)}" data-o="${u}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${IMG_ERR}></a>`
    : IS_VID.test(u) && APPROVED.has(u) ? `<span class="vid"><video src="${u}" controls playsinline preload="metadata" referrerpolicy="no-referrer"></video><a class="vid-src" href="${u}" target="_blank" rel="noopener ugc">${raw}</a></span>`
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
    const anchors = (p.text.match(/>>(\d+)/g) || []).map((x) => Number(x.slice(2)));
    const parent = anchors.find((n) => n !== 1 && n < p.no && by.has(n)) || (p.under && p.under !== p.no && by.has(p.under) ? p.under : undefined);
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
const arts = (await Promise.all(files.map(async (f) => JSON.parse(await fs.readFile(path.join('content/articles', f), 'utf8')))))
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
const threads = arts.filter((a) => a.type === 'thread');
// 取り下げた記事のページを残さない（content/articles に無い public/a/◯◯ を消す）
{ const keep = new Set(arts.map((a) => a.slug));
  for (const d of await fs.readdir(path.join(OUT, 'a')).catch(() => [])) if (!keep.has(d)) await fs.rm(path.join(OUT, 'a', d), { recursive: true, force: true }); }
let views = {};
try { views = JSON.parse(await fs.readFile('config/popular.json', 'utf8')).views || {}; } catch {}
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
  const urlsOf = (p) => (p.text.match(/h?ttps?:\/\/[^\s"<>]+/g) || []).map((u) => (u.startsWith('ttp') ? 'h' + u : u)).filter((u) => ok.has(u));
  let best = null, bestN = 0;
  for (const p of posts) {
    const us = urlsOf(p); if (!us.length) continue;
    const n = posts.filter((q) => q.react && (q.under === p.no || new RegExp('>>' + p.no + '(?!\\d)').test(q.text))).length;
    if (n > bestN) { bestN = n; best = us[0]; }
  }
  return best || a.thumb || (a.approvedImages || [])[0] || (a.clips || []).flatMap((c) => c.img || [])[0] || null;
};
const thumbWord = (a) => a.thumbText || (a.tags || [])[0] || a.title.replace(/【[^】]*】/g, '').split(/[、。「」！？!?→←\s　…]/).filter(Boolean)[0]?.slice(0, 10) || '';
const thumb = (a) => { const img = heroOf(a); const c = cat(a.cat); const w = esc(thumbWord(a));
  return img ? `<span class="th" style="--c:${c.color}" data-w="${w}"><img src="${imgUrl(img)}" data-o="${img}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="if(this.dataset.o&&this.src!==this.dataset.o){this.src=this.dataset.o}else{this.parentNode.classList.add('th-word');this.remove()}"></span>`
    : `<span class="th th-word" style="--c:${c.color}" data-w="${w}"></span>`; };
// 広告枠：config/ads.json の html が空なら何も出さない
const GAL = ['ana', 'idol', 'athlete', 'seiyu'];
const ADS = JSON.parse(await fs.readFile('config/ads.json', 'utf8').catch(() => '{}'));
const ad = (k) => { const h = ADS.slots?.[k]?.html; return h ? `<div class="ad ad-${k}" data-slot="${k}">${h}</div>` : ''; };
// 記事下の関連商品（PR）：主人物・作品名で楽天／Amazon／DMMの検索結果へ。ID が無いものは出さない
const AFF = ADS.affiliate || {};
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
const shopBox = (a) => {
  if (!AFF.rakutenId || a.shop?.none) return '';
  let title, items;
  if (a.shop?.items?.length) { title = a.shop.title; items = a.shop.items; }
  else if (GAL_WORD[a.cat] && (a.tags || [])[0]) { const n = a.tags[0]; title = `${n}の${GAL_WORD[a.cat][0]}`; items = [{ t: `${n}の${GAL_WORD[a.cat][1]}`, q: `${n} ${GAL_WORD[a.cat][1]}`, k: 'deep' }]; }
  else { const L = STAPLE[a.cat] || STAPLE.other; const h = hashN(a.slug); items = [L[h % L.length], L[(h + 1) % L.length]].filter((x, i, arr) => arr.indexOf(x) === i).map(([t, q]) => ({ t, q, k: 'staple' })); title = `${cat(a.cat).label}好きの定番`; }
  const links = items.slice(0, 3).map((x) => [x.t, rkUrl(x.q), 'rk', '', x.k, x.q]);
  // A8 の提携案件（作品を観る・読むなど）は、枠が空いていれば1件だけ足す
  const a8 = (AFF.a8 || []).find((x) => x.cats.includes(a.cat));
  if (a8 && links.length < 3) links.push([a8.text, `https://px.a8.net/svt/ejp?a8mat=${a8.mat}`, 'a8', `<img border="0" width="1" height="1" src="https://${a8.img}.a8.net/0.gif?a8mat=${a8.mat}" alt="">`, 'a8']);
  return `<section class="shop" data-slug="${a.slug}"><p class="shop-pr"><span class="pr">PR</span></p><div class="shop-btns">${links.map(([t, u, c, px, k, q]) => `<a class="sb sb-${c}" href="${u}" target="_blank" rel="sponsored noopener" data-k="${k}"${q ? ` data-q="${esc(q)}"` : ''}>${esc(t)}<small>${c === 'rk' ? '楽天で見る' : 'PR'}</small></a>${px || ''}`).join('')}</div><div class="shop-w"><iframe width="300" height="250" frameborder="0" scrolling="no" title="楽天の商品" src="https://static.affiliate.rakuten.co.jp/widget/html/mw_dynamic_view.html?rakuten_design=slide&amp;rakuten_affiliateId=${ADS.affiliate.rakutenId}&amp;rakuten_items=ctsmatch&amp;rakuten_genreId=0&amp;rakuten_size=300x250&amp;rakuten_pattern=H2A&amp;rakuten_target=_blank&amp;rakuten_theme=gray&amp;rakuten_border=off&amp;rakuten_auto_mode=on&amp;rakuten_genre_title=off&amp;rakuten_recommend=on&amp;rakuten_pointbackId=_RTmtlk20000102&amp;rakuten_pUrl=${encodeURIComponent(`https://reco-soku.com/a/${a.slug}/`)}&amp;rakuten_deviceType=SP&amp;rakuten_version=20230106&amp;rakuten_datatype=json&amp;rakuten_deeplink=on"></iframe></div></section><script src="/assets/shopcard.js?v=${CSSV}" defer></script><script>document.querySelector('.shop[data-slug]')?.addEventListener('click',function(e){var b=e.target.closest('a.sb');if(!b)return;try{navigator.sendBeacon('/api/shopclick',JSON.stringify({s:this.dataset.slug,k:b.dataset.k,t:b.childNodes[0].textContent}))}catch(_){}})</script>`;
};
const commentBox = (a) => `<section class="cmts" id="comments" data-slug="${a.slug}"><h2 class="sec">コメント<span class="cm-cnt"></span></h2><div class="cm-top"></div><div class="cm-list"><p class="cm-empty">読み込み中…</p></div>
<form class="cm-form" autocomplete="off"><h3 class="cm-sub">コメントを書く</h3><input name="nm" maxlength="20" placeholder="名前（空欄で「名無しのレコ速民」）"><textarea name="body" maxlength="1000" rows="4" required placeholder="コメント（1000文字まで）。>>番号 で返信できます"></textarea><input name="website" class="cm-hp" tabindex="-1" aria-hidden="true"><div class="cm-row"><button type="submit">書き込む</button><span class="cm-msg" aria-live="polite"></span></div><p class="cm-rule">URL・殺害予告・差別語・個人情報を含む書き込みはできません。通報が3件集まったコメントは自動で非表示になります。</p></form></section><script src="/assets/comments.js?v=${CSSV}" defer></script>`;
const row = (a) => `<li class="row"><a href="/a/${a.slug}/">${thumb(a)}<span class="rt"><span class="ttl">${esc(a.title)}</span><span class="meta">${jst(a.publishedAt)}<i style="--c:${cat(a.cat).color}">${esc(cat(a.cat).label)}</i><span class="cm-l" data-s="${a.slug}" role="link">コメント(<b>0</b>)</span></span></span></a></li>`;

const PARTNERS = JSON.parse(await fs.readFile('config/antennas.json', 'utf8')).partners.filter((p) => p.active || p.link);
const sidebar = () => `<aside class="side">
<section class="box"><h2>人気のスレ</h2>${hot.length ? `<ol class="rank">${hot.map((a) => `<li><a href="/a/${a.slug}/"><span>${esc(a.title)}</span></a></li>`).join('')}</ol>` : '<p class="muted">まとめ記事の公開後に表示します。</p>'}</section>
<section class="box"><h2>カテゴリ</h2><ul class="cats">${CATS.map((c) => `<li><a href="/c/${c.id}/" style="--c:${c.color}">${esc(c.label)}<span>${arts.filter((a) => a.cat === c.id).length}</span></a></li>`).join('')}</ul></section>
${PARTNERS.length ? `<section class="box"><h2>相互リンク</h2><ul class="cats">${PARTNERS.map((p) => `<li><a href="${p.url}" target="_blank" rel="noopener">${esc(p.name)}</a></li>`).join('')}</ul></section>` : ''}<section class="box"><h2>更新情報</h2><p class="muted">新着記事は RSS で受け取れます：<a href="/rss.xml">すべて</a>／<a href="/rss-general.xml">話題</a>／<a href="/rss-gallery.xml">女子アナ・アイドル・スポーツ</a></p></section>
${ad('side-sticky') ? `<div class="side-sticky">${ad('side-sticky')}</div>` : ''}</aside>`;

const layout = ({ title, desc, canonical, body, active, wide, noindex }) => `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${noindex ? '<meta name="robots" content="noindex,follow">' : ''}
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE.url}${canonical}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta name="theme-color" content="#23308C">
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)}" href="${SITE.url}/rss.xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap&text=${encodeURIComponent('レコ速')}">
<link rel="stylesheet" href="/assets/matome.css?v=${CSSV}"></head><body${/<article class="art/.test(body) ? ' class="is-art"' : ''}>
<header class="hd"><div class="wrap hd-in"><a class="logo" href="/">レコ速</a><form class="sbox" action="/search/" method="get" role="search"><input type="search" name="q" placeholder="記事・レスを検索" aria-label="サイト内検索" autocomplete="off"><button type="submit" aria-label="検索"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg></button></form></div>
<nav class="gnav"><div class="wrap"><a href="/" class="${active === 'top' ? 'on' : ''}">新着</a>${CATS.map((c) => `<a href="/c/${c.id}/" style="--c:${c.color}" class="${active === c.id ? 'on' : ''}">${esc(c.label)}</a>`).join('')}</div></nav></header>
<div class="wrap grid${wide ? ' wide' : ''}"><main>${body}</main>${sidebar()}</div>
<footer class="ft"><div class="wrap"><a class="logo small" href="/">レコ速</a><nav><a href="/about/">運営者情報・削除依頼</a><a href="/privacy/">プライバシーポリシー</a><a href="/rss.xml">RSS</a></nav>
<p>まとめ記事は5ちゃんねるのスレッドを、書き込みを改変せずに引用元を明記して掲載しています。削除のご依頼は運営者情報のページからお送りください。当サイトはアフィリエイト広告（Amazonアソシエイト含む）を利用しています。Amazonのアソシエイトとして、レコ速は適格販売により収入を得ています。</p></div></footer>${ad('sticky-sp') ? `<div class="sticky-sp" id="stsp"><button class="stsp-x" aria-label="広告を閉じる" onclick="this.parentNode.remove()">×</button>${ad('sticky-sp')}</div>` : ''}${/class="cm-l"/.test(body) ? `<script src="/assets/counts.js?v=${CSSV}" defer></script>` : ''}${/class="img"|class="(vid|yt)/.test(body) ? `<script src="/assets/nextimg.js?v=${CSSV}" defer></script>` : ''}${/class="res"/.test(body) ? `<script src="/assets/seek.js?v=${CSSV}" defer></script>` : ''}</body></html>`;

async function write(p, html) { const f = path.join(OUT, p, 'index.html'); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, html); }

// 記事ページ
for (const a of arts) {
  APPROVED = new Set(a.approvedImages || []);
  const c = cat(a.cat);
  // 代表サムネ（2026-12-16 運営者「記事を選んだら最初に題名の上に代表サムネ」）：エロの反応がいちばん多く付いた画像、なければサムネ
  const hero = heroOf(a);
  const head = `${hero ? `<a class="art-hero" href="${imgUrl(hero)}" target="_blank" rel="noopener"><img src="${imgUrl(hero)}" data-o="${esc(hero)}" alt="${esc(a.title)}" decoding="async" fetchpriority="high" referrerpolicy="no-referrer" ${IMG_ERR}></a>` : ''}<div class="art-head"><p class="art-meta">${chip(c)}<time>${jst(a.publishedAt)}</time></p><h1>${esc(a.title)}</h1>${tagLinks(a)}</div>`;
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
    main = `${head}${ad('5ch-required')}${chart}<div class="lv">${body}</div>${srcs}${prNote}${ad('article-bottom')}${shopBox(a)}${commentBox(a)}${/twitter-tweet/.test(body) ? '<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>' : ''}`;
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
    const posts = ordered.map((p, i) => (i === 3 && !ad('5ch-required') ? ad('article-early') : '') + (cut.has(i) ? ad(i === Math.min(...cut) ? 'article-mid' : 'article-mid2') : '') + `<div class="res" id="r${p.no}"><div class="rh">${p.no}：<span class="nm">${esc(p.name)}</span> ：${esc(p.date)} ID:${esc(p.id)}</div><div class="rb${p.style ? ' s-' + p.style : ''}">${linkify(p.text)}</div></div>` + sceneOf(p.no)).join('\n');
    // Mリーグ記事は「局ごと」に組む（2026-12-16 運営者「局ごとという考え方は素晴らしい。横でなく縦に。画像の時間とレスの内容からどの局のどのシーンへのレスか判断して、対応する画像の下にレスを並べて」）
    let body = posts;
    if ((a.clips || []).length >= 15) {
      const tw = (c) => { const m = (c.url || '').match(/status\/(\d+)/); return m ? Number(BigInt(m[1]) >> 22n) + 1288834974657 : 0; };
      const pt = (p) => { const m = (p.date || '').match(/(\d{4})\/(\d\d)\/(\d\d)\D+(\d\d):(\d\d):(\d\d)/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], m[4] - 9, +m[5], +m[6]) : 0; };
      const KY = /(白卓|黒卓)?\s*[東南]\d局(\d本場)?/;
      const cs = [...a.clips].map((c) => ({ c, t: tw(c) })).sort((x, y) => x.t - y.t);
      const nameTable = {}; for (const x of cs) { const m = (x.c.note || '').match(/(白卓|黒卓)/); if (!m) continue; for (const n of (x.c.note.match(/[一-龥]{2,3}(?=が|から|の|（)/g) || [])) nameTable[n] = m[1]; }
      // チーム名→卓（注釈の選手名から。注釈に卓がない「1G 東2 フェニックスが…」のような画像を正しい卓へ）
      const TEAM = { '風林火山': ['内川', '勝又', '二階堂', '松ヶ瀬', '亜樹'], 'BEAST': ['鈴木大', '大介', '中田', '東城', '下石', '猿川'], 'フェニックス': ['茅森', '醍醐', '竹内', '浅井', '魚谷', '近藤'], 'JETS': ['HIRO', '柴田', '三浦', '石井', '逢川'], 'ABEMAS': ['多井', '白鳥', '松本', '日向'], 'ドリブンズ': ['園田', '渡辺', '浅見', 'たろう'], '雷電': ['萩原', '瀬戸熊', '黒沢', '本田'], 'サクラナイツ': ['岡田', '堀', '渋川', '阿久津'], 'Pirates': ['小林', '瑞原', '仲林'], 'KONAMI': ['佐々木', '高宮', '伊達', '滝沢'] };
      const teamTable = {}; for (const [tm, ps2] of Object.entries(TEAM)) { const n = Object.keys(nameTable).find((x) => ps2.some((y) => x.includes(y) || y.includes(x))); if (n) teamTable[tm] = nameTable[n]; }
      const curKey = {};
      const secs = []; const byKey = new Map(); let key = '', table = '', started = false;
      const KI = (k) => { const m = k.match(/([東南])(\d)局(?:(\d)本場)?/); return m ? (m[1] === '南' ? 4 : 0) * 100 + (+m[2]) * 10 + (+(m[3] || 0)) : -1; };
      const game = {}, lastKI = {}, lastT = {};
      for (const x of cs) {
        const body = (x.c.note || '').split('｜').slice(1).join('｜');
        const m = body.match(KY); let k = m ? m[0].trim() : '';
        if (k && !/^[白黒]卓/.test(k)) k = (table ? table + ' ' : '') + k;
        if (k) {
          table = (k.match(/^[白黒]卓/) || [table])[0]; started = true;
          const ki = KI(k); game[table] = game[table] || 1;
          if (lastKI[table] !== undefined && ki < lastKI[table] - 15 && x.t - lastT[table] > 15 * 60e3) game[table]++;
          lastKI[table] = Math.max(ki, game[table] > 1 && ki < (lastKI[table] || 0) ? ki : (lastKI[table] ?? ki)); lastKI[table] = ki; lastT[table] = x.t;
          if (game[table] > 1) k = k.replace(/^([白黒]卓)/, `$1 第${game[table]}試合`);
        }
        else if (started && (() => { const tm = Object.keys(teamTable).find((x) => body.includes(x)) || Object.keys(nameTable).find((x) => body.includes(x)); const tb2 = tm && (teamTable[tm] || nameTable[tm]); if (tb2 && curKey[tb2]) { k = curKey[tb2]; return true; } return false; })()) {}
        else if (!started || /試合前|開始前|対局者|選手入場/.test(body)) k = started ? key : '試合前';
        else if (/第\d試合\s*(詳細)?結果|試合\s*終了|最終結果|トップの?インタビュー|振り返り|ふり返り|おめでとう/.test(body)) k = '試合後';
        else k = key;
        let sec = byKey.get(k);
        if (!sec) { sec = { k, t: x.t, cs: [], ps: [] }; byKey.set(k, sec); secs.push(sec); }
        key = k; sec.cs.push(x.c); { const tb3 = (k.match(/^[白黒]卓/) || [''])[0]; if (tb3) curKey[tb3] = k; }
      }
      // 局の区間：その卓の前の局の結果（柳沼さんの速報）から、この局の結果まで。レスは結果の90秒後までをその局への反応とみなす
      const hands = secs.filter((s2) => s2.k !== '試合前' && s2.k !== '試合後');
      const isRes = (c) => /yaginuma/.test(c.url || '') || /流局|ロン|ツモ/.test(c.note || '');
      const byTable = {}; for (const s2 of hands) { const tb = (s2.k.match(/^[白黒]卓( 第\d試合)?/) || [''])[0]; (byTable[tb] = byTable[tb] || []).push(s2); }
      for (const list of Object.values(byTable)) {
        for (const s2 of list) { const r = s2.cs.filter(isRes).map(tw); s2.end = (r.length ? Math.max(...r) : Math.max(...s2.cs.map(tw))) + 90e3; }
        list.sort((x, y) => x.end - y.end);
        list.forEach((s2, i) => { s2.t = i ? list[i - 1].end : Math.min(s2.t, s2.end - 30 * 60e3); });
        if (process.env.DEBUG_KY) console.log(list.map((s2) => s2.k + " " + new Date(s2.t + 9 * 3600e3).toISOString().slice(11, 16) + "-" + new Date(s2.end + 9 * 3600e3).toISOString().slice(11, 16)).join("\n"));
      }
      // 試合前は先頭、試合後は最後。試合後の開始時刻は、最後の局の開始より後
      const after = byKey.get('試合後'); if (after) after.t = Math.max(...hands.map((s2) => s2.end || s2.t), 0);
      secs.sort((x, y) => (x.k === '試合前' ? -1 : y.k === '試合前' ? 1 : x.k === '試合後' ? 1 : y.k === '試合後' ? -1 : x.t - y.t));
      const tc = {}; for (const s2 of hands) { const tb = (s2.k.match(/^[白黒]卓/) || [''])[0]; tc[tb] = (tc[tb] || 0) + s2.cs.length; }
      const tn = Object.keys(nameTable).find((n) => (a.title + (a.tags || []).join(' ')).includes(n)); const focus = (tn && nameTable[tn]) || Object.keys(tc).sort((x, y) => tc[y] - tc[x])[0] || '';
      // 選手名→卓（注釈から）
      // 選手の呼び名（レスは愛称で書かれることが多い）
      const ALIAS = { '多井': ['多井', 'たかはる', 'タカハル', 'たかはる'], '渡辺': ['渡辺', '太', 'ふとし'], '萩原': ['萩原', 'ハギ', 'はぎ', '萩'], '岡田': ['岡田', 'さやか', 'おかだ', 'オカダ'], '内川': ['内川', 'うっちー', 'ウッチー'], '鈴木大': ['大介', 'ダイスケ', 'だいすけ', '鈴木大'], '醍醐': ['醍醐', 'だいご'], '柴田': ['HIRO', '柴田', 'ヒロ'], '三浦': ['三浦'], '勝又': ['勝又', 'かつまた'], '茅森': ['茅森', 'かやもり', 'カヤモリ'], '下石': ['下石', 'げき'], '本田': ['本田', 'ほんだ'], '尻無濱': ['尻無濱', '尻', 'しりなし'], '浅見': ['浅見', 'あさみ'], '白鳥': ['白鳥', 'しらとり', 'ショー'] };
      const who = (txt) => Object.keys(ALIAS).filter((n) => ALIAS[n].some((w) => txt.includes(w)));
      const secOf = new Map(); const top = [];
      for (const p of ordered) {
        const anc0 = (p.text.match(/^>>(\d+)/) || [])[1]; const anc = anc0 && String(+anc0 + (p.part || 0) * 10000);
        if (anc && secOf.has(+anc)) { const s2 = secOf.get(+anc); s2.ps.push(p); secOf.set(p.no, s2); continue; }
        const t = pt(p) - 60e3; const tb0 = Object.keys(nameTable).find((n) => p.text.includes(n)); const pw0 = who(p.text).map((n) => Object.keys(nameTable).find((k2) => k2.includes(n) || n.includes(k2))).filter(Boolean); const tb = tb0 || pw0[0];
        let cand = secs.filter((s2) => s2.t <= t).sort((x, y) => x.t - y.t);
        const want = tb ? nameTable[tb] : focus; { const c2 = cand.filter((s2) => s2.k.includes(want) || s2.k === '試合後'); if (c2.length) cand = c2; }
        const s2 = cand[cand.length - 1];
        if (s2) { s2.ps.push(p); secOf.set(p.no, s2); } else top.push(p);
      }
      const resHtml = (p) => `<div class="res" id="r${p.no}"><div class="rh">${p.part ? `<span class="pt">前スレ</span>` : ''}${p.dno ?? p.no}：<span class="nm">${esc(p.name)}</span> ：${esc(p.date)} ID:${esc(p.id)}</div><div class="rb${p.style ? ' s-' + p.style : ''}">${linkify(p.text)}</div></div>`;
      // 局の中では、レスを「その場面の画像」の下に付ける（運営者 2026-12-16「画像①→レス→レス→画像②みたいにちゃんと対応させて」）
      // 画像の場面の時刻＝投稿時刻の60秒前（結果速報は局の終わり）。レスは、場面の時刻がそのレスより前で一番新しい画像へ。選手名が出るレスは、その選手が注釈にある画像を優先
      // 局の中では、レスを「その場面の画像」の下に付ける（運営者 2026-12-16「画像①→レス→レス→画像②みたいにちゃんと対応させて」「このレスたちは画像のあとに来ないとだめ。ちゃんと画像まで判別して」）
      // 画像の場面の時刻＝投稿時刻の2分半前（X の切り抜きは場面から1〜3分遅れて出る）。結果速報は局の終わり。
      // レスは、場面の時刻がそのレスより前で一番新しい画像へ。局の最初の画像より前に書かれたレスも、最初の画像の下（画像が先、レスが後）。
      // 選手名・愛称・動画のひと言（cap）が重なる画像があれば、そちらを優先
      const secHtml = (s2) => {
        const imgs = s2.cs.map((c) => ({ c, t: isRes(c) && /yaginuma/.test(c.url || '') ? (s2.end || tw(c)) - 120e3 : tw(c) - 150e3, ps: [], w: who((c.note || '') + ' ' + (c.cap || '')) })).sort((x, y) => x.t - y.t);
        for (const p of s2.ps) {
          const tp = pt(p); const anc0 = (p.text.match(/^>>(\d+)/) || [])[1]; const anc = anc0 && +anc0 + (p.part || 0) * 10000;
          const parent = anc && imgs.find((x) => x.ps.some((q) => q.no === anc));
          if (parent) { parent.ps.push(p); continue; }
          let cand = imgs.filter((x) => x.t <= tp);
          const pw = who(p.text);
          if (pw.length) { const c2 = imgs.filter((x) => x.t <= tp + 180e3 && x.w.some((n) => pw.includes(n))); if (c2.length) cand = c2; }
          (cand[cand.length - 1] || imgs[0]).ps.push(p);
        }
        return `<section class="kyoku"><h3 class="kyoku-h">${esc(s2.k.replace(/^[白黒]卓 ?/, ''))}<span>${s2.cs.length}枚・${s2.ps.length}レス</span></h3>${imgs.map((x) => clipHtml(x.c) + x.ps.sort((a1, b1) => pt(a1) - pt(b1)).map(resHtml).join('\n')).join('')}</section>`;
      };
      // 卓ごとに分ける（運営者 2026-12-16「卓ごとに分けて。混ざってる」）：試合前 → 画像の多い卓 → もう一方の卓 → 試合後
      const tbOf = (s2) => (s2.k.match(/^[白黒]卓/) || [''])[0];
      const tables = [...new Set(hands.map(tbOf))].sort((x, y) => (y === focus) - (x === focus));
      const pre = secs.filter((s2) => s2.k === '試合前'), post = secs.filter((s2) => s2.k === '試合後');
      body = top.map(resHtml).join('\n') + pre.map(secHtml).join('') + tables.map((tb) => `<h2 class="taku-h">${esc(tb)}</h2>` + hands.filter((s2) => tbOf(s2) === tb).sort((x, y) => x.t - y.t).map(secHtml).join('')).join('') + post.map(secHtml).join('');
    }
    main = `${head}${news}${ad('5ch-required')}<div class="thread">${sourceBox(a, a.source?.p1)}${body}</div>${src}${prNote}${ad('article-bottom')}${shopBox(a)}${commentBox(a)}${/twitter-tweet/.test(body) ? '<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>' : ''}`;
  } else {
    const body = a.sections.map((s) => `<h2>${esc(s.h)}</h2>${s.items ? `<ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${s.text ? `<p>${esc(s.text)}</p>` : ''}`).join('');
    main = `${head}<div class="orig-body">${body}<div class="sources"><h2>情報元</h2><ul>${a.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul></div></div>`;
  }
  const person = (a.tags || [])[0];
  const same = person ? arts.filter((x) => x.slug !== a.slug && (x.tags || []).includes(person)) : [];
  const related = same.length ? `<section class="list-sec"><h2 class="sec">${esc(person)}の関連記事</h2><ul class="list">${same.slice(0, 12).map(row).join('')}</ul>${same.length > 12 ? `<p class="more-link"><a href="${tagUrl(person)}">${esc(person)}の記事をすべて見る（${same.length}本）</a></p>` : ''}</section>` : '';
  const more = arts.filter((x) => x.slug !== a.slug && !same.includes(x) && x.cat === a.cat).slice(0, 8);
  await write(`a/${a.slug}`, layout({ title: `${a.title}｜${SITE.name}`, desc: a.lead || a.title, canonical: `/a/${a.slug}/`, active: a.cat,
    body: `<article class="art${['ana', 'idol', 'athlete', 'seiyu'].includes(a.cat) ? ' gal' : ''}">${main}</article>${related}${more.length ? `<section class="list-sec"><h2 class="sec">次に読む</h2><ul class="list">${more.map(row).join('')}</ul></section>` : ''}<section class="list-sec others" data-g="${GAL.includes(a.cat) ? 'gallery' : (['anime', 'game'].includes(a.cat) ? 'anime' : 'general')}" hidden><h2 class="sec">他のまとめサイトの新着</h2><ul class="list ext"></ul></section><script src="/assets/others.js?v=${CSSV}" defer></script>` }));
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
const top10 = hot.length ? `<section class="top10"><h2 class="sec">アクセスランキング<span class="t10b"><button type="button" onclick="this.closest('.top10').querySelector('ol').scrollTo({top:0,behavior:'smooth'})">1〜5位</button><button type="button" onclick="var o=this.closest('.top10').querySelector('ol');o.scrollTo({top:o.scrollHeight,behavior:'smooth'})">6〜10位</button></span></h2><ol>${hot.map((a, i) => `<li><a href="/a/${a.slug}/"><b>${i + 1}</b><span>${esc(a.title)}</span></a></li>`).join('')}</ol></section>` : '';
if (arts.length) await writeList('', '/', arts, `${top10}<h2 class="sec">新着</h2>`, { title: SITE.name, desc: SITE.tagline, active: 'top' });
else await write('', layout({ title: SITE.name, desc: SITE.tagline, canonical: '/', active: 'top', body: `<div class="soon"><p class="big">近日オープン</p><p>5ちゃんねるで盛り上がっているスレッドを、いちばん読みやすくまとめるサイトです。</p></div>` }));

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
  await writeList(`t/${t.replace(/[\/\\?#%]/g, "")}`, tagUrl(t), list, `<h1 class="cat-h" style="--c:#E64980">#${esc(t)}<span class="cnt">${list.length}本</span></h1>`, { title: `${t}の記事一覧｜${SITE.name}`, desc: `${t}の記事一覧`, active: '', noindex: list.length < TAG_MIN });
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
const rssOf = (list0, title, lim = [4, 2, 60]) => { const list = capFeed(list0, lim); return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(title)}</title><link>${SITE.url}/</link><description>${esc(SITE.tagline)}</description>${list.slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${SITE.url}/a/${a.slug}/</link><guid>${SITE.url}/a/${a.slug}/</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate><category>${esc(cat(a.cat).label)}</category>${heroOf(a) ? `<enclosure url="${esc(imgUrl(heroOf(a)))}" type="image/jpeg" length="0"/>` : ''}<description>${esc(`${a.threadTitle || ''}（5ちゃんねる ${a.board || ''}板）`)}</description></item>`).join('')}</channel></rss>`; };
await fs.writeFile(path.join(OUT, 'rss.xml'), rssOf(arts, SITE.name));
await fs.writeFile(path.join(OUT, 'rss-general.xml'), rssOf(arts.filter((a) => !GAL.includes(a.cat)), `${SITE.name}（話題）`, [2, 1, 30]));
await fs.writeFile(path.join(OUT, 'rss-gallery.xml'), rssOf(arts.filter((a) => GAL.includes(a.cat)), `${SITE.name}（女子アナ・アイドル・スポーツ選手・声優）`, [1, 1, 12]));
await fs.writeFile(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...CATS.map((c) => `/c/${c.id}/`), ...TAGS.filter((t) => tagCount(t) >= TAG_MIN).map(tagUrl), ...arts.map((a) => `/a/${a.slug}/`)].map((u) => `<url><loc>${SITE.url}${u}</loc></url>`).join('')}</urlset>`);
console.log(`built ${arts.length} articles (${threads.length} threads)`);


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
// 忍者AdMax の管理画面「ads.txtを取得」の内容そのまま（2026-12-14 設置。AdMax 側で更新されたら貼り直す）
await fs.copyFile('config/ads.txt', path.join(OUT, 'ads.txt'));
