// サムネの生存チェック（2026-12-17）。Chrome で https://reco-soku.com/ を開き、この中身を JavaScript として実行する。
// 結果の bad に出た記事は、記事内の確認済み画像・公式画像・Wikimedia Commons のパブリックドメイン写真に thumb を差し替える（Yahoo!の記事画像は使わない）
const pages=['/']; for(let i=2;i<=60;i++) pages.push('/page/'+i+'/'); const arts=new Map();
for (const p of pages){ const r=await fetch(p+'?nc='+Date.now()); if(!r.ok) break; const d=new DOMParser().parseFromString(await r.text(),'text/html');
 d.querySelectorAll('.th').forEach(th=>{ const href=(th.closest('li,article,div')?.querySelector('a[href^="/a/"]')||{}).getAttribute?.('href')||''; const img=th.querySelector('img'); const chain=img?[[img.getAttribute('src'),img.dataset.o],...(img.dataset.alt||'').split('|').filter(Boolean).map(x=>x.split('^'))].flat().filter(Boolean):[]; if(href&&!arts.has(href)) arts.set(href,chain); }); }
const test=u=>new Promise(res=>{const i=new Image(); i.referrerPolicy='no-referrer'; const t=setTimeout(()=>res(false),12000); i.onload=()=>{clearTimeout(t);res(i.naturalWidth>1)}; i.onerror=()=>{clearTimeout(t);res(false)}; i.src=u;});
const entries=[...arts.entries()]; const bad=[]; let k=0;
await Promise.all(Array.from({length:12},async()=>{ while(k<entries.length){ const [h,ch]=entries[k++]; let ok=false; for(const u of ch){ if(await test(u)){ok=true;break;} } if(!ok) bad.push(h); }}));
({articles:entries.length, bad});
