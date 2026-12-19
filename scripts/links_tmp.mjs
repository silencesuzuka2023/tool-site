const u=process.argv[2];const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 (compatible; reco-soku-check/1.0)'}});const h=await r.text();
for (const m of h.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,60}?)<\/a>/gi)){const t=m[2].replace(/<[^>]+>/g,'').trim();if(/メール|mail|About|問い|相互|form|message/i.test(t+' '+m[1]))console.log(t.slice(0,20),m[1]);}
for (const m of new Set([...h.matchAll(/(?:blogcms\.jp\/livedoor\/|livedoor\.blogimg\.jp\/|blog\.livedoor\.jp\/)([a-z0-9_-]+)/gi)].map((x) => x[1]))) console.log('LDID', u, m);
for (const m of new Set(h.match(/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.(com|jp|net)/g) || [])) console.log('MAIL', u, m);
