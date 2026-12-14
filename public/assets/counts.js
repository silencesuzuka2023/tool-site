// 一覧の「コメント(件数)」を埋める。押すと記事のコメント欄へ
(function () {
  var els = document.querySelectorAll('.cm-l[data-s]'); if (!els.length) return;
  var s = [].map.call(els, function (e) { return e.getAttribute('data-s'); });
  fetch('/api/counts?s=' + s.join(',')).then(function (r) { return r.json(); }).then(function (c) {
    els.forEach(function (e) { var n = c[e.getAttribute('data-s')] || 0; e.querySelector('b').textContent = n; if (n) e.classList.add('has'); });
  }).catch(function () {});
  document.addEventListener('click', function (ev) {
    var e = ev.target.closest && ev.target.closest('.cm-l'); if (!e) return;
    ev.preventDefault(); location.href = '/a/' + e.getAttribute('data-s') + '/#comments';
  });
})();
