"""從 @fontsource 的切片字型抽出「程式裡真的有用到的字」，合成小字型檔，並抽出立體字要用的字形輪廓。
新增項目、改了介面文字之後重跑：python3 tools/fonts.py
輸出：assets/fonts.css（字型直接內嵌）、assets/glyphs.json（立體字輪廓）"""
import base64, glob, io, json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools import subset, merge
from fontTools.pens.recordingPen import DecomposingRecordingPen
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = 'node_modules/@fontsource/chiron-goround-tc/files/'
def read(f):  # 註解裡的字不用收
    t = open(f, encoding='utf-8').read()
    return re.sub(r'/\*.*?\*/|<!--.*?-->|(?m:(?:^|(?<=\s))//[^\n]*$)', '', t, flags=re.S)
texts = ''.join(read(f) for f in glob.glob('*.html') + glob.glob('core/*.js') + glob.glob('core/*.css') + glob.glob('games/*.js'))
used = set(re.findall(r'[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f\u2010-\u2027\u2190-\u21ff\u25a0-\u25ff\u2605\u00b7]', texts)) | set(map(chr, range(0x20, 0x7f)))
titles = set(''.join(re.findall(r"name:\s*'([^']+)'", ''.join(open(f, encoding='utf-8').read() for f in glob.glob('games/*.js')))) + '手機運動會紅白隊勝平手總冠軍握緊手機各就位預備')
def collect(weight, chars):
    parts, got = [], set()
    for f in sorted(glob.glob(f'{SRC}chiron-goround-tc-*-{weight}-normal*.woff2')):
        want = chars - got
        if not want: break
        font = TTFont(f); have = {chr(c) for c in font.getBestCmap()} & want
        if not have: continue
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.name_IDs = ['*']; o.notdef_outline = True; o.glyph_names = False
        o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'BASE', 'STAT', 'vhea', 'vmtx', 'VORG', 'gasp', 'DSIG', 'meta']
        s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in have]); s.subset(font); font.flavor = None
        b = io.BytesIO(); font.save(b); b.seek(0); parts.append(b); got |= have
    print(f'  {weight}: {len(got)}/{len(chars)} 字，{len(parts)} 個切片', '缺：' + ''.join(sorted(chars - got)) if chars - got else '')
    return parts
def pack(weight, chars):
    parts = collect(weight, chars)
    font = merge.Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0])
    return font
def b64(font):
    font.flavor = 'woff2'; b = io.BytesIO(); font.save(b); return base64.b64encode(b.getvalue()).decode(), len(b.getvalue())
css = ['/* 由 tools/fonts.py 產生，不要手改。昭源環方 Chiron GoRound TC（SIL OFL 1.1）、Anton（SIL OFL 1.1），只含介面用到的字；其他字（例如玩家名字）會落到 Google Fonts 或系統字型 */']
heavy = pack(900, used)
gs, cmap, out = heavy.getGlyphSet(), heavy.getBestCmap(), {}
for ch in sorted(titles):
    g = cmap.get(ord(ch))
    if not g: print('  立體字缺', ch); continue
    pen = DecomposingRecordingPen(gs); gs[g].draw(pen); cmds = []
    for op, a in pen.value:
        pts = [round(v) for p in a if p is not None for v in p]
        if op == 'moveTo': cmds.append(['M'] + pts)
        elif op == 'lineTo': cmds.append(['L'] + pts)
        elif op == 'curveTo': cmds.append(['C'] + pts)
        elif op == 'qCurveTo':  # 拆成一段一段的二次曲線
            P = [p for p in a]
            for i in range(len(P) - 1):
                c = P[i]; e = P[i + 1] if i == len(P) - 2 else ((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2)
                cmds.append(['Q', round(c[0]), round(c[1]), round(e[0]), round(e[1])])
        else: cmds.append(['Z'])
    out[ch] = {'w': gs[g].width, 'd': cmds}
json.dump({'em': heavy['head'].unitsPerEm, 'g': out}, open('assets/glyphs.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for w, f in ((900, heavy), (600, pack(600, used))):
    d, n = b64(f); print(f'  昭源環方 {w}: {n/1024:.0f} KB')
    css.append(f"@font-face{{font-family:'YDH';font-weight:{'800 900' if w == 900 else '400 700'};font-display:swap;src:url(data:font/woff2;base64,{d}) format('woff2')}}")
an = TTFont('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2')
o = subset.Options(); o.layout_features = []; o.hinting = False; s = subset.Subsetter(o); s.populate(text="0123456789:.%+-ABCDEFGHIJKLMNOPQRSTUVWXYZ !?'&/,ÀÁÂÄÅÆÇÈÉÊËÍÎÏÑÓÔÖØÚÛÜŒ")  # 歐洲的招牌會用到帶符號的大寫字母; s.subset(an)
d, n = b64(an); print(f'  Anton: {n/1024:.0f} KB')
css.append(f"@font-face{{font-family:'YDH Num';font-display:swap;src:url(data:font/woff2;base64,{d}) format('woff2')}}")
open('assets/fonts.css', 'w').write('\n'.join(css) + '\n')
print('assets/fonts.css', os.path.getsize('assets/fonts.css') // 1024, 'KB；assets/glyphs.json', os.path.getsize('assets/glyphs.json') // 1024, 'KB，', len(out), '個立體字')
