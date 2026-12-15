// 記事の右端の小さなシークバー（2026-12-15 運営者の指示）。つまみをドラッグ／バーをタップでその位置へ。画像つきレスの位置に印
(function () {
  var art = document.querySelector('.thread') || document.querySelector('.lv') || document.querySelector('article') || document.body;
  var bar = document.createElement('div'); bar.className = 'sk';
  var th = document.createElement('div'); th.className = 'sk-th'; bar.appendChild(th);
  document.body.appendChild(bar);
  function range() { var r = art.getBoundingClientRect(); var top = r.top + window.pageYOffset; return { top: top, len: Math.max(1, r.height - window.innerHeight * 0.5) }; }
  function marks() {
    [].slice.call(bar.querySelectorAll('.sk-m')).forEach(function (m) { m.remove(); });
    var g = range();
    [].slice.call(document.querySelectorAll('.res, .clip')).forEach(function (r) {
      if (!r.querySelector('a.img, video, iframe, .yt, .vid')) return;
      var p = (r.getBoundingClientRect().top + window.pageYOffset - g.top) / g.len; if (p < 0 || p > 1) return;
      var m = document.createElement('i'); m.className = 'sk-m'; m.style.top = (p * 100) + '%'; bar.appendChild(m);
    });
  }
  function upd() {
    var g = range(), p = (window.pageYOffset - g.top) / g.len;
    bar.style.opacity = p < -0.02 || p > 1.02 ? '0' : '';
    th.style.top = (Math.min(1, Math.max(0, p)) * 100) + '%';
  }
  function go(y) { var b = bar.getBoundingClientRect(), p = Math.min(1, Math.max(0, (y - b.top) / b.height)), g = range(); window.scrollTo(0, g.top + p * g.len); }
  var drag = false;
  function pos(e) { return (e.touches ? e.touches[0] : e).clientY; }
  function down(e) { drag = true; bar.classList.add('on'); go(pos(e)); e.preventDefault(); }
  function move(e) { if (drag) { go(pos(e)); e.preventDefault(); } }
  function up() { if (drag) { drag = false; bar.classList.remove('on'); } }
  bar.addEventListener('mousedown', down); bar.addEventListener('touchstart', down, { passive: false });
  window.addEventListener('mousemove', move); window.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('mouseup', up); window.addEventListener('touchend', up);
  window.addEventListener('scroll', upd, { passive: true });
  window.addEventListener('load', function () { marks(); upd(); });
  window.addEventListener('resize', function () { marks(); upd(); });
  setTimeout(function () { marks(); upd(); }, 1500);
  marks(); upd();
})();
