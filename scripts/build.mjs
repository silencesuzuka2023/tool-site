// content/articles/*.json から静的サイトを public/ に生成する
import fs from 'node:fs/promises';
import path from 'node:path';

const SITE = JSON.parse(await fs.readFile('config/site.json', 'utf8'));
const CATS = SITE.categories;
const OUT = 'public';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linkify = (s) => esc(s)
  .replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener ugc">${/\.(jpe?g|png|gif|webp)$/i.test(u) ? '［画像］' : u}</a>`)
  .replace(/&gt;&gt;(\d+)/g, '<a class="anc" href="#r$1">&gt;&gt;$1</a>')
  .replace(/\n/g, '<br>');
const fmtDate = (iso) => iso.slice(0, 16).replace('T', ' ');

const files = (await fs.readdir('content/articles').catch(() => [])).filter((f) => f.endsWith('.json'));
const arts = (await Promise.all(files.map(async (f) => JSON.parse(await fs.readFile(path.join('content/articles', f), 'utf8')))))
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

const layout = ({ title, desc, canonical, body }) => `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE.url}${canonical}">
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)}" href="${SITE.url}/rss.xml">
<link rel="stylesheet" href="/assets/matome.css"></head><body>
<header class="hd"><div class="in"><a class="logo" href="/">${esc(SITE.name)}</a><nav>${CATS.map((c) => `<a href="/c/${c.id}/">${esc(c.label)}</a>`).join('')}</nav></div></header>
<main class="in">${body}</main>
<footer class="ft"><div class="in"><a href="/about/">運営者情報・お問い合わせ</a><a href="/privacy/">プライバシーポリシー</a><a href="/rss.xml">RSS</a>
<p>当サイトは5ちゃんねるの使用許諾を得て書き込みを転載しています。当サイトはアフィリエイト広告を利用しています。</p></div></footer></body></html>`;

const card = (a) => { const c = CATS.find((x) => x.id === a.cat); return `<li><a href="/a/${a.slug}/"><span class="tag" style="background:${c.color}">${esc(c.label)}</span><span class="t">${esc(a.title)}</span><span class="d">${fmtDate(a.publishedAt)}</span></a></li>`; };

async function write(p, html) { const f = path.join(OUT, p, 'index.html'); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, html); }

for (const a of arts) {
  const c = CATS.find((x) => x.id === a.cat);
  const posts = a.posts.map((p) => `<div class="res" id="r${p.no}"><div class="rh">${p.no}: <span class="nm">${esc(p.name)}</span> ${esc(p.date)} ID:${esc(p.id)}</div><div class="rb${p.style ? ' s-' + p.style : ''}">${linkify(p.text)}</div></div>`).join('\n');
  const src = `<p class="src">引用元：<a href="${a.threadUrl}" target="_blank">${esc(a.title)}</a>（5ちゃんねる ${esc(a.board)}板）</p>`;
  const related = arts.filter((x) => x.slug !== a.slug).slice(0, 8).map(card).join('');
  await write(`a/${a.slug}`, layout({ title: `${a.title}｜${SITE.name}`, desc: a.lead, canonical: `/a/${a.slug}/`, body:
    `<article><p class="cat"><a href="/c/${c.id}/" class="tag" style="background:${c.color}">${esc(c.label)}</a> ${fmtDate(a.publishedAt)}</p><h1>${esc(a.title)}</h1>${src}
<div class="ad" data-slot="5ch-required">［5ちゃんねる指定広告枠］</div>
<div class="thread">${posts}</div>${src}</article><h2 class="sec">新着記事</h2><ul class="list">${related}</ul>` }));
}
await write('', layout({ title: `${SITE.name}｜${SITE.tagline}`, desc: SITE.tagline, canonical: '/', body: arts.length ? `<h2 class="sec">新着記事</h2><ul class="list">${arts.slice(0, 50).map(card).join('')}</ul>` : `<div class="soon"><p class="big">レコ速 近日オープン</p><p>5ちゃんねるで盛り上がっているスレッドを、いちばん読みやすくまとめるサイトです。</p><p>アニメ・漫画／ゲーム／パチンコ・スロット／野球／ニュース・話題</p></div>` }));
for (const c of CATS) {
  const list = arts.filter((a) => a.cat === c.id);
  await write(`c/${c.id}`, layout({ title: `${c.label}｜${SITE.name}`, desc: `${c.label}の記事一覧`, canonical: `/c/${c.id}/`, body: `<h2 class="sec">${esc(c.label)}</h2><ul class="list">${list.map(card).join('') || '<li class="empty">準備中</li>'}</ul>` }));
}
const rss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(SITE.name)}</title><link>${SITE.url}/</link><description>${esc(SITE.tagline)}</description>${arts.slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${SITE.url}/a/${a.slug}/</link><guid>${SITE.url}/a/${a.slug}/</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate><category>${esc(CATS.find((c) => c.id === a.cat).label)}</category></item>`).join('')}</channel></rss>`;
await fs.writeFile(path.join(OUT, 'rss.xml'), rss);
await fs.writeFile(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...CATS.map((c) => `/c/${c.id}/`), ...arts.map((a) => `/a/${a.slug}/`)].map((u) => `<url><loc>${SITE.url}${u}</loc></url>`).join('')}</urlset>`);
console.log(`built ${arts.length} articles`);
