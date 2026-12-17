import json,re
R='/home/claude/repo/content/articles/20261217-mleague-%s.json'
AT={'1':{('白卓','南1局2本場'):'20:10:48',('黒卓','南1局'):'19:39:50',('黒卓','南1局2本場'):'19:52:12',('白卓','南4局'):'20:41:58'},
    '2':{('黒卓','南1局1本場'):'21:22:03',('黒卓','南2局'):'21:32:15',('黒卓','南2局1本場'):'21:36:28',('黒卓','南3局2本場'):'22:12:34',('白卓','東4局'):'21:43:05',('白卓','南3局2本場'):'22:23:58'}}
for s,g in [('torio-gyakuten','1'),('genta-chinitsu','1'),('setokuma-kkt','2'),('hinata-800','2')]:
    a=json.load(open(R%s))
    for c in a['clips']:
        if 'yaginuma' not in c['url']: continue
        m=re.match(r'\d\d:\d\d｜(白卓|黒卓) ([東南]\d局(?:\d+本場)?) ',c['note'])
        if m and (m[1],m[2]) in AT[g]: c.setdefault('scene',{})['at']=AT[g][(m[1],m[2])]
    json.dump(a,open(R%s,'w'),ensure_ascii=False,indent=1)
print('ok')
