const u=process.argv[2];const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 (compatible; reco-soku-check/1.0)'}});const h=await r.text();
for (const m of h.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,60}?)<\/a>/gi)){const t=m[2].replace(/<[^>]+>/g,'').trim();if(/メール|mail|About|問い|相互|form|message/i.test(t+' '+m[1]))console.log(t.slice(0,20),m[1]);}
