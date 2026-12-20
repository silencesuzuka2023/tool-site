// 承認済みの画像を自前の保存先（Cloudflare R2）にコピーする。元の画像が消えてもサイトの画像は残る
// 保存名：元URLの sha1 + 拡張子（build.mjs の imgUrl と同じ規則）
// 必要：環境変数 R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY（運営者が GitHub の Secrets に登録）、aws CLI（GitHub の ubuntu に最初から入っている）
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const ACCOUNT = '9e955459b037aefa1e968881d4fa3f2f';
const BUCKET = process.env.R2_BUCKET || 'reco-soku-img';
const DATA = process.env.DATA_DIR || 'data';
const SRC = process.env.ARTICLES || 'content/articles';
if (!process.env.R2_ACCESS_KEY_ID) { console.log('R2 の鍵がないので何もしない'); process.exit(0); }
const done = new Set(JSON.parse(await fs.readFile(`${DATA}/stored.json`, 'utf8').catch(() => '[]')));
const failed = JSON.parse(await fs.readFile(`${DATA}/store_failed.json`, 'utf8').catch(() => '{}'));
const urls = new Set();
for (const f of (await fs.readdir(SRC)).filter((x) => x.endsWith('.json'))) {
  const a = JSON.parse(await fs.readFile(`${SRC}/${f}`, 'utf8'));
  for (const u of [...(a.approvedImages || []), ...(a.thumb ? [a.thumb] : []), ...(a.clips || []).flatMap((c) => c.img || [])]) urls.add(u);
}
const env = { ...process.env, AWS_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION: 'auto' };
const MAX = Number(process.env.MAX || 1500);
let n = 0, ok = 0;
for (const u of urls) {
  const key = createHash('sha1').update(u).digest('hex') + ((u.match(/\.(jpe?g|png|gif|webp)/i) || ['.jpg'])[0].toLowerCase());
  const wm = /wikimedia\.org/.test(u);  // Wikimedia は連絡先入りの UA でないと断られる（2026-12-20 Commons のサムネが全部保存に失敗していた）
  if (done.has(key) || (failed[key] || 0) >= (wm ? 8 : 3)) continue;
  if (++n > MAX) break;
  try {
    if (wm) await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(u, { headers: { 'User-Agent': wm ? 'reco-soku-thumbs/1.0 (https://reco-soku.com/; contact@reco-soku.com)' : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' }, signal: AbortSignal.timeout(15000) });
    if (/removed\.png/.test(res.url)) { failed[key] = 3; continue; }  // imgur の削除済み画像
    const buf = Buffer.from(await res.arrayBuffer());
    // 画像そのものか確かめる（404のHTMLを画像として保存しない）
    const isImg = res.ok && buf.length > 500 && (buf[0] === 0xff && buf[1] === 0xd8 || buf.slice(1, 4).toString() === 'PNG' || buf.slice(0, 3).toString() === 'GIF' || buf.slice(8, 12).toString() === 'WEBP');
    if (!isImg) { failed[key] = (failed[key] || 0) + (res.status === 404 ? 3 : 1); continue; }
    await fs.writeFile('/tmp/img', buf);
    const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' }[key.slice(key.lastIndexOf('.'))];
    execFileSync('aws', ['s3api', 'put-object', '--endpoint-url', `https://${ACCOUNT}.r2.cloudflarestorage.com`, '--bucket', BUCKET, '--key', key, '--body', '/tmp/img', '--content-type', type, '--cache-control', 'public, max-age=31536000, immutable'], { env, stdio: 'ignore' });
    done.add(key); ok++;
  } catch (e) { failed[key] = (failed[key] || 0) + 1; }
}
await fs.writeFile(`${DATA}/stored.json`, JSON.stringify([...done]));
await fs.writeFile(`${DATA}/store_failed.json`, JSON.stringify(failed));
console.log(`対象 ${urls.size} / 今回保存 ${ok} / 保存済み合計 ${done.size}`);
