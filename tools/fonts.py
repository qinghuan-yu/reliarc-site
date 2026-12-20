"""Subset FandolSong Bold and fill any missing Chinese glyphs from Noto Serif SC.

Run with fonttools[woff] installed. Pass the original FandolSong-Bold.otf
and NotoSerifSC-VF.ttf as the two arguments, from any working directory.
"""
import re
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

site = Path(__file__).resolve().parents[1] / 'site'
copy = ''.join(p.read_text(encoding='utf-8') for p in site.iterdir() if p.suffix in {'.js', '.html'})
needed = set(map(ord, re.findall(r'[\u3000-\u9fff\uff00-\uffef]', copy)))


def save(font, codes, name):
    sub = subset.Subsetter()
    sub.populate(unicodes=codes)
    sub.subset(font)
    if 'fvar' in font:
        instantiateVariableFont(font, {'wght': 700}, inplace=True)
    # The original FandolSong Bold outlines are marked as weight 400.
    # Keep the weight in the web subset consistent with the CSS face.
    font['OS/2'].usWeightClass = 700
    font.flavor = 'woff2'
    assert codes <= set(font.getBestCmap())
    font.save(site / 'fonts' / name)
    print(name, len(codes), 'characters')


song = TTFont(sys.argv[1], recalcTimestamp=False)
if song['name'].getDebugName(6) != 'FandolSong-Bold':
    raise ValueError('Use the original FandolSong Bold face.')
coverage = set(song.getBestCmap())
missing = needed - coverage
save(song, (set(range(32, 127)) | needed | set(map(ord, ' ·—↗≤'))) & coverage, 'song.woff2')
if missing:
    print('Noto Serif SC fallback:', ''.join(map(chr, sorted(missing))))
    save(TTFont(sys.argv[2], recalcTimestamp=False), missing, 'song-extra.woff2')
