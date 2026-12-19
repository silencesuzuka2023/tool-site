# Muse 1回目（佐々木74・仲林63・逢川76・多井66）の直し
import json,re,datetime as dt
R='/home/claude/repo/content/articles/20261218-mleague-%s.json'
G={'sasaki-asshou':1,'nakabayashi-gyakuten':1,'aikawa-saigyakuten':2,'tai-renchan':2}
WHITE={'mfcmleague1','EarthJets','AkasakaDrivens'}; BLACK={'shibuya_Abemas'}
def ctime(c):
    i=int(re.search(r'status/(\d+)',c['url']).group(1)); t=dt.datetime.fromtimestamp(((i>>22)+1288834974657)/1000,dt.timezone(dt.timedelta(hours=9))); return t.hour*3600+t.minute*60+t.second
def hms(s): return f'{s//3600:02d}:{s%3600//60:02d}:{s%60:02d}'
RES=re.compile(r'ナイス|アガリ|オール|ツモ|\d,\d00|浮上|着|ならず|1位|やった')
TITLE={'sasaki-asshou':'【朗報】佐々木寿人、岡田紗佳にリーチ一発裏の跳満直撃→わずか8局で50,900点の圧勝トップｗｗｗ',
 'nakabayashi-gyakuten':'【朗報】仲林圭、親跳ね6,000オールも二階堂亜樹に3回放銃→南3局に直撃でやり返してトップｗｗｗ',
 'tai-renchan':'【朗報】ラス目の多井隆晴、南3局の親で粘り一発混一色18,000を鈴木優に直撃→49,000点トップｗｗｗ'}
LEAD={'tai-renchan':'2026年12月18日のMリーグ第2試合（黒卓）。南2局まで19,900点のラス目だった多井隆晴が、南3局の親番で連荘。4本場で鈴木優からリーチ一発・中・混一色の18,000を直撃し、49,000点のトップ。試合は23時過ぎまで続いた。'}
XL={'sasaki-asshou':['魔王ｷﾀ','ホワイトバード','逃げ道無し'],'nakabayashi-gyakuten':['亜樹しゃーね','ドベマズ'],
    'aikawa-saigyakuten':['フギー','ああ逢川リーチかけてたのか'],'tai-renchan':['鈴木ｗｗｗｗ','優あぶねえなあ']}
UNXL={'sasaki-asshou':['まずいまずいまずい']}
SPEC={ # 個別の置き場所
 '2133877095814283438':{'tb':'黒卓','h':'東2局','kind':'result','g':1},
 '2133902239379173787':{'tb':'黒卓','h':'東4局','kind':'result','g':2},
 '2133890453481390200':{'kind':'pre','g':2},
 '2133876362511569363':{'tb':'白卓','h':'南4局','g':1},
 '2133904968197489011':{'tb':'白卓','h':'南4局2本場','at':'21:38:50','g':2},
 '2133877730823557393':{'tb':'白卓','h':'南4局','kind':'result','g':1},
 '2133899056711975166':{'tb':'白卓','h':'南4局','g':2},
 '2133896047047131417':{'tb':'白卓','h':'南2局1本場','kind':'result','g':2},
 '2133882208368853449':{'kind':'pre','g':2},
 '2133890298850029943':{'kind':'pre','g':2},
 '2133918080552354149':{'tb':'黒卓','h':'南3局4本場','at':'22:29:30','g':2},
}
for s,g in G.items():
    f=R%s; a=json.load(open(f))
    if s in TITLE: a['title']=TITLE[s]
    if s in LEAD: a['lead']=LEAD[s]
    cards=[]
    for c in a['clips']:
        if 'yaginuma' in c['url']:
            m=re.match(r'\d\d:\d\d｜(白卓|黒卓) ([東南]\d局(?:\d+本場)?) ',c.get('note',''))
            if m and c.get('scene',{}).get('g',g)==g: cards.append((ctime(c),m[1],m[2]))
    out=[]
    for c in a['clips']:
        i=re.search(r'status/(\d+)',c['url']).group(1); by=c.get('by'); t=ctime(c)
        if i in SPEC:
            sp=dict(SPEC[i]); gg=sp.pop('g')
            if gg!=g: continue
            c['scene']={**sp,'g':g}; out.append(c); continue
        if by in WHITE or by in BLACK:
            tb='白卓' if by in WHITE else '黒卓'
            gg=(1 if t<20*3600+5*60 else 2) if tb=='白卓' else (1 if t<20*3600+30*60 else 2)
            if gg!=g: continue
            sc=c.setdefault('scene',{}); sc['g']=g
            if sc.get('kind') in ('pre','post'): sc['tb']=tb; out.append(c); continue
            sc['tb']=tb
            nt=c.get('note','')
            if RES.search(nt) and 'テンパイ' not in nt:
                prev=[k for k in cards if k[1]==tb and k[0]<=t and t-k[0]<=420]
                if prev: c['scene']={'tb':tb,'h':prev[-1][2],'kind':'result','g':g}
        out.append(c)
    a['clips']=out
    def pt(p):
        m=re.search(r'(\d\d):(\d\d):(\d\d)',p['date']); return int(m[1])*3600+int(m[2])*60+int(m[3])
    CUT={'aikawa-saigyakuten':(20*3600+22*60+30,None),'nakabayashi-gyakuten':(None,20*3600+27*60)}
    if s in CUT:
        lo,hi=CUT[s]; a['posts']=[p for p in a['posts'] if p['no']==1 or ((lo is None or pt(p)>=lo) and (hi is None or pt(p)<=hi))]; a['res']=len(a['posts'])
    FOC={'sasaki-asshou':'白卓','nakabayashi-gyakuten':'黒卓','aikawa-saigyakuten':'白卓','tai-renchan':'黒卓'}[s]
    for c in a['clips']:
        if 'yaginuma' in c['url'] and '対局者（試合開始）' in c.get('note','') and FOC not in c['note']:
            c['scene']={'tb':'黒卓' if FOC=='白卓' else '白卓','h':'東1局','g':g}
    for p in a['posts']:
        if '日吉の絶叫' in p['text'] and p.get('style'): p.pop('style')
        if any(k in p['text'] for k in XL.get(s,[])) and len(p['text'])<40: p['style']='xl'
        if any(k in p['text'] for k in UNXL.get(s,[])) and p.get('style')=='xl': p['style']='red'
    json.dump(a,open(f,'w'),ensure_ascii=False,indent=1)
    print(s,len(out))
