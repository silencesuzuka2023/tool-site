# 使い方: python3 scripts/mlx_merge.py ops/mleague/x_2026-12-15.json < lines
# 行: user/status/id|n|HH:MM(UTC)|likes|text
import json,sys,re
p=sys.argv[1]; d=json.load(open(p)); have={x['u'] for x in d['posts']}; byu={x['u']:x for x in d['posts']}
HOT=re.compile(r'跳満|倍満|三倍満|役満|数え|大逆転|トップ|ラス|放銃|インタビュー|勝利|満貫|ツモ|ロン|翻')
n=0
for line in sys.stdin:
    line=line.strip()
    if not line or '|' not in line: continue
    a=line.split('|'); 
    if len(a)<5: continue
    u='https://x.com/'+a[0]
    if u in have:
        x=byu.get(u)
        if x is not None and (not x.get('t') or x.get('src')=='media') and a[4]:
            x['t']=a[4]; x.pop('src',None); x['n']=int(a[1] or x.get('n') or 1); x['likes']=a[3]
            if HOT.search(a[4]): x['hot']=True
            n+=1
        continue
    hh,mm=(a[2] or '00:00').split(':'); t=f"2026-12-15T{(int(hh)+9)%24:02d}:{mm}"
    x={'u':u,'time':t,'n':int(a[1] or 1),'likes':a[3],'t':a[4]}
    if HOT.search(a[4]): x['hot']=True
    d['posts'].append(x); have.add(u); n+=1
json.dump(d,open(p,'w'),ensure_ascii=False,indent=1); print('added',n,'total',len(d['posts']))
