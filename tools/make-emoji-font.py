"""Builds src/assets/emoji.ttf: a color-bitmap (CBDT) font holding only the emoji the app uses, drawn by Microsoft's
Fluent Emoji 3D set (MIT, https://github.com/microsoft/fluentui-emoji). Listing it first in the CSS font stack makes
every emoji in the app (text, buttons, content files) use the same illustrated style, offline, with no code changes.

Usage (Python 3 with fonttools and Pillow):
  git clone --depth 1 --filter=blob:none --sparse https://github.com/microsoft/fluentui-emoji.git <dir>
  git -C <dir> sparse-checkout set --no-cone '/assets/*/metadata.json'
  python tools/make-emoji-font.py <dir>
The script finds the emoji used under src/ and content/, checks out their 3D images (sparse), and writes the font.
Re-run it after adding new emoji to the app; emoji missing from the font fall back to the device's own.
"""
import glob, io, json, os, re, subprocess, sys

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable
from fontTools.ttLib.tables import C_B_D_T_, E_B_L_C_
from fontTools.ttLib.tables.BitmapGlyphMetrics import SmallGlyphMetrics
from PIL import Image

PX = 128          # bitmap size; the strike is 128 ppem, so one emoji is 1em square
ART = 120         # the drawing inside the bitmap, leaving a little air between neighbours
UPEM = 2048
ASC = 102         # pixels above the baseline

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EMOJI = re.compile(
    r'(?:[\U0001F300-\U0001FAFF☀-➿⭐⬆⬇⬅⬛⬜↔-↪⌀-⏿▪-◾]'
    r'[️\U0001F3FB-\U0001F3FF]*(?:‍[\U0001F300-\U0001FAFF☀-➿♀♂]️?)*)')


def used_emoji():
    files = glob.glob(os.path.join(ROOT, 'src/**/*.ts*'), recursive=True) + glob.glob(os.path.join(ROOT, 'content/**/*.json'), recursive=True)
    out = set()
    for f in files:
        if '.test.' in f:
            continue
        for m in EMOJI.findall(open(f, encoding='utf8').read()):
            cps = [ord(c) for c in m if ord(c) != 0xFE0F]
            if len(cps) == 1:  # sequences (ZWJ, skin tones) are left to the device font
                out.add(cps[0])
    return out


def fluent_index(repo):
    by_cp = {}
    for meta in glob.glob(os.path.join(repo, 'assets/*/metadata.json')):
        m = json.load(open(meta, encoding='utf8'))
        cps = [int(x, 16) for x in m.get('unicode', '').split() if x != 'fe0f']
        if len(cps) == 1:
            by_cp[cps[0]] = os.path.dirname(meta)
    return by_cp


def main(repo):
    want = used_emoji()
    index = fluent_index(repo)
    dirs = {cp: index[cp] for cp in sorted(want) if cp in index}
    rel = [os.path.relpath(d, repo).replace('\\', '/') for d in dirs.values()]
    subprocess.run(['git', '-C', repo, 'sparse-checkout', 'add', '--stdin'], check=True,
                   input='\n'.join(f'/{r}/3D/*\n/{r}/Default/3D/*' for r in rel).encode())

    names, cmap, pngs = ['.notdef', 'zwj', 'vs16'], {0x200D: 'zwj', 0xFE0F: 'vs16'}, {}
    for cp, d in dirs.items():
        found = glob.glob(os.path.join(d, '3D', '*.png')) + glob.glob(os.path.join(d, 'Default', '3D', '*.png'))
        if not found:
            continue
        name = 'u%04X' % cp
        art = Image.open(found[0]).convert('RGBA').resize((ART, ART), Image.LANCZOS)
        img = Image.new('RGBA', (PX, PX))
        img.paste(art, ((PX - ART) // 2, (PX - ART) // 2))
        buf = io.BytesIO()
        img.save(buf, 'PNG', optimize=True)
        names.append(name)
        cmap[cp] = name
        pngs[name] = buf.getvalue()

    fb = FontBuilder(UPEM, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    empty = TTGlyphPen(None).glyph()
    fb.setupGlyf({n: empty for n in names})
    adv = UPEM
    fb.setupHorizontalMetrics({n: (0 if n in ('zwj', 'vs16') else adv, 0) for n in names})
    asc, desc = ASC * UPEM // PX, -(PX - ASC) * UPEM // PX
    fb.setupHorizontalHeader(ascent=asc, descent=desc)
    fb.setupNameTable({'familyName': 'AA Emoji', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=asc, sTypoDescender=desc, usWinAscent=asc, usWinDescent=-desc)
    fb.setupPost()
    font = fb.font

    cbdt = newTable('CBDT')
    cbdt.version = 3.0
    glyphs = {}
    for name, data in pngs.items():
        g = C_B_D_T_.cbdt_bitmap_format_17(None, font)
        m = SmallGlyphMetrics()
        m.height, m.width, m.BearingX, m.BearingY, m.Advance = PX, PX, 0, ASC, PX
        g.metrics, g.imageData = m, data
        glyphs[name] = g
    cbdt.strikeData = [glyphs]

    cblc = newTable('CBLC')
    cblc.version = 3.0
    strike = E_B_L_C_.Strike()
    size = strike.bitmapSizeTable
    for direction in ('hori', 'vert'):
        lm = E_B_L_C_.SbitLineMetrics()
        lm.ascender, lm.descender, lm.widthMax = ASC, ASC - PX, PX
        lm.caretSlopeNumerator, lm.caretSlopeDenominator, lm.caretOffset = 0, 0, 0
        lm.minOriginSB, lm.minAdvanceSB, lm.maxBeforeBL, lm.minAfterBL, lm.pad1, lm.pad2 = 0, 0, ASC, ASC - PX, 0, 0
        setattr(size, direction, lm)
    size.colorRef, size.ppemX, size.ppemY, size.bitDepth, size.flags = 0, PX, PX, 32, 1
    sub = E_B_L_C_.eblc_index_sub_table_1(None, font)
    sub.indexFormat, sub.imageFormat, sub.names = 1, 17, list(pngs)
    strike.indexSubTables = [sub]
    cblc.strikes = [strike]
    font['CBDT'], font['CBLC'] = cbdt, cblc

    out = os.path.join(ROOT, 'src/assets/emoji.ttf')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    font.save(out)
    print(f'{len(pngs)} emoji, {os.path.getsize(out) // 1024} KB -> {out}')


if __name__ == '__main__':
    main(sys.argv[1])
