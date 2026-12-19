// 忍者AdMax の枠が埋まらない（空白）ときに、商品カード（Yahoo!ショッピング・もしも経由）で埋める（2026-12-18 運営者「広告の画像がない」）
(function () {
  var SLOTS = ['article-mid', 'article-mid2', 'article-bottom', 'side-sticky', 'list-mid', 'home-mid'];
  function empty(el) {
    var ok = Array.prototype.some.call(el.querySelectorAll('iframe,img,ins,a'), function (x) { return x.offsetWidth > 50 && x.offsetHeight > 30; });
    return !ok;
  }
  function card(c) {
    var a = document.createElement('a');
    a.className = 'adfb'; a.href = c.u; a.target = '_blank'; a.rel = 'sponsored noopener';
    a.innerHTML = '<img alt="" loading="lazy" referrerpolicy="no-referrer"><span><b></b><em></em><small>PR・Yahoo!ショッピング</small></span>';
    a.querySelector('img').src = c.i; a.querySelector('b').textContent = c.n;
    a.querySelector('em').textContent = c.p ? '¥' + Number(c.p).toLocaleString('ja-JP') : '';
    a.querySelector('img').onerror = function () { a.remove(); };
    a.addEventListener('click', function () { try { navigator.sendBeacon('/api/shopclick', JSON.stringify({ s: (document.querySelector('article[data-slug]') || {}).dataset ? document.querySelector('article[data-slug]').dataset.slug : location.pathname, k: a.closest('.adfb-side') ? 'side' : 'fill', t: c.n.slice(0, 40) })); } catch (_) {} }); // 空き枠の商品カードのクリックも数える（2026-12-19）
    return a;
  }
  function run(list) {
    if (!list || !list.length) return;
    var i = Math.floor(Math.random() * list.length);
    document.querySelectorAll('.ad[data-slot]').forEach(function (el) {
      if (SLOTS.indexOf(el.dataset.slot) < 0 || el.dataset.slot === 'side-sticky' || !empty(el)) return;
      var box = document.createElement('div'); box.className = 'adfb-box';
      box.appendChild(card(list[i++ % list.length]));
      if (el.dataset.slot !== 'side-sticky') box.appendChild(card(list[i++ % list.length]));
      el.appendChild(box); el.classList.add('ad-fb');
    });
  }
  // パソコンの右の列：記事が続く限り商品カードを縦に並べる（2026-12-19 運営者）。AdMax が出ていてもその下に足す
  var SIDE = [], sp = 0, sbox = null;
  function sideFill() {
    var main = document.querySelector('main');
    if (!sbox || !main || !SIDE.length) return;
    // 記事の終わりまで。ただし一度に作るのは画面3つ先まで（スクロールに合わせて足す）
    var goal = Math.min(main.getBoundingClientRect().bottom, window.innerHeight * 4), n = 0;
    var end = function () { return sbox.lastChild ? sbox.lastChild.getBoundingClientRect().bottom : sbox.getBoundingClientRect().bottom; };
    while (end() < goal - 140 && n < 30 && sbox.children.length < 400) { sbox.appendChild(card(SIDE[sp++ % SIDE.length])); n++; }
  }
  function side(list) {
    var el = document.querySelector('.ad[data-slot="side-sticky"]'); if (!el || !list.length || el.querySelector('.adfb-side')) return;
    var seen = {}; list.forEach(function (c) { if (!seen[c.u]) { seen[c.u] = 1; SIDE.push(c); } });
    sbox = document.createElement('div'); sbox.className = 'adfb-box adfb-side'; el.appendChild(sbox); el.classList.add('ad-fb');
    var st = el.closest('.side-sticky'); if (st) st.classList.add('side-long');
    sideFill(); var t = 0; window.addEventListener('scroll', function () { if (!t) t = setTimeout(function () { t = 0; sideFill(); }, 300); }, { passive: true });
    window.addEventListener('load', sideFill);
  }
  setTimeout(function () {
    var own = Array.isArray(window.__FB) ? window.__FB : null;
    fetch('/fb.json').then(function (r) { return r.json(); }).catch(function () { return []; }).then(function (fb) {
      fb = fb || [];
      var main = own ? own : fb; if (main.length) run(main);
      if (window.innerWidth > 860) side((own || []).concat(fb.slice().sort(function () { return Math.random() - .5; })));
    });
  }, 4500);
})();
