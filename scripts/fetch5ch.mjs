// 5ちゃんねるの勢いのあるスレッドを原文のまま取得して data/raw/ に保存する
import fs from 'node:fs/promises';
import path from 'node:path';

const BOARDS = JSON.parse(await fs.readFile(new URL('../config/boards.json', import.meta.url)));
const PER_BOARD = Number(process.env.PER_BOARD || 4);
const MIN_RES = Number(process.env.MIN_RES || 80);
const MIN_IKIOI = Number(process.env.MIN_IKIOI || 20);
// 転載禁止の明記・実況スレ・性的な話題・嫌儲などは取得しない
const EXCLUDE = /転載禁止|実況|えち|エロ|ｴﾛ|性的|風俗|嫌儲|ワッチョイ.*IP|IPあり/;
const UA = 'Mozilla/5.0 (compatible; matome-fetcher/0.1)';
const sjis = new TextDecoder('shift_jis');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get('content-type') || '';
  return /utf-8/i.test(ct) ? buf.toString('utf8') : sjis.decode(buf);
}

const decode = (s) => s
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<a [^>]*>(.*?)<\/a>/gi, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&')
  .split('\n').map((l) => l.replace(/^ /, '').replace(/ $/, '')).join('\n').trim();

function parseSubback(html, base) {
  const out = [];
  const re = /<a href="(\d{9,10})\/l50">\d+:\s*([\s\S]*?)\s*\((\d+)\)<\/a>/g;
  let m;
  const now = Date.now() / 1000;
  while ((m = re.exec(html))) {
    const key = Number(m[1]); const res = Number(m[3]);
    if (key > now) continue; // お知らせ等
    const days = Math.max((now - key) / 86400, 1 / 24);
    out.push({ key: m[1], title: decode(m[2]), res, ikioi: Math.round(res / days), url: `${base.replace(/\/[^/]+\/$/, '')}/test/read.cgi/${base.split('/').slice(-2)[0]}/${m[1]}/` });
  }
  return out;
}

function parseThread(html) {
  const title = decode((html.match(/<h1 id="threadtitle"[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  const posts = [];
  const re = /<div id="(\d+)"[^>]*class="[^"]*\bpost\b[^"]*"[\s\S]*?<span class="postusername"[\s\S]*?<b>([\s\S]*?)<\/b>[\s\S]*?<time class="date"[^>]*>([\s\S]*?)<\/time>([\s\S]*?)<div class="post-content"[^>]*>([\s\S]*?)<\/div><\/div>/g;
  let m;
  while ((m = re.exec(html))) {
    const uid = (m[4].match(/ID:([^<\s]+)/) || [])[1] || '';
    posts.push({ no: Number(m[1]), name: decode(m[2]), date: decode(m[3]), id: uid, html: m[5].trim(), text: decode(m[5]) });
  }
  return { title, posts };
}

const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const dir = path.join('data', 'raw', day);
await fs.mkdir(dir, { recursive: true });
const index = [];
for (const b of BOARDS) {
  try {
    const list = parseSubback(await get(b.url + 'subback.html'), b.url)
      .filter((t) => t.res >= MIN_RES && t.res < 1002 && t.ikioi >= MIN_IKIOI && !EXCLUDE.test(t.title))
      .sort((x, y) => y.ikioi - x.ikioi)
      .slice(0, PER_BOARD);
    for (const t of list) {
      await sleep(2000);
      try {
        const th = parseThread(await get(t.url));
        const file = `${b.url.split('/').slice(-2)[0]}_${t.key}.json`;
        await fs.writeFile(path.join(dir, file), JSON.stringify({ ...t, cat: b.cat, board: b.label, fetchedAt: new Date().toISOString(), ...th }, null, 1));
        index.push({ file, cat: b.cat, board: b.label, title: th.title || t.title, res: t.res, ikioi: t.ikioi, parsed: th.posts.length });
        console.log(`OK ${b.label} ${t.ikioi}/日 ${th.posts.length}件 ${th.title}`);
      } catch (e) { console.log(`NG thread ${t.url}: ${e.message}`); }
    }
  } catch (e) { console.log(`NG board ${b.url}: ${e.message}`); }
  await sleep(1500);
}
await fs.writeFile(path.join(dir, 'index.json'), JSON.stringify(index, null, 1));
console.log(`done: ${index.length} threads`);
