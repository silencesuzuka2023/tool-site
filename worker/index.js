// レコ速の見張り役（Cloudflare Worker、30分おきの Cron Trigger）
// GitHub の定期実行が動かないため、ここから GitHub Actions を起動する。止まっていたら GitHub の Issue を立てる（運営者にメールが届く）
// 必要な設定：環境変数 GH_TOKEN（運営者が作る GitHub のトークン。tool-site の Actions 書き込み・Issues 書き込み・Contents 読み取り）
const REPO = 'silencesuzuka2023/tool-site';
const gh = (env, path, init = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, {
  ...init, headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'reco-soku-worker', 'Content-Type': 'application/json', ...(init.headers || {}) } });
const dispatch = (env, wf, inputs) => gh(env, `/actions/workflows/${wf}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }) });

async function heartbeat(env) {
  const problems = [];
  // 1) 候補（data ブランチ）が3時間以上更新されていない
  const c = await gh(env, '/commits?sha=data&per_page=1');
  const lastData = c.ok ? new Date((await c.json())[0]?.commit?.committer?.date || 0) : new Date(0);
  if (Date.now() - lastData > 3 * 3600e3) problems.push(`5chの取得が ${Math.round((Date.now() - lastData) / 3600e3)} 時間止まっています（data ブランチの最終更新 ${lastData.toISOString()}）`);
  // 2) 記事（main）が4時間以上増えていない
  const branch = env.ARTICLE_BRANCH || 'main';
  const a = await gh(env, `/commits?sha=${branch}&path=content/articles&per_page=1`);
  const lastArt = a.ok ? new Date((await a.json())[0]?.commit?.committer?.date || 0) : new Date(0);
  if (Date.now() - lastArt > 4 * 3600e3) problems.push(`記事が ${Math.round((Date.now() - lastArt) / 3600e3)} 時間増えていません（${branch} の最終更新 ${lastArt.toISOString()}）`);
  // 3) 直近の Actions が続けて失敗している
  const r = await gh(env, '/actions/runs?per_page=5');
  if (r.ok) { const runs = (await r.json()).workflow_runs || []; const fails = runs.filter((x) => x.conclusion === 'failure'); if (fails.length >= 3) problems.push(`GitHub Actions が続けて失敗しています：${fails.map((x) => x.name).join('、')}`); }

  const open = await gh(env, '/issues?state=open&labels=heartbeat');
  const issues = open.ok ? await open.json() : [];
  if (problems.length && !issues.length) {
    await gh(env, '/issues', { method: 'POST', body: JSON.stringify({ title: '【レコ速】自動更新が止まっています', labels: ['heartbeat'], body: `見張り役が異常を見つけました。\n\n${problems.map((p) => `- ${p}`).join('\n')}\n\nClaude に「レコ速が止まってる」と伝えてください。直ったらこの Issue は自動で閉じます。` }) });
  } else if (!problems.length) {
    for (const i of issues) await gh(env, `/issues/${i.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
  }
  return problems;
}

export default {
  async scheduled(event, env, ctx) {
    const d = new Date(event.scheduledTime);
    const h = d.getUTCHours(), m = d.getUTCMinutes();
    const jobs = [dispatch(env, 'fetch5ch.yml')];                          // 30分おき：5chの取得
    if (m < 30) jobs.push(dispatch(env, 'image-store.yml'));               // 1時間おき：画像の保存
    if (m < 30 && h % 3 === 0) jobs.push(dispatch(env, 'popular.yml'));   // 3時間おき：閲覧数と計測
    if (m < 30 && h === 19) jobs.push(dispatch(env, 'scan-gallery.yml')); // 毎日4時（日本時間）：画像スレ一覧
    if (m < 30) jobs.push(heartbeat(env));                                 // 1時間おき：見張り
    if (m >= 30) jobs.push(fetch('https://reco-soku.com/api/threads-post', { method: 'POST' })); // 1時間おき：Threads に1本（上限・時間帯は Pages 側で判断）
    ctx.waitUntil(Promise.all(jobs));
  },
  // 動作確認用：/check で見張りの結果を返す（秘密の値は返さない）
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/check') return new Response('reco-soku worker', { status: 200 });
    const p = await heartbeat(env);
    return new Response(JSON.stringify({ ok: p.length === 0, problems: p }, null, 1), { headers: { 'content-type': 'application/json; charset=utf-8' } });
  },
};
