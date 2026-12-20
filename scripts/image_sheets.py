# 記事内の画像URLを集めてダウンロードし、番号付きの一覧画像（コンタクトシート）を作る
# 使い方: python3 scripts/image_sheets.py <articlesディレクトリ> <出力ディレクトリ>
import json,glob,re,sys,os,urllib.request,subprocess
import html as html_lib
src,out=sys.argv[1],sys.argv[2]
# 2026-12-20：毎回全記事を見て5分以上かかり GitHub の予算を使い切りそうになったため、直近3日の記事だけ見る（下書きは全部）
import datetime
_lim=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=3)).isoformat()
def recent(a,f):
    if '/drafts/' in f: return True
    try: return datetime.datetime.fromisoformat(a.get('updatedAt') or a.get('publishedAt','')).astimezone(datetime.timezone.utc).isoformat()>=_lim
    except Exception: return True
os.makedirs(out+'/img',exist_ok=True)
urls=[]
for f in sorted(glob.glob(src+'/*.json')+glob.glob(os.path.join(os.path.dirname(src.rstrip('/')),'drafts','*.json'))):
    a=json.load(open(f,encoding='utf-8'))
    if not recent(a,f): continue
    done=set(a.get('approvedImages',[]))|set(a.get('rejectedImages',[]))
    for p in [{'text':' '.join(a.get('source',{}).get('images',[]))}]+a.get('posts',[])+[x for sc in a.get('scenes',[]) for x in ([sc['head']] if sc.get('head') else [])+sc.get('posts',[])]:
        for u in [('h'+x if x.startswith('ttp') else 'https'+x if x.startswith('://') else x) for x in re.findall(r'(?:h?ttps?|(?<![\w.:/])):\/\/(?:(?!h?ttps?://)[^\s"<>])+',p['text']) if re.search(r'\.(jpe?g|png|gif|webp)(:(orig|large|medium|small))?(\?.*)?$',x,re.I) or re.search(r'\.mp4(\?.*)?$',x,re.I)]:
            if u not in done and u not in urls: urls.append(u)
# サムネの候補を探す（画像のない記事だけ。2026-12-20 運営者「吹き出しと集中線のサムネは二度とやらないで。ちゃんと適切な画像探してきて」）
# ・元記事（newsUrl、無ければ >>1 の中の 5ch 以外のURL）の og:image / twitter:image と、Yahoo!ニュースは本文の写真（amd-img）
# ・サイト共通の既定画像（ロゴ・ogp_default 等）は除く
# ・元記事が無い雑談スレは、記事の thumbQuery の言葉で Wikimedia Commons を検索した写真
# 候補は全部シートに載せ、review/thumbs.json に {slug: [候補…]} で書く（目で見て thumb に入れる）
UA={'User-Agent':'Mozilla/5.0'}
WMUA={'User-Agent':'reco-soku-thumbs/1.0 (https://reco-soku.com/; contact@reco-soku.com)'}  # Wikimedia の決まり：連絡先入りの UA
DEF=re.compile(r'ogp_default|og_image|/common/|logo|noimage|no_image|default|blank|icon|favicon|/site/|share\.png|ogp\.png$',re.I)
def get(u,n=800_000):
    return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=20).read(n).decode('utf-8','ignore')
def metas(html):
    r=[]
    for k in ('og:image','twitter:image','twitter:image:src'):
        for rx in (r'<meta[^>]+(?:property|name)=["\']'+k+r'["\'][^>]+content=["\']([^"\']+)', r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']'+k+r'["\']'):
            m=re.search(rx,html)
            if m: r.append(html_lib.unescape(m.group(1)))
    return r
def commons(q,n=6):
    api='https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit='+str(n)+'&prop=imageinfo&iiprop=url|mime&iiurlwidth=800&gsrsearch='+urllib.parse.quote(q+' filetype:bitmap')
    import time; time.sleep(3)  # Commons は連続で叩くと 429 になる
    j=json.loads(urllib.request.urlopen(urllib.request.Request(api,headers=WMUA),timeout=20).read(3_000_000).decode('utf-8','ignore'))
    pages=sorted((j.get('query') or {}).get('pages',{}).values(),key=lambda x:x.get('index',0))
    return ['https://commons.wikimedia.org/wiki/Special:FilePath/'+urllib.parse.quote(pg['title'].split(':',1)[1].replace(' ','_'))+'?width=800' for pg in pages if pg.get('imageinfo') and 'image/' in pg['imageinfo'][0].get('mime','')]
