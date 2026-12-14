// 記事の中で「次の画像つきレス」へ飛ぶボタン（2026-12-15 運営者の指示）
(function () {
  var L = [].slice.call(document.querySelectorAll('.res')).filter(function (r) { return r.querySelector('a.img, video, iframe, .yt, .vid'); });
  if (L.length < 2) return;
  var b = document.createElement('button');
  b.className = 'nx-img'; b.type = 'button';
  document.body.appendChild(b);
  function next() { var y = 70; for (var i = 0; i < L.length; i++) if (L[i].getBoundingClientRect().top > y + 4) return i; return -1; }
  function upd() { var i = next(); if (i < 0) { b.hidden = true; return; } b.hidden = false; b.innerHTML = '次の画像 ▼<small>' + (L.length - i) + '</small>'; }
  b.addEventListener('click', function () { var i = next(); if (i < 0) return; var t = L[i].getBoundingClientRect().top + window.pageYOffset - 60; window.scrollTo({ top: t, behavior: 'smooth' }); });
  var tm; window.addEventListener('scroll', function () { clearTimeout(tm); tm = setTimeout(upd, 80); }, { passive: true });
  upd();
})();
