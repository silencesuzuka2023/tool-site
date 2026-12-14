// レコ速 コメント欄（番号・名前・日時・ID、>>アンカー、返信、👍👎、人気コメント、通報）
(() => {
  const box = document.getElementById('comments'); if (!box) return;
  const slug = box.dataset.slug, list = box.querySelector('.cm-list'), top = box.querySelector('.cm-top'), cnt = box.querySelector('.cm-cnt');
  const form = box.querySelector('form'), F = form.elements, msg = box.querySelector('.cm-msg'); let data = [];
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const W = '日月火水木金土';
  const fmt = (t) => { const d = new Date(t + 9 * 3600e3); const p = (n) => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}(${W[d.getUTCDay()]}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; };
  const body = (s) => esc(s).replace(/&gt;&gt;(\d{1,4})/g, '<a href="#c$1" class="cm-anc" data-n="$1">&gt;&gt;$1</a>').replace(/\n/g, '<br>');
  const one = (c, cls = '') => `<div class="cm ${cls}" id="${cls ? '' : 'c' + c.no}" data-id="${c.id}"><div class="cm-h"><b>${c.no}</b>. <span class="cm-nm">${esc(c.name || '名無しのレコ速民')}</span> <span class="cm-dt">${fmt(c.created)} ID:${esc(c.uid || '')}</span></div><div class="cm-b">${body(c.body)}</div><div class="cm-f"><button type="button" data-a="reply" data-n="${c.no}">返信</button><button type="button" data-a="good">👍 <span>${c.good}</span></button><button type="button" data-a="bad">👎 <span>${c.bad}</span></button><button type="button" class="cm-rep" data-a="report">通報</button></div></div>`;
  function render() {
    cnt.textContent = data.length ? `（${data.length}件）` : '';
    list.innerHTML = data.length ? data.map((c) => one(c)).join('') : '<p class="cm-empty">まだコメントはありません。最初の一言をどうぞ。</p>';
    const pop = data.filter((c) => c.good - c.bad >= 3).sort((a, b) => (b.good - b.bad) - (a.good - a.bad)).slice(0, 3);
    top.innerHTML = pop.length ? `<h3 class="cm-sub">人気コメント</h3>${pop.map((c) => one(c, 'cm-pop')).join('')}` : '';
  }
  async function load() { try { const r = await fetch(`/api/comments?slug=${encodeURIComponent(slug)}`); data = (await r.json()).comments || []; render(); } catch { list.innerHTML = '<p class="cm-empty">コメントを読み込めませんでした。</p>'; } }
  // 画面に近づいたら読み込む（表示を遅くしない）
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); load(); } }, { rootMargin: '600px' }).observe(box);
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    if (b.dataset.a === 'reply') { const t = F.body; t.value = `${t.value ? t.value + '\n' : ''}>>${b.dataset.n}\n`; t.focus(); t.scrollIntoView({ block: 'center' }); return; }
    if (b.dataset.a === 'report' && !confirmReport()) return;
    const id = Number(b.closest('.cm').dataset.id); b.disabled = true;
    const r = await fetch('/api/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, kind: b.dataset.a }) }).then((r) => r.json()).catch(() => ({}));
    if (r.ok && b.dataset.a !== 'report') { const s = b.querySelector('span'); s.textContent = Number(s.textContent) + 1; const c = data.find((x) => x.id === id); if (c) c[b.dataset.a]++; }
    if (b.dataset.a === 'report') b.textContent = r.ok ? '通報しました' : '通報済み';
  });
  function confirmReport() { return true; }
  // >>番号にマウスを乗せると、そのコメントを小窓で表示
  let tip; box.addEventListener('mouseover', (e) => { const a = e.target.closest('.cm-anc'); if (!a) return; const c = data.find((x) => x.no === Number(a.dataset.n)); if (!c) return; tip = document.createElement('div'); tip.className = 'cm-tip'; tip.innerHTML = one(c, 'cm-pop'); const r = a.getBoundingClientRect(); tip.style.top = `${window.scrollY + r.bottom + 4}px`; tip.style.left = `${Math.max(8, r.left)}px`; document.body.appendChild(tip); });
  box.addEventListener('mouseout', (e) => { if (e.target.closest('.cm-anc') && tip) { tip.remove(); tip = null; } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = form.querySelector('button[type=submit]'); btn.disabled = true; msg.textContent = '送信中…';
    try { localStorage.setItem('reco_name', F.nm.value); } catch {}
    const r = await fetch('/api/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug, name: F.nm.value, body: F.body.value, hp: F.website.value }) }).then((r) => r.json()).catch(() => ({ error: '送信できませんでした' }));
    btn.disabled = false;
    if (r.ok) { msg.textContent = '書き込みました'; F.body.value = ''; await load(); const el = document.getElementById('c' + r.no); if (el) el.scrollIntoView({ block: 'center' }); }
    else msg.textContent = r.error || '送信できませんでした';
  });
  try { F.nm.value = localStorage.getItem('reco_name') || ''; } catch {}
})();
