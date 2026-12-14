// 物販ボタンを、商品画像・値段つきのカードに差し替える（楽天の商品が取れたときだけ。取れなければボタンのまま）
(function () {
  document.querySelectorAll('.shop a.sb[data-q]').forEach(function (a) {
    fetch('/api/rk?q=' + encodeURIComponent(a.getAttribute('data-q'))).then(function (r) { return r.json(); }).then(function (it) {
      if (!it || !it.img) return;
      a.href = it.url; a.classList.add('sb-card');
      a.innerHTML = '<img src="' + it.img + '" alt="" loading="lazy"><span class="sc-t"></span><span class="sc-p">' + Number(it.price).toLocaleString() + '円</span><small>楽天で見る</small>';
      a.querySelector('.sc-t').textContent = it.name;
    }).catch(function () {});
  });
})();
