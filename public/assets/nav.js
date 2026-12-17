// 続きから再開（#25）・片手ナビ（#27）・毎日来ると称号（#58）（運営者 2026-12-18）
(function () {
  var LS = window.localStorage; function get(k, d) { try { return JSON.parse(LS.getItem(k)) || d; } catch (e) { return d; } } function set(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var art = document.querySelector('article.art[data-slug]');
  function toast(html, ms) { var t = document.createElement('div'); t.className = 'rk-toast'; t.innerHTML = html; document.body.appendChild(t); setTimeout(function () { t.classList.add('on'); }, 30); setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 400); }, ms || 6000); return t; }
  // ---- 称号 ----
  var day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  var v = get('rk:visit', { last: '', streak: 0, total: 0 });
  var TIT = [[1, '見習い'], [3, '常連'], [7, 'エッッ評論家'], [14, 'スレの住人'], [30, 'レコ速マイスター'], [60, '殿堂入り']];
  function title(n) { var t = TIT[0][1]; TIT.forEach(function (x) { if (n >= x[0]) t = x[1]; }); return t; }
  if (v.last !== day) {
    var y = new Date(Date.now() + 9 * 3600e3 - 864e5).toISOString().slice(0, 10);
    var before = title(v.streak); v.streak = v.last === y ? v.streak + 1 : 1; v.total = (v.total || 0) + 1; v.last = day; set('rk:visit', v);
    var after = title(v.streak);
    if (v.streak > 1 && after !== before) setTimeout(function () { toast('<b>称号ゲット！</b>' + v.streak + '日連続で来てくれてありがとう。今日からあなたは<b>「' + after + '」</b>'); }, 1500);
    else if (v.streak > 1) setTimeout(function () { toast(v.streak + '日連続・称号「' + after + '」', 3500); }, 1500);
  }
  var hd = document.querySelector('.hd-in'); if (hd && v.streak) { var c = document.createElement('span'); c.className = 'rk-badge'; c.title = v.streak + '日連続（通算' + v.total + '日）'; c.textContent = v.streak + '日・' + title(v.streak); hd.appendChild(c); }
  // ---- 続きから再開 ----
  if (art) {
    var slug = art.dataset.slug, key = 'rk:rd:' + slug, saved = get(key, null);
    function pct() { var h = document.documentElement.scrollHeight - innerHeight; return h > 0 ? Math.round(scrollY / h * 100) : 0; }
    if (saved && saved.y > 600 && saved.p < 95 && !location.hash) {
      var t = toast('<button type="button" class="rk-resume">前回の続きから読む（' + saved.p + '%）</button>', 9000);
      t.querySelector('button').onclick = function () { scrollTo({ top: saved.y, behavior: 'smooth' }); t.remove(); };
    }
    var tm = 0; addEventListener('scroll', function () { clearTimeout(tm); tm = setTimeout(function () { var p = pct(); set(key, { y: scrollY, p: p, t: Date.now() }); set('rk:last', { s: slug, ti: art.dataset.title, p: p, t: Date.now() }); }, 800); }, { passive: true });
  } else {
    var last = get('rk:last', null); var main = document.querySelector('main');
    if (last && last.p > 5 && last.p < 95 && Date.now() - last.t < 7 * 864e5 && main) {
      var b = document.createElement('a'); b.className = 'rk-cont'; b.href = '/a/' + last.s + '/'; b.innerHTML = '<small>読みかけ（' + last.p + '%）</small><span></span>'; b.querySelector('span').textContent = last.ti; main.insertBefore(b, main.firstChild);
    }
  }
  // ---- 片手ナビ（スマホだけ） ----
  if (matchMedia('(max-width: 767px)').matches) {
    var nav = document.createElement('nav'); nav.className = 'rk-nav';
    var next = document.querySelector('.list-sec .list a[href^="/a/"]');
    nav.innerHTML = '<a href="/" aria-label="トップ">⌂<i>トップ</i></a><button type="button" data-k="up" aria-label="上へ">▲<i>上へ</i></button><button type="button" data-k="img" aria-label="次の画像">▼<i>次の画像</i></button>' + (art && next ? '<a href="' + next.getAttribute('href') + '" aria-label="次の記事">▶<i>次の記事</i></a>' : '<a href="/ero/" aria-label="エッッ">♥<i>エッッ</i></a>');
    document.body.appendChild(nav); document.body.classList.add('has-rknav');
    nav.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.k === 'up') return scrollTo({ top: 0, behavior: 'smooth' });
      var imgs = document.querySelectorAll('main a.img img, main .art-hero img, main .tag-hero img, main .clip img'); for (var i = 0; i < imgs.length; i++) { var r = imgs[i].getBoundingClientRect(); if (r.top > 70) { scrollTo({ top: scrollY + r.top - 60, behavior: 'smooth' }); return; } }
      scrollBy({ top: innerHeight * 0.8, behavior: 'smooth' }); });
  }
})();
