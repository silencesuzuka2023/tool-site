# 使い方: python3 scripts/mlx_ids.py ops/mleague/x_2026-12-15.json < "user:id" の行
import json,sys,datetime,re
NG=re.compile(r'football|soccer|pokeca|pokemon|baseball|boatrace|basket|gekisaka|LOTTE|sports$',re.I)
p=sys.argv[1]; d=json.load(open(p)); have={x['u'] for x in d['posts']}; n=0
for line in sys.stdin:
    line=line.strip()
    if ':' not in line or line.startswith('N='): continue
    u,i=line.split(':',1)
    if NG.search(u): continue
    url=f'https://x.com/{u}/status/{i}'
    if url in have: continue
    ms=(int(i)>>22)+1288834974657
    t=(datetime.datetime.fromtimestamp(ms/1000,datetime.timezone.utc)+datetime.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M')
    d['posts'].append({'u':url,'time':t,'n':1,'t':'（Xのメディア検索で取得。本文は埋め込みで確認）','src':'media'}); have.add(url); n+=1
d['posts'].sort(key=lambda x:x['time'])
json.dump(d,open(p,'w'),ensure_ascii=False,indent=1); print('added',n,'total',len(d['posts']))
