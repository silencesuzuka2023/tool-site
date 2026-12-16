// 一覧の「コメント(件数)」を埋める。押すと記事のコメント欄へ
(function () {
  var els = document.querySelectorAll('.cm-l[data-s]'); if (!els.length) return;
  var s = [].map.call(els, function (e) { return e.getAttribute('data-s'); });
  fetch('/api/counts?s=' + s.join(',')).then(function (r) { return r.json(); }).then(function (c) {
    els.forEach(function (e) { var n = c[e.getAttribute('data-s')] || 0; e.querySelector('b').textContent = n; if (n) e.classList.add('has'); });
  }).catch(function () {});
  // 読者がエッッボタンを押した数（記事ごとの合計）。0件なら出さない
  var rx = document.querySelectorAll('.bd-ero[data-rx]');
  var ids = []; rx.forEach(function (e) { var k = e.getAttribute('data-rx'); if (ids.indexOf(k) < 0) ids.push(k); });
  for (var i = 0; i < ids.length; i += 80) fetch('/api/react?sums=' + ids.slice(i, i + 80).join(',')).then(function (r) { return r.json(); }).then(function (c) {
    rx.forEach(function (e) { var n = c[e.getAttribute('data-rx')]; if (n >= 10) { e.querySelector('i').textContent = n; e.hidden = false; } });
  }).catch(function () {});
  document.addEventListener('click', function (ev) {
    var e = ev.target.closest && ev.target.closest('.cm-l'); if (!e) return;
    ev.preventDefault(); location.href = '/a/' + e.getAttribute('data-s') + '/#comments';
  });
})();
