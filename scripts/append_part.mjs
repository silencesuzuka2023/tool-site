// 次スレの続きを同じ記事に追記する（2026-12-17 運営者が選んだ機能7）
// 使い方：node scripts/append_part.mjs content/articles/<記事>.json <選んだレスのJSON（autopick の出力と同じ形の配列）> "<次スレの題名>" <次スレのURL>
// - 追記するレスは p.part = 既存の最大 part + 1、p.no = part*10000 + 元の番号、p.dno = 元の番号 にする（本文は一字も変えない）
// - 記事の updatedAt を今にする（一覧の上に戻り「続きを追記」の印が付く）。元スレへのリンクは a.parts に足す
import fs from 'node:fs';
const [artPath, postsPath, title, url] = process.argv.slice(2);
if (!artPath || !postsPath) { console.error('使い方：node scripts/append_part.mjs <記事JSON> <レスJSON> <次スレ題名> <次スレURL>'); process.exit(1); }
const a = JSON.parse(fs.readFileSync(artPath, 'utf8'));
const add = JSON.parse(fs.readFileSync(postsPath, 'utf8'));
const part = Math.max(0, ...(a.posts || []).map((p) => p.part || 0)) + 1;
const posts = add.map((p) => ({ ...p, part, partTitle: title || '', dno: p.dno ?? p.no, no: part * 10000 + (p.dno ?? p.no) }));
a.posts = [...(a.posts || []), ...posts];
a.parts = [...(a.parts || [{ title: a.threadTitle || a.title, url: a.threadUrl }]), { title: title || '', url: url || '' }];
a.updatedAt = new Date().toISOString();
fs.writeFileSync(artPath, JSON.stringify(a, null, 2) + '\n');
console.log(`${artPath}：part ${part} として ${posts.length} レスを追記`);
