import json,re,sys
TH='/home/claude/databranch/data/threads/'
K=[1797574099,1797589065,1797591903,1797595605,1797599586]
P=[]
for k in K:
    for p in json.load(open(TH+f'mj_{k}.json'))['posts']:
        m=re.search(r'12/18.*?(\d\d):(\d\d):(\d\d)',p['date'])
        if m: P.append((int(m[1])*3600+int(m[2])*60+int(m[3]),p['text'].replace('\n',' ')))
P.sort()
def hm(s): return f'{s//3600:02d}:{s%3600//60:02d}:{s%60:02d}'
a,b,kw=sys.argv[1],sys.argv[2],sys.argv[3]
ts=lambda x:int(x[:2])*3600+int(x[3:5])*60+int(x[6:8])
for t,x in P:
    if ts(a)<=t<=ts(b) and re.search(kw,x): print(hm(t),x[:70])
