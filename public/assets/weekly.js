// 週間エッッ記事ランキング：読者がエッッボタンを押した数（直近7日・記事ごとの合計）で並べ替える。
// 押された記事が5本に届くまでは、ページに書いてあるスレ反応のランキングをそのまま出す。
(function () {
  var strips = document.querySelectorAll('.ero-rank[data-wk]'), page = document.getElementById('wk-ero');
  if (!strips.length && !page) return;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var GONE = 'onerror="var a=this.closest(\'a\');if(a)a.remove()"';
  var wk0;
  fetch('/api/react?week=1').then(function (r) { return r.json(); }).then(function (w) {
    wk0 = w; if (!w || (w.art || []).length < 5) throw 0; // 押された数が少ないうちは地図を読まない
    return fetch('/rxmap.json').then(function (r) { return r.json(); });
  }).then(function (map) {
    var arts = (wk0.art || []).filter(function (x) { return map[x.slug] && map[x.slug][3]; });
    if (arts.length < 5) return;
    function cell(x) {
      var m = map[x.slug];
      return '<a href="/a/' + x.slug + '/" title="' + esc(m[0]) + '"><span class="er-img"><img src="' + esc(m[3]) + '" alt="' + esc(m[1] || m[0]) + '" loading="lazy" referrerpolicy="no-referrer" ' + GONE + '></span><b class="er-no"></b><span class="er-n">エッッ' + x.n + '</span><span class="er-t">' + esc(m[0]) + '</span></a>';
    }
    strips.forEach(function (s) { var box = s.querySelector('.er-strip'); if (box) box.innerHTML = arts.slice(0, 20).map(cell).join(''); });
    if (page) {
      page.querySelector('.wk-art').innerHTML = arts.slice(0, 30).map(cell).join('');
      page.hidden = false;
      var fb = document.getElementById('wk-fb'); if (fb) fb.hidden = true;
    }
  }).catch(function () {});
})();
