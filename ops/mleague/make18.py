import json, re, subprocess, datetime as dt, sys, os
R = '/home/claude/repo/content/articles/'
TH = '/home/claude/databranch/data/threads/'
D = '/home/claude/ml18/'
FULL = {'岡田': '岡田紗佳', '鈴木た': '鈴木たろう', '柴田': 'HIRO柴田', '佐々木': '佐々木寿人', '本田': '本田朋広', '仲林': '仲林圭', '白鳥': '白鳥翔', '亜樹': '二階堂亜樹',
        '逢川': '逢川恵夢', '伊達': '伊達朱里紗', '堀': '堀慎吾', '渡辺': '渡辺太', '瀬戸熊': '瀬戸熊直樹', '内川': '内川幸太郎', '多井': '多井隆晴', '鈴木優': '鈴木優'}
SEATS = {'白1': ['岡田', '鈴木た', '柴田', '佐々木'], '黒1': ['本田', '仲林', '白鳥', '亜樹'], '白2': ['逢川', '伊達', '堀', '渡辺'], '黒2': ['瀬戸熊', '内川', '多井', '鈴木優']}
TBN = {'白': '白卓', '黒': '黒卓'}
fmt = lambda v: f'{v:,}'
def ms_of(i): return (int(i) >> 22) + 1288834974657
def jst(i): return dt.datetime.fromtimestamp(ms_of(i) / 1000, dt.timezone(dt.timedelta(hours=9)))
def hms(s): return f'{s//3600:02d}:{s%3600//60:02d}:{s%60:02d}'
def tsec(t): return int(t[:2]) * 3600 + int(t[2:4]) * 60 + int(t[4:6])

IMG = {l.split('|')[0]: l.strip().split('|')[1] for l in open(D + 'yg.txt')}
IMG.setdefault('2133867604691566643', '')
POST = {l.split()[0]: list(map(int, l.split()[1:])) for l in open(D + 'post.txt')}
Y = []
for l in open(D + 'ybody.txt'):
    i, key, body = l.strip().split('|', 2)
    t = jst(i); Y.append({'id': i, 't': t.hour * 3600 + t.minute * 60 + t.second, 'key': key, 'body': body, 'img': IMG.get(i, '').split()})

def hlabel(h, hb): return h + (f'{hb}本場' if hb != '0' else '')
# 各局の開始時点の点数：前の局の結果カードの点数
SC = {}
for key in SEATS:
    prev = [25000] * 4; SC[key] = []
    for y in Y:
        if y['key'] != key: continue
        m = re.match(r'([東南]\d局) (\d+)本場', y['body'])
        if not m: continue
        SC[key].append((hlabel(m[1], m[2]), prev)); prev = POST[y['id']]

def ctx(key, h, v, focus):
    names = SEATS[key]
    if h == '東1局': return f'全員25,000点から。東家は{FULL[names[0]]}'
    m = re.match(r'([東南])(\d)局', h); dealer = names[int(m.group(2)) - 1]
    order = sorted(range(4), key=lambda i: -v[i]); top = order[0]; fi = names.index(focus); rk = order.index(fi) + 1
    s = f'{FULL[names[top]]}{fmt(v[top])}がトップ目。' if top != fi else f'{FULL[focus]}{fmt(v[fi])}でトップ目、2着目と{fmt(v[fi]-v[order[1]])}差。'
    if top != fi: s += f'{FULL[focus]}は{fmt(v[fi])}で{rk}着目（トップと{fmt(v[top]-v[fi])}差）。'
    if v[fi] < 0: s = s.replace(f'{FULL[focus]}は{fmt(v[fi])}', f'{FULL[focus]}は箱下{fmt(v[fi])}')
    if h.startswith('南4'): s = 'オーラス。' + s
    s += f'親は{FULL[dealer]}' if dealer != focus else f'{FULL[focus]}の親番'
    return s
