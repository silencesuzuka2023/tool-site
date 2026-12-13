# 記事内の画像URLを集めてダウンロードし、番号付きの一覧画像（コンタクトシート）を作る
# 使い方: python3 scripts/image_sheets.py <articlesディレクトリ> <出力ディレクトリ>
import json,glob,re,sys,os,urllib.request,subprocess
src,out=sys.argv[1],sys.argv[2]
os.makedirs(out+'/img',exist_ok=True)
urls=[]
for f in sorted(glob.glob(src+'/*.json')):
    a=json.load(open(f,encoding='utf-8'))
    done=set(a.get('approvedImages',[]))|set(a.get('rejectedImages',[]))
    for p in a.get('posts',[]):
        for u in re.findall(r'https?://\S+?\.(?:jpe?g|png|gif|webp)',p['text']):
            if u not in done and u not in urls: urls.append(u)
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
for s in range(0,len(files),16):
    args=['montage']
    for x in files[s:s+16]: args+=['-label',str(x['n']),x['file']+'[0]']
    args+=['-tile','4x4','-geometry','260x260+6+6','-pointsize','28',f"{out}/sheet_{s//16:02d}.jpg"]
    subprocess.run(args,check=False)
print(len(urls),'urls',len(files),'downloaded')
