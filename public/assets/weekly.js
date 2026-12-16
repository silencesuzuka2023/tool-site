// 週間エッッランキング：読者がエッッボタンを押した数（直近7日）で並べ替える。
// 押された数がまだ少ないうち（画像5枚未満）は、ページに書いてあるスレ反応のランキングをそのまま出す。
(function () {
  var strips = document.querySelectorAll('.ero-rank[data-wk]'), page = document.getElementById('wk-ero');
  if (!strips.length && !page) return;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var GONE = 'onerror="var a=this.closest(\'a\');if(a)a.remove()"';
  var wk0;
  fetch('/api/react?week=1').then(function (r) { return r.json(); }).then(function (w) {
    wk0 = w; if (!w || (w.img || []).length < 5) throw 0; // 押された数が少ないうちは地図を読まない
    return fetch('/rxmap.json').then(function (r) { return r.json(); });
  }).then(function (map) { var res = [wk0, map];
    var wk = res[0] || {}, map = res[1] || {};
    var imgs = (wk.img || []).filter(function (x) { return map[x.slug] && map[x.slug][2][x.no]; });
    var arts = (wk.art || []).filter(function (x) { return map[x.slug]; });
    if (imgs.length < 5) return;
    function cell(x, withTitle) {
      var m = map[x.slug], im = m[2][x.no];
      return '<a href="/a/' + x.slug + '/#r' + x.no + '" title="' + esc(m[0]) + '"><span class="er-img"><img src="' + esc(im[0]) + '" alt="' + esc(m[1] || m[0]) + '" loading="lazy" referrerpolicy="no-referrer" ' + GONE + '></span><b class="er-no"></b><span class="er-n">エッッ' + x.n + '</span>' + (withTitle ? '<span class="er-t">' + esc(m[0]) + '</span>' : '') + '</a>';
    }
    strips.forEach(function (s) {
      var box = s.querySelector('.er-strip'); if (!box) return;
      box.innerHTML = imgs.slice(0, 20).map(function (x) { return cell(x, false); }).join('');
      var h = s.querySelector('h2'); if (h && h.firstChild) h.firstChild.textContent = '今週のエッッ画像';
    });
    if (page) {
      page.querySelector('.wk-img').innerHTML = imgs.slice(0, 60).map(function (x) { return cell(x, true); }).join('');
      page.querySelector('.wk-art').innerHTML = arts.slice(0, 20).map(function (x) {
        var m = map[x.slug];
        return '<li><a href="/a/' + x.slug + '/">' + (m[3] ? '<img src="' + esc(m[3]) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '<span>' + esc(m[0]) + '</span><b>エッッ' + x.n + '</b></a></li>';
      }).join('');
      page.hidden = false;
      var fb = document.getElementById('wk-fb'); if (fb) fb.hidden = true;
    }
  }).catch(function () {});
})();
