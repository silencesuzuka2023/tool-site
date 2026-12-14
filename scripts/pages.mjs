// 運営者情報・プライバシーポリシーを生成
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
const CSSV = createHash('md5').update(await fs.readFile('public/assets/matome.css')).digest('hex').slice(0, 8);
const SITE = JSON.parse(await fs.readFile('config/site.json', 'utf8'));
const shell = (title, body) => `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}｜${SITE.name}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap&text=${encodeURIComponent('レコ速')}"><link rel="stylesheet" href="/assets/matome.css?v=${CSSV}"></head><body><header class="hd"><div class="wrap hd-in"><a class="logo" href="/">レコ速</a><form class="sbox" action="/search/" method="get" role="search"><input type="search" name="q" placeholder="記事名・レスの言葉で検索" aria-label="サイト内検索" autocomplete="off"><button type="submit">検索</button></form></div></header><div class="wrap" style="padding-top:18px;padding-bottom:40px"><main class="doc">${body}</main></div><footer class="ft"><div class="wrap"><a class="logo small" href="/">レコ速</a><nav><a href="/">トップ</a><a href="/about/">運営者情報・削除依頼</a><a href="/privacy/">プライバシーポリシー</a></nav></div></footer></body></html>`;
await fs.writeFile('public/about/index.html', shell('運営者情報・お問い合わせ', `<h1>運営者情報・お問い合わせ</h1>
<p>${SITE.name}は、5ちゃんねるで盛り上がっているスレッドを読みやすくまとめる個人運営のサイトです。</p>
<h2>転載について</h2><p>5ちゃんねるの書き込みは、内容を改変せずに転載しています（運営会社へ使用許諾を申請済み）。各記事に引用元スレッドへのリンクを掲載しています。</p>
<h2>削除依頼・お問い合わせ</h2><p>記事の削除依頼や、掲載内容に問題がある場合は、下記の窓口までご連絡ください。確認のうえ、速やかに対応します。</p><p>${SITE.contact}</p>`));
await fs.writeFile('public/privacy/index.html', shell('プライバシーポリシー', `<h1>プライバシーポリシー</h1>
<h2>コメント欄</h2><p>記事のコメント欄に書き込まれた名前・本文・日時を保存し、公開します。荒らし対策のため、接続元IPアドレスを元に戻せない形（ハッシュ）に変えて保存し、日付ごとに変わるIDの表示と連続投稿の制限に使います。IPアドレスそのものは保存しません。不適切な書き込みは予告なく削除することがあります。</p><h2>アクセス解析</h2><p>当サイトは、サイト改善のためにアクセス解析ツールを利用する場合があります。収集するのは匿名のトラフィックデータで、個人を特定する情報は含みません。</p>
<h2>広告</h2><p>当サイトは、第三者配信の広告サービスおよびアフィリエイトプログラム（Amazonアソシエイト、楽天アフィリエイト、もしもアフィリエイト、A8.net等）を利用する場合があります。広告配信事業者は、利用者の興味に応じた広告を表示するためにCookieを使用することがあります。Cookieはブラウザの設定で無効にできます。Amazonのアソシエイトとして、当サイトは適格販売により収入を得る場合があります。</p>
<h2>免責事項</h2><p>当サイトの記事は5ちゃんねるの書き込みを転載したもので、内容の正確性を保証するものではありません。当サイトの利用により生じた損害について、運営者は責任を負いかねます。</p>
<p>制定日：2026年12月13日</p>`));
console.log('pages ok');
