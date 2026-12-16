// 画像だけ縦スワイプ（2026-12-17 運営者が選んだ新機能1）。画像を全画面で1枚ずつ、その画像への反応レスを字幕のように出す
(function () {
  var btn = document.querySelector('.sw-open'), el = document.getElementById('sw-data'); if (!btn || !el) return;
  var d; try { d = JSON.parse(el.textContent); } catch (e) { return; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var box, io;
  function close(back) { if (!box) return; box.remove(); box = null; document.documentElement.classList.remove('sw-lock'); if (io) io.disconnect(); if (back !== false && history.state && history.state.sw) history.back(); }
  function open() {
    var n = d.slides.length;
    box = document.createElement('div'); box.className = 'sw';
    box.innerHTML = '<div class="sw-bar"><span class="sw-c">1 / ' + n + '</span><button type="button" class="sw-x" aria-label="閉じる">×</button></div><div class="sw-list">' +
      d.slides.map(function (s, i) {
        return '<section class="sw-s" data-i="' + i + '"><img src="' + esc(s.u) + '" data-o="' + esc(s.o) + '" alt="" loading="' + (i < 2 ? 'eager' : 'lazy') + '" referrerpolicy="no-referrer" onerror="if(this.dataset.o&&this.src!==this.dataset.o){this.src=this.dataset.o}else{this.closest(\'.sw-s\').remove()}">' +
          '<div class="sw-rx">' + s.rx.map(function (t, k) { return '<p style="--k:' + k + '">' + esc(t) + '</p>'; }).join('') + '</div>' +
          '<a class="sw-go" href="#r' + s.no + '">このレスへ</a></section>';
      }).join('') +
      (d.next ? '<section class="sw-s sw-end"><p>次のエッッ記事</p><a href="/a/' + esc(d.next.s) + '/"><img src="' + esc(d.next.u) + '" alt="" loading="lazy" referrerpolicy="no-referrer"><b>' + esc(d.next.t) + '</b></a><button type="button" class="sw-back">記事に戻る</button></section>' : '') + '</div>';
    document.body.appendChild(box); document.documentElement.classList.add('sw-lock');
    history.pushState({ sw: 1 }, '');
    box.querySelector('.sw-x').onclick = function () { close(); };
    var bk = box.querySelector('.sw-back'); if (bk) bk.onclick = function () { close(); };
    box.querySelectorAll('.sw-go').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); var h = a.getAttribute('href'); close(); setTimeout(function () { location.hash = h; }, 60); }; });
    var c = box.querySelector('.sw-c');
    io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); var i = en.target.getAttribute('data-i'); if (i !== null) c.textContent = (+i + 1) + ' / ' + n; } }); }, { root: box.querySelector('.sw-list'), threshold: 0.6 });
    box.querySelectorAll('.sw-s').forEach(function (s) { io.observe(s); });
  }
  btn.addEventListener('click', open);
  window.addEventListener('popstate', function () { if (box) close(false); });
  document.addEventListener('keydown', function (e) { if (box && e.key === 'Escape') close(); });
})();
