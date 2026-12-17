#!/usr/bin/env python3
"""The icon of HomeDeck Live TV (the phone and tablet app, the `mobile` flavour), in the style of
HomeDeck's own icon (app/icon.png: a cream outline over an amber line and a warm glow): a television
with rabbit ears in that cream outline, a play mark in that amber on its screen, and the amber line as
its stand.

The glow is app/icon.png's, with its house and line taken out and their place filled smoothly from
around them; the television is drawn sharp at every size, with the house's stroke.
Writes into android/app/src/mobile/res/:
  mipmap-*dpi/ic_launcher.png              the square icon, for launchers that take it as it is;
  mipmap-*dpi/ic_launcher_background.png   the glow, full bleed (adaptive icon, Android 8 and later);
  mipmap-*dpi/ic_launcher_foreground.png   the television, its stand and the mark on transparent;
  mipmap-*dpi/ic_launcher_monochrome.png   the same in one colour, for themed icons (Android 13);
  mipmap-anydpi-v26/ic_launcher.xml        the adaptive icon made of them.
Run: python3 scripts/make-livetv-icon.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'app' / 'icon.png'
RES = ROOT / 'android' / 'app' / 'src' / 'mobile' / 'res'
BG = (32, 36, 31)
CREAM = (236, 233, 220)
AMBER = (255, 182, 72)
# In app/icon.png's 256 × 256: its house's stroke and corners and its line (fitted to the original; what
# glow() takes out).
W = 12.0
APEX, EAVE_L, EAVE_R = (127.75, 65.5), (64.75, 119.0), (190.75, 119.0)
BASE_L, BASE_R = (64.75, 188.0), (190.75, 188.0)
BAR = (76.5, 178.5, 208.0, 9.0)  # from x, to x, middle y, height
# The television, in the same units: the screen's outer edge and corner radius, the ears (from where
# they meet to their two tips; their stroke), the stand (as BAR) and the play mark (its box's middle,
# its height and how round its corners are).
SCREEN = (40.0, 90.0, 216.0, 194.0, 22.0)
EARS = ((128.0, 84.0), (100.0, 50.0), (156.0, 50.0), 9.0)
STAND = (86.0, 170.0, 212.0, 9.0)
PLAY = (130.0, 142.0, 40.0, 4.0)
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
SS = 4  # drawn this many times larger, then scaled down


def glow():
    """app/icon.png without the house and the line: their place filled from around them (Laplace)."""
    a = np.asarray(Image.open(SRC).convert('RGB')).astype(float)
    mask = Image.new('L', (256, 256), 0)
    d = ImageDraw.Draw(mask)
    pts = [BASE_L, EAVE_L, APEX, EAVE_R, BASE_R, BASE_L]
    d.line(pts, fill=255, width=int(W + 8), joint='curve')
    for x, y in pts:
        d.ellipse([x - W / 2 - 4, y - W / 2 - 4, x + W / 2 + 4, y + W / 2 + 4], fill=255)
    d.rounded_rectangle([BAR[0] - 9, BAR[2] - 9, BAR[1] + 9, BAR[2] + 9], radius=8, fill=255)
    m = np.asarray(mask) > 0
    out = a.copy()
    out[m] = np.array(BG, float)
    for _ in range(3000):
        s = (np.roll(out, 1, 0) + np.roll(out, -1, 0) + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 4
        out[m] = s[m]
    return out


def dot(d, x, y, r, fill):
    d.ellipse([x - r, y - r, x + r, y + r], fill=fill)


def art(d, k, ox, oy, one=None):
    """The television, its stand and the play mark, in app/icon.png's 256 units scaled by k and moved by
    ox, oy; one: all in that one colour (the themed icon's layer)."""
    def P(p):
        return (ox + p[0] * k, oy + p[1] * k)
    cream, amber = (one, one) if one else (CREAM, AMBER)
    x0, y0, x1, y1, rad = SCREEN
    (ax, ay), (bx, by) = P((x0, y0)), P((x1, y1))
    d.rounded_rectangle([ax, ay, bx, by], radius=rad * k, outline=cream, width=round(W * k))
    root, left, right, ew = EARS
    for tip in (left, right):
        pts = [P(root), P(tip)]
        d.line(pts, fill=cream, width=round(ew * k))
        for x, y in pts:
            dot(d, x, y, ew * k / 2, cream)
    x0, x1, y, h = STAND
    (ax, ay), (bx, _) = P((x0, y)), P((x1, y))
    d.rounded_rectangle([ax - h * k / 2, ay - h * k / 2, bx + h * k / 2, ay + h * k / 2], radius=h * k / 2, fill=amber)
    # The play mark: a triangle pointing right, its corners rounded by r.
    cx, cy, ph, r = PLAY
    pw = ph * 0.9
    tri = [(cx - pw / 2, cy - ph / 2), (cx - pw / 2, cy + ph / 2), (cx + pw / 2, cy)]
    c = (sum(p[0] for p in tri) / 3, sum(p[1] for p in tri) / 3)
    inner = []
    for x, y in tri:
        dx, dy = c[0] - x, c[1] - y
        f = 2 * r / (dx * dx + dy * dy) ** 0.5
        inner.append(P((x + dx * f, y + dy * f)))
    d.polygon(inner, fill=amber)
    d.line(inner + [inner[0]], fill=amber, width=round(2 * r * k), joint='curve')
    for x, y in inner:
        dot(d, x, y, r * k, amber)


def square(size, bg):
    """The square icon: the glow with the art on it."""
    big = Image.fromarray(bg.clip(0, 255).astype('uint8')).resize((size * SS, size * SS), Image.BICUBIC)
    art(ImageDraw.Draw(big), size * SS / 256, 0, 0)
    return big.resize((size, size), Image.LANCZOS)


def layers(size, bg):
    """The adaptive icon's layers, size = 108 dp in pixels: app/icon.png's square fills the middle 72 dp
    (what a mask shows); the glow reaches the layer's edges with its own edge colours."""
    inner = size * 72 / 108
    pad = (size - inner) / 2
    g = Image.fromarray(bg.clip(0, 255).astype('uint8')).resize((round(inner), round(inner)), Image.BICUBIC)
    a = np.asarray(g)
    p = round(pad)
    back = Image.fromarray(np.pad(a, ((p, size - a.shape[0] - p), (p, size - a.shape[1] - p), (0, 0)), mode='edge'))
    k = a.shape[0] * SS / 256
    fore = Image.new('RGBA', (size * SS, size * SS), (0, 0, 0, 0))
    art(ImageDraw.Draw(fore), k, p * SS, p * SS)
    mono = Image.new('RGBA', (size * SS, size * SS), (0, 0, 0, 0))
    art(ImageDraw.Draw(mono), k, p * SS, p * SS, one=(255, 255, 255))
    return back, fore.resize((size, size), Image.LANCZOS), mono.resize((size, size), Image.LANCZOS)


def main():
    bg = glow()
    for name, f in DENSITIES.items():
        out = RES / ('mipmap-' + name)
        out.mkdir(parents=True, exist_ok=True)
        square(round(48 * f), bg).save(out / 'ic_launcher.png', optimize=True)
        back, fore, mono = layers(round(108 * f), bg)
        back.save(out / 'ic_launcher_background.png', optimize=True)
        fore.save(out / 'ic_launcher_foreground.png', optimize=True)
        mono.save(out / 'ic_launcher_monochrome.png', optimize=True)
    any_ = RES / 'mipmap-anydpi-v26'
    any_.mkdir(parents=True, exist_ok=True)
    (any_ / 'ic_launcher.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<!-- HomeDeck Live TV: made by scripts/make-livetv-icon.py -->\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@mipmap/ic_launcher_background" />\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
        '    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />\n'
        '</adaptive-icon>\n')
    print('Written to', RES.relative_to(ROOT))


if __name__ == '__main__':
    main()
