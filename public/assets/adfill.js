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
    return a;
  }
  function run(list) {
    if (!list || !list.length) return;
    var i = Math.floor(Math.random() * list.length);
    document.querySelectorAll('.ad[data-slot]').forEach(function (el) {
      if (SLOTS.indexOf(el.dataset.slot) < 0 || !empty(el)) return;
      var box = document.createElement('div'); box.className = 'adfb-box';
      box.appendChild(card(list[i++ % list.length]));
      if (el.dataset.slot !== 'side-sticky') box.appendChild(card(list[i++ % list.length]));
      el.appendChild(box);
    });
  }
  setTimeout(function () {
    if (Array.isArray(window.__FB)) { if (window.__FB.length) run(window.__FB); return; }
    fetch('/fb.json').then(function (r) { return r.json(); }).then(run).catch(function () {});
  }, 4500);
})();
