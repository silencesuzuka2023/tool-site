// 結果の瞬間の自動推定を、手で直した瞬間（clip.scene.at）と比べて採点する。node scripts/mleague_eval.mjs [記事slug...]
import fs from "fs"; const {scenes}=await import("./mleague_layout.mjs");
let errs=[];
for (const sl of (process.argv.slice(2).length ? process.argv.slice(2) : ["20261215-mleague-hagiwara-first-top","20261215-mleague-shirinashi-abemas-last"])) {
const a=JSON.parse(fs.readFileSync(new URL("../content/articles/"+sl+".json", import.meta.url)));
const man={}; for(const c of a.clips) if(c.scene&&c.scene.at) man[c.url]=c.scene.at;
const b=JSON.parse(JSON.stringify(a)); for(const c of b.clips) delete c.scene;
const {cs}=scenes(b,b.posts); for(const x of cs) if(man[x.c.url]) { const [H,M,S]=man[x.c.url].split(":").map(Number); const d=new Date(x.tw+9*3600e3); const mt=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),H-9,M,S); errs.push(Math.round((x.s.at-mt)/1000)); } }
console.log(process.env.MLW,process.env.MLP,process.env.MLD,"within20s:", errs.filter(e=>Math.abs(e)<=20).length+"/"+errs.length, errs.join(","));