def scoresline(key, v): return ' '.join(f'{FULL[n]}{fmt(x)}' for n, x in zip(SEATS[key], v))

def img(code):
    out = []
    for c in code.split():
        if c.startswith('p'): out.append(f'https://pbs.twimg.com/media/{c[1:]}')
        elif c.startswith('a'): i, f = c[1:].split('/'); out.append(f'https://pbs.twimg.com/amplify_video_thumb/{i}/img/{f}.jpg')
        elif c.startswith('e'): i, f = c[1:].split('/'); out.append(f'https://pbs.twimg.com/ext_tw_video_thumb/{i}/pu/img/{f}.jpg')
        elif c.startswith('u'): out.append(c[1:])
    return out
TEAM = {'shibuya_Abemas': '渋谷ABEMAS', 'SEGASAMMY_PNX': 'セガサミーフェニックス', 'mfcmleague1': 'KONAMI麻雀格闘倶楽部', 'BEAST_X_TEN': 'BEAST X', 'EarthJets': 'EARTH JETS',
        'AkasakaDrivens': '赤坂ドリブンズ', 'MLEAGUE_GAHO': 'Mリーグ画報', 'mleague_results': 'Mリーグ成績', 'm_league_jikkyo': 'Mリーグ実況',
        'nakada_official': '中田花奈', 'sakuraknights': 'KADOKAWAサクラナイツ', 'raiden_mleague': 'TEAM雷電', 'm_league_': 'Mリーグ公式', 'furinkazan_mj': 'EX風林火山',
        'mjnewsnet': '麻雀ウォッチ', 'kurosawasaki': '黒沢咲'}

def yclip(y):
    tb = TBN[y['key'][0]]; g = y['key'][1]; hh = hms(y['t'])[:5]
    c = {'url': f'https://x.com/yaginumatakao/status/{y["id"]}', 'by': 'yaginumatakao', 'img': img(' '.join('p' + x for x in y['img']))}
    b = y['body']
    if b == '試合開始': c['note'] = f'{hh}｜{tb} 第{g}戦 対局者（試合開始）'
    elif b == '終了': c['note'] = f'{hh}｜{tb} 第{g}戦 最終結果'
    else:
        m = re.match(r'([東南]\d局) (\d+)本場 (ロン|ツモ|流局)\s*(\S*)\s*(.*)', b)
        h = hlabel(m[1], m[2]); kind = m[3]; who = m[4]; yaku = m[5]
        if kind == '流局': c['note'] = f'{hh}｜{tb} {h} 流局（局の結果）'
        elif kind == 'ロン': a, bb = who.split('←'); c['note'] = f'{hh}｜{tb} {h} {FULL[a]}が{FULL[bb]}からロン（{yaku}）'
        else: c['note'] = f'{hh}｜{tb} {h} {FULL[who]}がツモ（{yaku}）'
    return c

def xclip(x):
    id_, u, t, typ, lk, text, im = x
    hh = f'{t[:2]}:{t[2:4]}'; text = text.strip()
    im = ' '.join(x for x in im.split() if 'HZyjVkzbcAIs94t' not in x)  # ドリブンズの毎回付く告知画像は外す
    c = {'url': f'https://x.com/{u}/status/{id_}', 'by': u, 'img': img(im)[:4]}
    if typ == 'V': c['video'] = True
    if u == 'm_league_jikkyo' and typ == 'V':
        m = re.search(r'【12/18 (\d)G ([東南]\d(?:-\d)?)】\s*(.*?)(?:\s*視聴は.*)?$', text)
        c['note'] = f'{hh}｜Mリーグ実況：{m.group(1)}G {m.group(2)} {m.group(3).strip()}' if m else f'{hh}｜Mリーグ実況：{text[:60]}'
    elif u in TEAM:
        tx = re.sub(r'\s+', ' ', text.replace('△', '')).strip()
        c['note'] = f'{hh}｜{TEAM[u]}：{tx[:70]}'
    elif typ == 'V' and len(im.split()) == 1 and im.startswith('e'):
        c['note'] = f'{hh}｜対局中'
        if text: c['cap'] = re.sub(r'\s*#\S+', '', text).strip()[:60]
        if not c.get('cap'): c.pop('cap', None)
        s2 = tsec(t) - 15; c['scene'] = {'at': hms(s2)}
    else:
        c['note'] = f'{hh}｜{re.sub(r"\s+", " ", text)[:70]}'
    return c

