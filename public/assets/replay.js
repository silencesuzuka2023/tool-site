// Mリーグ「スレで追体験」（2026-12-17 運営者が選んだ新機能6）。主役の卓の局・画像・レスを、レスの時刻どおりに早送りで流す
(function () {
  var btn = document.querySelector('.rp-open'); if (!btn) return;
  function events() {
    var all = document.querySelectorAll('.taku-h, .kyoku-h, .clip, .res'); var ev = [], on = false, t = 0;
    for (var i = 0; i < all.length; i++) { var e = all[i];
      if (e.classList.contains('taku-h')) { if (e.classList.contains('side')) break; on = true; continue; }
      if (!on || e.closest('.sw, .recap')) continue;
      if (e.classList.contains('kyoku-h')) { if (/^振り返り|^資料編/.test(e.textContent)) break; ev.push({ k: 'h', e: e, t: t }); continue; }
      if (e.classList.contains('clip')) { ev.push({ k: 'c', e: e, t: t }); continue; }
      var m = (e.querySelector('.rh') || {}).textContent; m = m && m.match(/(\d\d):(\d\d):(\d\d)(?:\.(\d\d))?/);
      if (m) { var nt = (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000 + (+(m[4] || 0)) * 10; if (nt > t) t = nt; ev.push({ k: 'r', e: e, t: nt }); }
    }
    return ev;
  }
  var box, timer, idx = 0, ev = [], speed = 30, paused = false, clockT = 0;
  function fmt(ms) { var s = Math.floor(ms / 1000); return ('0' + Math.floor(s / 3600)).slice(-2) + ':' + ('0' + Math.floor(s / 60) % 60).slice(-2) + ':' + ('0' + s % 60).slice(-2); }
  function add(node) { var f = box.querySelector('.rp-feed'); f.appendChild(node); while (f.children.length > 80) f.removeChild(f.firstChild); f.scrollTop = f.scrollHeight; }
  function step() {
    if (!box || paused) return; if (idx >= ev.length) { box.querySelector('.rp-h').textContent = '試合終了'; return; }
    var x = ev[idx++], wait = 120;
    if (x.k === 'h') { box.querySelector('.rp-h').textContent = x.e.textContent.replace(/\d+枚・\d+レス.*/, ''); var h = document.createElement('div'); h.className = 'rp-kh'; h.textContent = x.e.textContent; add(h); wait = 1600; }
    else if (x.k === 'c') { var c = x.e.cloneNode(true); c.querySelectorAll('.clip-by').forEach(function (b) { b.remove(); }); c.className = 'rp-clip'; add(c); wait = 2600; }
    else { var r = document.createElement('div'); r.className = 'rp-r'; var b = x.e.querySelector('.rb'); r.innerHTML = b ? b.outerHTML : ''; add(r);
      var nx = ev[idx]; if (nx && nx.k === 'r' && nx.t > x.t) wait = Math.max(60, Math.min(2500, (nx.t - x.t) / speed)); else wait = 80; }
    if (x.t) { clockT = x.t; box.querySelector('.rp-t').textContent = fmt(clockT); }
    var p = box.querySelector('.rp-p'); p.style.width = (idx / ev.length * 100) + '%';
    timer = setTimeout(step, wait);
  }
  function close() { clearTimeout(timer); if (box) box.remove(); box = null; document.documentElement.classList.remove('sw-lock'); }
  btn.addEventListener('click', function () {
    ev = events(); if (!ev.length) return; idx = 0; paused = false;
    box = document.createElement('div'); box.className = 'rp';
    box.innerHTML = '<div class="rp-bar"><b class="rp-h">再生中</b><span class="rp-t"></span><span class="rp-sp">' + [10, 30, 60].map(function (v) { return '<button type="button" data-v="' + v + '"' + (v === speed ? ' class="on"' : '') + '>' + v + '倍</button>'; }).join('') + '</span><button type="button" class="rp-pause">一時停止</button><button type="button" class="rp-x" aria-label="閉じる">×</button></div><div class="rp-pw"><i class="rp-p"></i></div><div class="rp-feed"></div>';
    document.body.appendChild(box); document.documentElement.classList.add('sw-lock');
    box.querySelector('.rp-x').onclick = close;
    box.querySelector('.rp-pause').onclick = function () { paused = !paused; this.textContent = paused ? '再生' : '一時停止'; if (!paused) step(); else clearTimeout(timer); };
    box.querySelectorAll('.rp-sp button').forEach(function (b) { b.onclick = function () { speed = +b.getAttribute('data-v'); box.querySelectorAll('.rp-sp button').forEach(function (z) { z.classList.toggle('on', z === b); }); }; });
    step();
  });
  document.addEventListener('keydown', function (e) { if (box && e.key === 'Escape') close(); });
})();
