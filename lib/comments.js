// コメント欄の共通処理（Cloudflare Pages Functions + D1。バインディング名 DB）
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, no INTEGER NOT NULL, name TEXT, body TEXT NOT NULL, uid TEXT, iph TEXT, created INTEGER, good INTEGER DEFAULT 0, bad INTEGER DEFAULT 0, reports INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0, UNIQUE(slug, no))`,
  `CREATE INDEX IF NOT EXISTS idx_comments_slug ON comments(slug, hidden)`,
  `CREATE TABLE IF NOT EXISTS votes (cid INTEGER NOT NULL, iph TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (cid, iph, kind))`,
  `CREATE TABLE IF NOT EXISTS rate (iph TEXT PRIMARY KEY, last INTEGER)`,
];
let ready = false;
export async function db(env) {
  if (!ready) { await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))); ready = true; }
  return env.DB;
}
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/[+/=]/g, ''); }
const SALT = 'reco-soku-comments-v1';
// IP はそのまま保存しない（ハッシュだけ）。ID は日付ごとに変わる（5ch と同じ考え方）
export async function who(request) {
  const ip = request.headers.get('cf-connecting-ip') || '0.0.0.0';
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  return { iph: (await sha(SALT + ip)).slice(0, 24), uid: (await sha(SALT + ip + day)).slice(0, 8) };
}
// 載せない書き込み（記事の基準と同じ最小限：殺害予告・差別語・他サイトへの誘導・個人情報）
export const NG = /https?:\/\/|ttps?:\/\/|www\.|殺す|殺したる|ころす|ぶっ殺|死ね|氏ね|しね(?![ぇばよな])|障害者(なの|だろ|かよ|じゃん|やん|か？|乙)|障がい者(なの|だろ)|ガイジ|池沼|チョン|支那|土人|穢多|在日(は|が|め)|ゴキブリ朝鮮|\d{2,4}-\d{2,4}-\d{3,4}|@[a-z0-9._-]+\.(com|jp|net)/i;
