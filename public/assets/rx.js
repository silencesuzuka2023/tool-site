// エッッ・草ボタン（画像のレスの下）。数は10以上になってから表示（少ないうちは数を出さない）。押した数はサーバー（D1）に保存し、同じ人は1回だけ
(function(){
  var box=document.querySelectorAll('.rx'); if(!box.length) return;
  var slug=box[0].getAttribute('data-s');
  var done={}; try{done=JSON.parse(localStorage.getItem('rx:'+slug)||'{}')}catch(e){}
  fetch('/api/react?slug='+encodeURIComponent(slug)).then(function(r){return r.json()}).then(function(list){
    (list||[]).forEach(function(x){var b=document.querySelector('.rx[data-n="'+x.no+'"] button[data-k="'+x.kind+'"] b'); if(b && x.n>=10) b.textContent=x.n;});
    // みんなの1枚目（#67）：エッッがいちばん押された画像を記事の先頭（ヒーロー）に。3以上押されてから
    var best=null;(list||[]).forEach(function(x){if(x.kind==='e'&&(!best||x.n>best.n))best=x;});
    var hero=document.querySelector('.art-hero img');
    if(best&&best.n>=3&&hero){var im=document.querySelector('#r'+best.no+' a.img img')||document.querySelector('[id="r'+best.no+'"] img');
      if(im&&im.src!==hero.src){hero.src=im.src;if(im.dataset.o)hero.dataset.o=im.dataset.o;hero.parentNode.href=im.src;}
      if(im&&!document.querySelector('.rk-top1')){var t=document.createElement('span');t.className='rk-top1';t.textContent='みんなの1枚目 エッッ'+best.n;hero.parentNode.appendChild(t);}}
  }).catch(function(){});
  box.forEach(function(el){ var no=el.getAttribute('data-n');
    el.querySelectorAll('button').forEach(function(btn){ var k=btn.getAttribute('data-k'); if(done[no+k]) btn.classList.add('on');
      btn.addEventListener('click',function(){ if(btn.classList.contains('on')) return; btn.classList.add('on','pop'); var b=btn.querySelector('b'); if(b.textContent) b.textContent=(+b.textContent)+1; done[no+k]=1; try{localStorage.setItem('rx:'+slug,JSON.stringify(done))}catch(e){}
        fetch('/api/react',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug:slug,no:+no,kind:k})}).catch(function(){}); });
    }); });
})();
