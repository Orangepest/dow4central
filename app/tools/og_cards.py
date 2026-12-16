import os, itertools
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'static', 'img', 'og')
os.makedirs(OUT, exist_ok=True)
FAC = {'spm': ('SPM', 'SPACE MARINES', (91, 141, 239)), 'ork': ('ORK', 'ORKS', (139, 195, 74)),
       'nec': ('NEC', 'NECRONS', (43, 196, 160)), 'adm': ('ADM', 'ADEPTUS MECHANICUS', (224, 83, 61))}
W, H = 1200, 630
BG = (16, 17, 19)
title = ImageFont.truetype(os.path.join(HERE, 'fonts', 'Michroma-Regular.ttf'), 34)
big = ImageFont.truetype(os.path.join(HERE, 'fonts', 'Michroma-Regular.ttf'), 64)
small = ImageFont.truetype(os.path.join(HERE, 'fonts', 'IBMPlexSans-SemiBold.ttf'), 26)
try:
    small.set_variation_by_name('SemiBold')
except Exception:
    pass


def emblem(f, size, tint=None, alpha=255):
    im = Image.open(os.path.join(HERE, 'og-src', f'FACTIONSYMBOL_{FAC[f][0]}.png')).convert('RGBA')
    im.putalpha(im.getchannel('A').point(lambda v: 0 if v < 48 else v))
    im = im.crop(im.getbbox())
    im.thumbnail((size, size), Image.LANCZOS)
    if tint:
        a = im.getchannel('A').point(lambda v: v * alpha // 255)
        im = Image.new('RGBA', im.size, tint + (255,))
        im.putalpha(a)
    return im


def glow(f, size, alpha, radius):
    e = emblem(f, size, FAC[f][2], alpha)
    pad = radius * 3
    c = Image.new('RGBA', (e.width + 2 * pad, e.height + 2 * pad), FAC[f][2] + (0,))
    c.alpha_composite(e, (pad, pad))
    return c.filter(ImageFilter.GaussianBlur(radius))


def base():
    im = Image.new('RGBA', (W, H), BG + (255,))
    d = ImageDraw.Draw(im)
    d.rectangle([0, H - 86, W, H], fill=(22, 24, 27, 255))
    d.line([0, H - 86, W, H - 86], fill=(40, 43, 48, 255), width=2)
    d.text((48, H - 43), 'DoW4 / central', font=title, fill=(235, 236, 238, 255), anchor='lm')
    d.text((W - 48, H - 43), 'Dawn of War IV replay', font=small, fill=(150, 154, 160, 255), anchor='rm')
    return im, d


def side(im, f, cx, w):
    g = glow(f, 330, 110, 28)
    im.alpha_composite(g, (cx - g.width // 2, 250 - g.height // 2))
    e = emblem(f, 300)
    im.alpha_composite(e, (cx - e.width // 2, 245 - e.height // 2))
    d = ImageDraw.Draw(im)
    name = FAC[f][1]
    fnt = title
    while fnt.getlength(name) > w and fnt.size > 18:
        fnt = ImageFont.truetype(fnt.path, fnt.size - 2)
    d.text((cx, 455), name, font=fnt, fill=FAC[f][2] + (255,), anchor='mm')


def pair(a, b):
    im, d = base()
    side(im, a, 300, 520)
    side(im, b, 900, 520)
    d.text((W // 2, 250), 'VS', font=big, fill=(235, 236, 238, 255), anchor='mm')
    return im


def team(n):
    im, d = base()
    fs = list(FAC)
    for i, f in enumerate(fs):
        e = emblem(f, 170)
        cx = 210 + i * 260
        g = glow(f, 190, 100, 20)
        im.alpha_composite(g, (cx - g.width // 2, 300 - g.height // 2))
        im.alpha_composite(e, (cx - e.width // 2, 300 - e.height // 2))
    d.text((W // 2, 110), f'{n}v{n}', font=big, fill=(235, 236, 238, 255), anchor='mm')
    return im


for a, b in itertools.product(sorted(FAC), repeat=2):
    pair(a, b).convert('RGB').save(os.path.join(OUT, f'{a}-{b}.jpg'), quality=86, optimize=True, progressive=True)
for n in (2, 3, 4):
    team(n).convert('RGB').save(os.path.join(OUT, f'team-{n}.jpg'), quality=86, optimize=True, progressive=True)
print(len(os.listdir(OUT)), 'cards in', OUT)