X = [l.rstrip('\n').split('|') for f in ['xa.txt', 'xb.txt'] if os.path.exists(D + f) for l in open(D + f) if l.count('|') >= 6]
seenx = set(); X2 = []
for x in X:
    if x[0] in seenx: continue
    seenx.add(x[0]); X2.append(x)
X = X2
CAPNG = re.compile(r'辞任しろ|頭じゃ|やる気ない|やるきない|やるきみせろ|やる気見せろ|金でもくれて|酷いわ|蹴ったり|オワタ|キャバクラ|入れ替え')
DROPX = set(l.split()[0] for l in open(D + 'dropx.txt')) if os.path.exists(D + 'dropx.txt') else set()

def ptime(p):
    m = re.search(r'(\d\d):(\d\d):(\d\d)', p['date']); return int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3])
TID = {6788: 1797557014, 6789: 1797574099, 6790: 1797589065, 6791: 1797591903, 6792: 1797595605, 6793: 1797599586, 6794: 1797606799}
def ttitle(n): return f'【プロ麻雀リーグ】Mリーグ Part{n}'
def turl(n): return f'https://egg.5ch.io/test/read.cgi/mj/{TID[n]}/'
PC = {}
def posts_of(n):
    if n in PC: return PC[n]
    f = TH + f'mj_{TID[n]}.json'; t = json.load(open(f))
    pk = set(json.loads(subprocess.run(['node', 'scripts/autopick.mjs', f], cwd='/home/claude/repo', capture_output=True, text=True).stdout)['picked'])
    PC[n] = [p for p in t['posts'] if p['no'] in pk]
    return PC[n]

