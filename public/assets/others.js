// 記事下「他のまとめサイトの新着」：読み終わった人向けに、提携先の見出しを最大5件（取れなければ枠ごと出さない）
(() => {
  const sec = document.querySelector('.others'); if (!sec) return;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  new IntersectionObserver(async (e, o) => {
    if (!e[0].isIntersecting) return; o.disconnect();
    try {
      const { items } = await fetch(`/api/others?g=${sec.dataset.g}`).then((r) => r.json());
      if (!items || !items.length) return;
      sec.querySelector('ul').innerHTML = items.map((x) => `<li class="row"><a href="/go?p=${encodeURIComponent(x.p)}&c=${sec.dataset.g}&u=${encodeURIComponent(x.u)}" rel="nofollow noopener" target="_blank">${x.img ? `<img class="th" src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span class="rt"><span class="ttl">${esc(x.t)}</span><span class="meta">${esc(x.site)}（外部サイト）</span></span></a></li>`).join('');
      sec.hidden = false;
    } catch {}
  }, { rootMargin: '400px' }).observe(sec);
})();
