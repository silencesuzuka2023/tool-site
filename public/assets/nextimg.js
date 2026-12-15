// 記事の中で「次の画像つきレス」へ飛ぶボタン（2026-12-15 運営者の指示）
(function () {
  var L = [].slice.call(document.querySelectorAll('.res, .clip')).filter(function (r) { return r.querySelector('a.img, video, iframe, .yt, .vid'); });
  if (L.length < 2) return;
  var b = document.createElement('button');
  b.className = 'nx-img'; b.type = 'button';
  document.body.appendChild(b);
  function next() { var y = 70; for (var i = 0; i < L.length; i++) if (L[i].getBoundingClientRect().top > y + 4) return i; return -1; }
  function upd() { var i = next(); if (i < 0) { b.hidden = true; return; } b.hidden = false; b.innerHTML = '次の画像 ▼<small>' + (L.length - i) + '</small>'; }
  // 位置はドラッグで動かせる（ブラウザに覚える）。初期位置は右上
  var P = null; try { P = JSON.parse(localStorage.getItem('reco-nx') || 'null'); } catch (e) {}
  function place(x, y) { x = Math.min(window.innerWidth - b.offsetWidth - 4, Math.max(4, x)); y = Math.min(window.innerHeight - b.offsetHeight - 4, Math.max(4, y)); b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.right = 'auto'; b.style.bottom = 'auto'; return [x, y]; }
  if (P) setTimeout(function () { place(P[0], P[1]); }, 0);
  var st = null, moved = false;
  function pt(e) { var t = e.touches ? e.touches[0] : e; return [t.clientX, t.clientY]; }
  function dn(e) { var p = pt(e), r = b.getBoundingClientRect(); st = [p[0], p[1], r.left, r.top]; moved = false; }
  function mv(e) { if (!st) return; var p = pt(e), dx = p[0] - st[0], dy = p[1] - st[1]; if (!moved && Math.abs(dx) + Math.abs(dy) < 8) return; moved = true; e.preventDefault(); P = place(st[2] + dx, st[3] + dy); }
  function upp() { if (st && moved) { try { localStorage.setItem('reco-nx', JSON.stringify(P)); } catch (e) {} } st = null; }
  b.addEventListener('mousedown', dn); b.addEventListener('touchstart', dn, { passive: true });
  window.addEventListener('mousemove', mv); window.addEventListener('touchmove', mv, { passive: false });
  window.addEventListener('mouseup', upp); window.addEventListener('touchend', upp);
  b.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; return; } var i = next(); if (i < 0) return; var t = L[i].getBoundingClientRect().top + window.pageYOffset - 60; window.scrollTo({ top: t, behavior: 'smooth' }); });
  var tm; window.addEventListener('scroll', function () { clearTimeout(tm); tm = setTimeout(upd, 80); }, { passive: true });
  upd();
})();