G1P = re.compile(r'岡田|おかだ|紗佳|たろう|ゼウス|柴田|HIRO|佐々木|寿人|ひさと|本田|ほんだ|仲林|じゃが|白鳥|しらとり|亜樹|あき|二階堂')
G2P = re.compile(r'逢川|めぐむ|恵夢|伊達|だてこ|朱里紗|堀|ぽよ|ポヨ|渡辺|瀬戸熊|クマ|くま|KKT|内川|うっちー|多井|たかはる|鈴木優')
G1W = (18 * 3600 + 55 * 60, 20 * 3600 + 40 * 60)
G2W = (20 * 3600 + 10 * 60, 23 * 3600 + 15 * 60)
ART = {
 'sasaki-asshou': dict(key='白1', focus='佐々木', main=6790, parts=[6789, 6791], w=G1W, thumb='HZ0Lm3XakAAB8ks.jpg',
   title='【朗報】佐々木寿人、リーチ一発裏の跳満含む4回のアガリで50,900点の圧勝トップｗｗｗ',
   tags=['佐々木寿人', 'KONAMI麻雀格闘倶楽部', '岡田紗佳', 'KADOKAWAサクラナイツ', '鈴木たろう', '赤坂ドリブンズ', 'HIRO柴田', 'EARTH JETS', 'Mリーグ'],
   lead='2026年12月18日のMリーグ第1試合（白卓）。佐々木寿人が東場で2連続のアガリ、南1局には岡田紗佳からリーチ一発裏の跳満を直撃。4回のアガリで50,900点の圧勝トップ。'),
 'nakabayashi-gyakuten': dict(key='黒1', focus='仲林', main=6790, parts=[6789, 6791], w=G1W, thumb='HZ0UcPZbAAAQGpA.jpg',
   title='【朗報】仲林圭、二階堂亜樹に3回放銃して逆転される→南3局に直撃でやり返してトップｗｗｗ',
   tags=['仲林圭', 'U-NEXT Pirates', '二階堂亜樹', 'EX風林火山', '本田朋広', 'TEAM雷電', '白鳥翔', '渋谷ABEMAS', 'Mリーグ'],
   lead='2026年12月18日のMリーグ第1試合（黒卓）。親跳ねツモでリードした仲林圭が二階堂亜樹に3回放銃し、南1局1本場でトップを奪われる。南3局1本場に亜樹からリーチを直撃して逆転、オーラスもツモって38,000点のトップ。'),
 'aikawa-saigyakuten': dict(key='白2', focus='逢川', main=6791, parts=[6790, 6792], w=G2W, thumb='HZ0oAiPa8AA7YDL.jpg',
   title='【朗報】逢川恵夢、オーラス渡辺太の親満で逆転される→次の局で満貫直撃して再逆転トップｗｗｗ',
   tags=['逢川恵夢', 'EARTH JETS', '渡辺太', '赤坂ドリブンズ', '伊達朱里紗', 'KONAMI麻雀格闘倶楽部', '堀慎吾', 'KADOKAWAサクラナイツ', 'Mリーグ'],
   lead='2026年12月18日のMリーグ第2試合（白卓）。ずっとトップ目だった逢川恵夢が、オーラスで親の渡辺太に東・南・混一色の親満をツモられて逆転される。次の南4局2本場で渡辺から満貫を直撃し、44,800点で再逆転トップ。'),
 'tai-renchan': dict(key='黒2', focus='多井', main=6792, parts=[6791, 6793], w=G2W, thumb='HZ0yki3acAEFcWE.jpg',
   title='【朗報】多井隆晴、南3局の親で5本場まで粘る→一発・混一色の親跳ね直撃で49,000点トップｗｗｗ',
   tags=['多井隆晴', '渋谷ABEMAS', '鈴木優', 'U-NEXT Pirates', '瀬戸熊直樹', 'TEAM雷電', '内川幸太郎', 'EX風林火山', 'Mリーグ'],
   lead='2026年12月18日のMリーグ第2試合（黒卓）。南2局まで19,900点のラス目だった多井隆晴が、南3局の親番で連荘。4本場で鈴木優からリーチ一発・中・混一色の親跳ねを直撃し、49,000点のトップ。試合は23時過ぎまで続いた。'),
}
only = sys.argv[1:] or list(ART)
for slug in only:
    A = ART[slug]; key = A['key']; g = key[1]; w0, w1 = A['w']; tbn = TBN[key[0]]
    f = R + f'20261218-mleague-{slug}.json'
    a = json.load(open(f)) if os.path.exists(f) else {}
    def g1chat(p): return g == '2' and ptime(p) < 21 * 3600 + 15 * 60 and G1P.search(p['text']) and not G2P.search(p['text'])
    def g2chat(p): return g == '1' and ptime(p) > 20 * 3600 + 25 * 60 and key == '黒1' and False
    _ys = [y for y in Y if y['key'][1] == g]; _ends = {y['key']: y['t'] for y in _ys if y['body'] == '終了'}
    _oth = ('黒' if key[0] == '白' else '白') + g
    w1 = min(w1, max(_ends[key] + 600, _ends[_oth] + 120))
    posts = [p for p in posts_of(A['main']) if (p['no'] == 1 or w0 <= ptime(p) <= w1) and not g1chat(p)]
    for i, pt in enumerate(A['parts'], 1):
        for p in posts_of(pt):
            if p['no'] == 1 or not (w0 <= ptime(p) <= w1) or g1chat(p): continue
            q = {k: v for k, v in p.items() if k not in ('part', 'partTitle', 'dno')}
            q.update({'part': i, 'partTitle': ttitle(pt), 'dno': p['no'], 'no': i * 10000 + p['no']}); posts.append(q)
    posts = [p for p in posts if not re.search(r'MissAV|チンコ|ちんこ|ノーブラ', p['text'])]
    ys = [y for y in Y if y['key'][1] == g]
    clips = [yclip(y) for y in ys]
    for x in X:
        s = tsec(x[2])
        if not (w0 <= s <= w1 + (15 * 60 if g == '2' else 0)) or x[0] in DROPX: continue
        if g == '2' and G1P.search(x[5]) and not G2P.search(x[5]): continue
        if g == '1' and G2P.search(x[5]) and not G1P.search(x[5]): continue
        if CAPNG.search(x[5]): continue
        if re.search(r'J1リーグ|J2|明治安田|CUBE|FRIENDS|サッカー|JFA|U-18|百年構想|ラグビー|リーグワン|Bリーグ|バスケ|競馬|ボートレース|プリンスリーグ', x[5]): continue
        if x[3] == 'P' and x[1] not in TEAM and not re.search(r'Mリーグ|麻雀|M\.League|卓|局|ツモ|ロン|リーチ|' + '|'.join(FULL) , x[5]): continue
        clips.append(xclip(x))
    # 柳沼さん以外の結果動画は、対応するカードの3秒後に
    cards = []
    for y in ys:
        m = re.match(r'([東南]\d局) (\d+)本場 (ロン|ツモ)', y['body'])
        if m: cards.append((y['t'] - 45, TBN[y['key'][0]], hlabel(m[1], m[2])))
    for c in clips:
        if c.get('note', '').endswith('｜対局中'):
            ft = tsec(re.sub(r'\D', '', c['scene']['at'])) + 15
            best = min(cards, key=lambda k: abs(ft - 15 - k[0]))
            if abs(ft - 15 - best[0]) <= 50: c['scene'].update({'tb': best[1], 'h': best[2]})
    RESW = re.compile(r'くま|トルネード|ﾄﾙﾈｰﾄﾞ|クマ|KKT|ｋｋｔ|ｗｗ|ww|草|すげ|つえ|強|オール|倍満|跳満|ハネ|満貫|一発|裏|ツモ|ロン|和了|アガ|トップ|逆転|8000|12000|18000|24000|高い|高え|たけえ|でけ|でか|ｷﾀ|きた|キタ|ナイス|ないす')
    for c in clips:
        sc = c.get('scene')
        if sc is not None and sc.get('tb') and c.get('note', '').endswith('｜対局中') and RESW.search(c.get('cap', '')):
            c['scene'] = {'tb': sc['tb'], 'h': sc['h'], 'kind': 'result'}
    ends = {y['key']: y['t'] for y in ys if y['body'] == '終了'}
    starts = {y['key']: y['t'] for y in ys if y['body'] == '試合開始'}
    allend = max(ends.values()); foc_end = ends[key]
    def ctime(c):
        t = jst(re.search(r'status/(\d+)', c['url']).group(1)); return t.hour * 3600 + t.minute * 60 + t.second
    post_clips = []
    for c in clips:
        if 'yaginuma' in c['url']: c.setdefault('scene', {}); c['scene'].update({'tb': TBN[[y for y in ys if y['id'] in c['url']][0]['key'][0]], 'g': int(g)}); continue
        t = ctime(c); sc = c.setdefault('scene', {}); sc['g'] = int(g)
        nt = c.get('note', '')
        if len(re.findall(r'[東南]\d局', nt)) >= 2 or re.search(r'2着|連対|最終', nt):
            names = [n for n in FULL if n in nt]; tt = tbn
            if names and all(n not in SEATS[key] for n in names): tt = TBN[_oth[0]]
            sc.clear(); sc.update({'kind': 'post', 'g': int(g), 'tb': tt}); continue
        if c['by'] in TEAM and len(c.get('img', [])) > 1 and re.search(r'実況|成績|結果|経過|まとめ|詳細', nt): c['img'] = c['img'][:1]
        ht = '黒卓' if '麻雀2ch' in nt else ('白卓' if re.search(r'麻雀ch(?!2)', nt) else None)
        if ht and re.search(r'結果|終了|トップ|1位', nt) and t > ends.get(ht + g if False else ('黒' if ht == '黒卓' else '白') + g, 10**9):
            sc.clear(); sc.update({'kind': 'post', 'g': int(g), 'tb': ht}); 
            if t > allend + 60: post_clips.append(c)
            continue
        if ht and not sc.get('tb'): sc['tb'] = ht
        if t > allend + 20:
            names = [n for n in FULL if n in nt]; tt = tbn
            if names and all(n not in SEATS[key] for n in names): tt = TBN[_oth[0]]
            sc.clear(); sc.update({'kind': 'post', 'g': int(g), 'tb': tt})
            if t > allend + 60: post_clips.append(c)
            continue
        if (t > foc_end + 30 and re.search(r'試合|トップ|終了', nt) and not re.search(r'\dG [東南]|[東南]\d局', nt)):
            sc.clear(); sc.update({'kind': 'post', 'g': int(g), 'tb': tbn})
        if t > allend + 60: post_clips.append(c)
        if t < min(starts.values()) - 30: sc.update({'kind': 'pre', 'g': int(g)})
    # 主役の卓が終わった後のファンの切り抜きは、まだ続いている別卓のもの（卓が分かるもの）だけ残す
    FOCTEAM = {'佐々木': 'mfcmleague1', '仲林': 'Sazae_pirates', '逢川': 'EarthJets', '多井': 'shibuya_Abemas'}[A['focus']]
    def keepc(c):
        if 'yaginuma' in c['url']: return True
        t = ctime(c); sc = c.get('scene') or {}
        if t > foc_end + 90 and c['by'] not in TEAM:
            return sc.get('tb') == TBN[_oth[0]] and t < ends[_oth] + 60
        if sc.get('kind') == 'pre' or t < starts[key] - 30:
            nt = c.get('note', '') + c.get('cap', '')
            if c['by'] in TEAM and c['by'] not in (FOCTEAM, 'm_league_jikkyo', 'mleague_results', 'm_league_') and A['focus'] not in nt and FULL[A['focus']] not in nt: return False
        return True
    NICK = {'岡田': 'おかだ|紗佳|おかちゃん', '鈴木た': 'たろう|ゼウス', '柴田': 'HIRO|ヒロ', '佐々木': '寿人|ひさと|ヒサト', '本田': 'ほんだ|ポンダ', '仲林': 'じゃが|なかばやし', '白鳥': 'しらとり|翔', '亜樹': 'あき|亜樹', '逢川': 'めぐむ|恵夢|あいかわ', '伊達': 'だてこ|朱里紗', '堀': 'ぽよ|ポヨ', '渡辺': '渡辺|ふとし', '瀬戸熊': 'クマ|くま|KKT', '内川': 'うっちー', '多井': 'たかはる|多井', '鈴木優': '鈴木優|ゆう'}
    def ntab(c):
        txt = c.get('note', '') + ' ' + c.get('cap', '')
        hit = {k for k, ns in SEATS.items() if k[1] == g for n in ns if n in txt or FULL[n] in txt or re.search(NICK[n], txt)}
        return TBN[list(hit)[0][0]] if len(hit) == 1 else None
    def otherpost(c):
        if 'yaginuma' in c['url'] or (c.get('scene') or {}).get('h'): return False
        return ntab(c) == TBN[_oth[0]] and ctime(c) > ends[_oth] + 20
    clips = [c for c in clips if not otherpost(c)]
    for c in clips:
        sc = c.get('scene')
        if 'yaginuma' in c['url'] or sc is None or sc.get('h') or sc.get('kind') in ('post', 'pre'): continue
        t = ctime(c)
        if ends[_oth] + 20 < t <= ends[key] + 20: sc['tb'] = tbn
        elif ends[key] + 20 < t <= ends[_oth] + 20: sc['tb'] = TBN[_oth[0]]
    clips = [c for c in clips if keepc(c) and not ((c.get('scene') or {}).get('kind') == 'post' and (c.get('scene') or {}).get('tb') == TBN[_oth[0]] and 'yaginuma' not in c['url'])]
    tail = [c for c in clips if 'yaginuma' not in c['url'] and ctime(c) > foc_end - 60 and not (c.get('scene') or {}).get('h') and (c.get('scene') or {}).get('tb', tbn) == tbn]
    if len(tail) > 8:
        kp = sorted(tail, key=lambda c: (c['by'] not in TEAM, c['by'] != 'm_league_jikkyo'))[:8]
        clips = [c for c in clips if c not in tail or c in kp]
    for c in tail: c['img'] = c.get('img', [])[:1]
    # 試合後の画像（主役の卓）は公式・チームから最大8枚（Muse「試合後0レス区間が長い」）
    post_clips = [c for c in clips if (c.get('scene') or {}).get('kind') == 'post']
    for tt in (tbn, TBN[_oth[0]]):
        pc = [c for c in post_clips if c['scene'].get('tb') == tt]
        if len(pc) > 8:
            keepp = sorted(pc, key=lambda c: (c['by'] not in TEAM, c['by'] != 'm_league_jikkyo'))[:8]
            clips = [c for c in clips if c not in pc or c in keepp]
    # 同じ画像は1回だけ
    seenimg = set(); cl2 = []
    for c in clips:
        k = (c.get('img') or [''])[0]
        if k and k in seenimg: continue
        seenimg.add(k); cl2.append(c)
    clips = cl2
    order = sorted(posts, key=ptime)
    def after(c):
        m = re.search(r'status/(\d+)', c['url']); t = jst(m.group(1)); s = t.hour * 3600 + t.minute * 60 + t.second
        prev = [p['no'] for p in order if ptime(p) <= s]
        return prev[-1] if prev else order[0]['no']
    for c in clips: c['after'] = after(c)
    clips.sort(key=lambda c: int(re.search(r'status/(\d+)', c['url']).group(1)))
    a['clips'] = [{'after': c.pop('after'), **c} for c in clips]
    a['handScores'] = {f'{tbn} {h}': scoresline(key, v) for h, v in SC[key]}
    a['handCtx'] = {f'{tbn} {h}': ctx(key, h, v, A['focus']) for h, v in SC[key]}
    other = ('黒' if key[0] == '白' else '白') + g; otb = TBN[other[0]]
    for h, v in SC[other]: a['handScores'][f'{otb} {h}'] = scoresline(other, v)
    a.update({'slug': f'20261218-mleague-{slug}', 'type': 'thread', 'cat': 'mahjong', 'tags': A['tags'], 'title': A['title'],
              'threadTitle': ttitle(A['main']), 'lead': A['lead'], 'threadUrl': turl(A['main']), 'board': '麻雀・他', 'ikioi': 0,
              'publishedAt': a.get('publishedAt', '2026-12-19T09:30:00+09:00'),
              'shop': {'items': [{'t': '麻雀 戦術本', 'q': '麻雀 戦術 本', 'k': 'staple'}, {'t': 'Mリーグ 公式ガイドブック', 'q': 'Mリーグ 公式ガイドブック', 'k': 'deep'}]},
              'thumb': 'https://pbs.twimg.com/media/' + A['thumb'], 'focusTb': tbn,
              'parts': [{'title': ttitle(A['main']), 'url': turl(A['main'])}] + [{'title': ttitle(p), 'url': turl(p)} for p in A['parts']]})
    a['posts'] = posts; a['res'] = len(posts)
    a.setdefault('approvedImages', []); a.setdefault('rejectedImages', [])
    a['updatedAt'] = dt.datetime.now(dt.timezone.utc).isoformat()
    json.dump(a, open(f, 'w'), ensure_ascii=False, indent=1)
    print(slug, 'posts', len(posts), 'clips', len(a['clips']))
