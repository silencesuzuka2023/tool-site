# 記事内の画像URLを集めてダウンロードし、番号付きの一覧画像（コンタクトシート）を作る
# 使い方: python3 scripts/image_sheets.py <articlesディレクトリ> <出力ディレクトリ>
import json,glob,re,sys,os,urllib.request,subprocess
import html as html_lib
src,out=sys.argv[1],sys.argv[2]
os.makedirs(out+'/img',exist_ok=True)
urls=[]
for f in sorted(glob.glob(src+'/*.json')+glob.glob(os.path.join(os.path.dirname(src.rstrip('/')),'drafts','*.json'))):
    a=json.load(open(f,encoding='utf-8'))
    done=set(a.get('approvedImages',[]))|set(a.get('rejectedImages',[]))
    for p in [{'text':' '.join(a.get('source',{}).get('images',[]))}]+a.get('posts',[])+[x for sc in a.get('scenes',[]) for x in ([sc['head']] if sc.get('head') else [])+sc.get('posts',[])]:
        for u in [('h'+x if x.startswith('ttp') else 'https'+x if x.startswith('://') else x) for x in re.findall(r'(?:h?ttps?|(?<![\w.:/])):\/\/(?:(?!h?ttps?://)[^\s"<>])+',p['text']) if re.search(r'\.(jpe?g|png|gif|webp)(:(orig|large|medium|small))?(\?.*)?$',x,re.I) or re.search(r'\.mp4(\?.*)?$',x,re.I)]:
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
            og=html_lib.unescape(m.group(1))  # &amp; のままだと 400 になる（2026-12-16 産経で発生）
            thumbs[a['slug']]=og
            if og not in urls: urls.append(og)
    except Exception as e: print('og NG',a['slug'],e)
json.dump(thumbs,open(out+'/thumbs.json','w'),indent=1,ensure_ascii=False)
index=[]
for i,u in enumerate(urls):
    fn=f"{out}/img/{i:04d}"
    try:
        req=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'})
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
