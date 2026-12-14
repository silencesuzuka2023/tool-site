# 記事内の画像URLを集めてダウンロードし、番号付きの一覧画像（コンタクトシート）を作る
# 使い方: python3 scripts/image_sheets.py <articlesディレクトリ> <出力ディレクトリ>
import json,glob,re,sys,os,urllib.request,subprocess
src,out=sys.argv[1],sys.argv[2]
os.makedirs(out+'/img',exist_ok=True)
urls=[]
for f in sorted(glob.glob(src+'/*.json')+glob.glob(os.path.join(os.path.dirname(src.rstrip('/')),'drafts','*.json'))):
    a=json.load(open(f,encoding='utf-8'))
    done=set(a.get('approvedImages',[]))|set(a.get('rejectedImages',[]))
    for p in a.get('posts',[])+[x for sc in a.get('scenes',[]) for x in ([sc['head']] if sc.get('head') else [])+sc.get('posts',[])]:
        for u in [('h'+x if x.startswith('ttp') else x) for x in re.findall(r'h?ttps?://(?:(?!h?ttps?://)[^\s"<>])+',p['text']) if re.search(r'\.(jpe?g|png|gif|webp)(:(orig|large|medium|small))?(\?.*)?$',x,re.I)]:
            if u not in done and u not in urls: urls.append(u)
# ニュース記事の代表画像（og:image）をサムネ候補にする
thumbs={}
for f in sorted(glob.glob(src+'/*.json')+glob.glob(os.path.join(os.path.dirname(src.rstrip('/')),'drafts','*.json'))):
    a=json.load(open(f,encoding='utf-8'))
    if a.get('thumb') or a.get('approvedImages') or not a.get('newsUrl'): continue
    try:
        req=urllib.request.Request(a['newsUrl'],headers={'User-Agent':'Mozilla/5.0'})
        html=urllib.request.urlopen(req,timeout=20).read(800_000).decode('utf-8','ignore')
        m=re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)',html) or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image',html)
        if m:
            thumbs[a['slug']]=m.group(1)
            if m.group(1) not in urls: urls.append(m.group(1))
    except Exception as e: print('og NG',a['slug'],e)
json.dump(thumbs,open(out+'/thumbs.json','w'),indent=1,ensure_ascii=False)
index=[]
for i,u in enumerate(urls):
    fn=f"{out}/img/{i:04d}"
    try:
        req=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'})
        open(fn,'wb').write(urllib.request.urlopen(req,timeout=20).read(6_000_000)); index.append({'n':i,'url':u,'file':fn})
    except Exception as e:
        index.append({'n':i,'url':u,'error':str(e)})
json.dump(index,open(out+'/index.json','w'),indent=1)
files=[x for x in index if 'file' in x]
PER=30  # 1枚のシートに30枚（6x5）
for s in range(0,len(files),PER):
    args=['montage']
    for x in files[s:s+PER]: args+=['-label',str(x['n']),x['file']+'[0]']
    args+=['-tile','6x5','-geometry','220x220+4+4','-pointsize','24',f"{out}/sheet_{s//PER:02d}.jpg"]
    subprocess.run(args,check=False)
print(len(urls),'urls',len(files),'downloaded')
