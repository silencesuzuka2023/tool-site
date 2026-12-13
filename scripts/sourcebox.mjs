// ニュースが元のスレ：>>1（元記事の転載）から「何を元に始まったスレか」がわかる枠を作り、記事JSONの source に入れる
// 使い方: node scripts/sourcebox.mjs <記事JSON> <スレJSON>
// 載せるのは元記事の冒頭の要点だけ（全文は載せない。続きは「全文はこちら」のリンクで元記事へ）
// 強調：source.red（赤字）、source.bold（太字）に、要点の言葉をそのまま入れる。自動では最初のかぎかっこの発言を赤、最初の一文を太字にする。手で直してよい
import fs from 'node:fs/promises';
const [af, tf] = process.argv.slice(2);
const a = JSON.parse(await fs.readFile(af, 'utf8'));
const t = JSON.parse(await fs.readFile(tf, 'utf8'));
const p1 = (t.posts || []).find((p) => p.no === 1);
if (!p1) { console.log('>>1 がない'); process.exit(0); }
const lines = p1.text.replace(/\r/g, '').split('\n');
const url = (p1.text.match(/https?:\/\/[^\s"<>]+/g) || []).filter((u) => !/\.(jpe?g|png|gif|webp)/i.test(u)).pop() || a.newsUrl || '';
// 本文：URLや出典名の行を除き、段落を頭から 160〜300字ぶん。文の終わり（。）で切る
const body = lines.filter((l) => !/https?:\/\//.test(l) && l.trim().length > 4 && !/^[（(].*(ソース|全文|続き|関連|中略|前スレ).*[）)]$/.test(l.trim())).map((l) => l.trim().replace(/^　+/, ''));
let text = '';
for (const para of body) { if (text.length >= 160) break; text += (text ? '\n\n' : '') + para; }
if (text.length > 300) { const cut = text.slice(0, 300); const k = cut.lastIndexOf('。'); text = k > 80 ? cut.slice(0, k + 1) : cut + '…'; }
// 出典名：URLのすぐ上の短い行（「報知」「産経」など）だけ。かっこ・矢印・日時・「ソース」等を含む行は使わない
const ui = lines.findIndex((l) => /https?:\/\//.test(l) && !/\.(jpe?g|png|gif|webp)/i.test(l));
const cand = ui > 0 ? lines.slice(0, ui).map((l) => l.trim()).filter(Boolean).pop() || '' : '';
const by = cand.length >= 2 && cand.length <= 12 && !/[（）()↓※…:：\/\d]|ソース|全文|続き|関連|中略|前スレ|記事/.test(cand) ? cand : '';
const title = (a.threadTitle || t.title || '').replace(/\s*\[[^\]]*★\]\s*$/, '').trim();
const red = (text.match(/「[^」]{4,40}」/) || [])[0];
const bold = (text.split('。')[0] || '').slice(0, 60);
a.source = { p1: { name: p1.name, date: p1.date, id: p1.id }, title: by ? `${title}（${by}）` : title, text, url, red: a.source?.red || (red ? [red] : []), bold: a.source?.bold || (bold ? [bold] : []) };
if (url && !a.newsUrl) a.newsUrl = url;
await fs.writeFile(af, JSON.stringify(a, null, 1));
console.log('source', a.source.title, text.length + '字');
