import json,re
R='/home/claude/repo/content/articles/20261218-mleague-%s.json'
AT={'1':{('白卓','南1局'):'19:38:00',('白卓','南3局'):'19:44:14',('黒卓','南3局1本場'):'20:16:40',('黒卓','南1局1本場'):'20:01:17',('黒卓','東2局1本場'):'19:27:20'},'2':{('白卓','南4局1本場'):'21:31:02',('白卓','南4局2本場'):'21:39:02',('黒卓','南3局4本場'):'22:27:52'}}
for s,g in [('sasaki-asshou','1'),('nakabayashi-gyakuten','1'),('aikawa-saigyakuten','2'),('tai-renchan','2')]:
    a=json.load(open(R%s))
    for c in a['clips']:
        if 'yaginuma' not in c['url']: continue
        m=re.match(r'\d\d:\d\d｜(白卓|黒卓) ([東南]\d局(?:\d+本場)?) ',c['note'])
        if m and (m[1],m[2]) in AT[g]: c.setdefault('scene',{})['at']=AT[g][(m[1],m[2])]
    json.dump(a,open(R%s,'w'),ensure_ascii=False,indent=1)
print('ok')