import urllib.parse
thumbs={}
for f in sorted(glob.glob(src+'/*.json')+glob.glob(os.path.join(os.path.dirname(src.rstrip('/')),'drafts','*.json'))):
    a=json.load(open(f,encoding='utf-8'))
    if not recent(a,f): continue
    if a.get('thumb') or a.get('approvedImages') or any(c.get('img') for c in a.get('clips',[])): continue
    cands=[]
    pages=[a['newsUrl']] if a.get('newsUrl') and not re.search(r'5ch\.|2ch\.',a['newsUrl']) else []
    if not pages:
        t=json.dumps(a.get('source',''),ensure_ascii=False)+' '+((a.get('posts') or [{}])[0].get('text',''))
        pages=[u for u in re.findall(r'https?://[^\s"\\<>]+',t) if not re.search(r'5ch\.|2ch\.|imgur|twimg|x\.com|twitter',u)][:2]
    for pg in pages:
        try:
            html=get(pg)
            cands+=metas(html)
            if 'news.yahoo.co.jp' in pg: cands+=list(dict.fromkeys(re.findall(r'https://newsatcl-pctr\.c\.yimg\.jp/t/amd-img/[^"\'\s?]+',html)))[:4]
        except Exception as e: print('og NG',a['slug'],pg,e)
    cands=[c for c in dict.fromkeys(cands) if not DEF.search(c)]
    if a.get('thumbQuery'):
        for q in ([a['thumbQuery']] if isinstance(a['thumbQuery'],str) else a['thumbQuery']):
            try: cands+=commons(q)
            except Exception as e: print('commons NG',a['slug'],q,e)
    if cands:
        thumbs[a['slug']]=cands
        for c in cands:
            if c not in urls: urls.append(c)
    else: print('サムネ候補なし',a['slug'])
json.dump(thumbs,open(out+'/thumbs.json','w'),indent=1,ensure_ascii=False)
index=[]
for i,u in enumerate(urls):
    fn=f"{out}/img/{i:04d}"
    try:
        wm='wikimedia.org' in u
        if wm: import time; time.sleep(2)
        req=urllib.request.Request(u,headers=WMUA if wm else {'User-Agent':'Mozilla/5.0'})
        if re.search(r'\.mp4(\?.*)?$',u,re.I):
            # 動画：先頭から最大40MBを取り、全体から9コマを抜いた3x3の一覧を1枚にして確認する（2026-12-14 動画の掲載を開始）
            open(fn+'.mp4','wb').write(urllib.request.urlopen(req,timeout=60).read(40_000_000))
            try: dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',fn+'.mp4'],capture_output=True,text=True).stdout.strip() or 0)
            except Exception: dur=0
            if dur>0: subprocess.run(['ffmpeg','-v','error','-y','-i',fn+'.mp4','-vf',f'fps={9/dur:.5f},scale=320:-1,tile=3x3','-frames:v','1',fn+'.jpg'],check=False)
            if not os.path.exists(fn+'.jpg'): subprocess.run(['ffmpeg','-v','error','-y','-i',fn+'.mp4','-vf','thumbnail,scale=640:-1','-frames:v','1',fn+'.jpg'],check=False)
            index.append({'n':i,'url':u,'file':fn+'.jpg','video':True})
        else:
            open(fn,'wb').write(urllib.request.urlopen(req,timeout=20).read(6_000_000)); index.append({'n':i,'url':u,'file':fn})
    except Exception as e:
        index.append({'n':i,'url':u,'error':str(e)})
json.dump(index,open(out+'/index.json','w'),indent=1)
files=[x for x in index if 'file' in x]
PER=30  # 1枚のシートに30枚（6x5）
for s in range(0,len(files),PER):
    args=['montage']
    for x in files[s:s+PER]: args+=['-label',(f"{x['n']} 動画" if x.get('video') else str(x['n'])),x['file']+'[0]']
    args+=['-tile','6x5','-geometry','220x220+4+4','-pointsize','24',f"{out}/sheet_{s//PER:02d}.jpg"]
    subprocess.run(args,check=False)
print(len(urls),'urls',len(files),'downloaded')
