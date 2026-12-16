# Builds the Kitchen app icon (option B: white ]{ on #191919 with a basil leaf).
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
import cairosvg

font = TTFont("node_modules/@fontsource/outfit/files/outfit-latin-800-normal.woff2")
gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font["head"].unitsPerEm
def g(ch): return gs[cmap[ord(ch)]]
LS = -0.135 * upm                      # letter-spacing used in the design (-14px at 104px)
space = g(" ").width
gap = 2 * (space + LS)                 # Daniel's "two spaces" between ] and {

def mark_paths(size, cx, cy):
    """Path data for ]{ at font-size `size`, centered on (cx, cy)."""
    # x positions in font units
    xs = [0, g("]").width + LS + gap]
    # bounds of the combined ink
    bp = BoundsPen(gs)
    for ch, x in zip("]{", xs):
        tp = TransformPen(bp, (1, 0, 0, 1, x, 0)); g(ch).draw(tp)
    x0, y0, x1, y1 = bp.bounds
    s = size / upm
    out = []
    for ch, x in zip("]{", xs):
        pen = SVGPathPen(gs)
        # flip y (font units go up), scale, and center the ink box
        tx = cx - (x0 + x1) / 2 * s + x * s
        ty = cy + (y0 + y1) / 2 * s
        tp = TransformPen(pen, (s, 0, 0, -s, tx, ty)); g(ch).draw(tp)
        out.append(pen.getCommands())
    return out

LEAF = '<path d="M5 19c0-8 6-14 15-14c0 9-6 15-14 15c-.6 0-1-.4-1-1z" fill="#74c69d"/><path d="M6 18l8-8" stroke="#191919" stroke-width="1.6" stroke-linecap="round" fill="none"/>'

def svg(px, radius_ratio, leaf=True, pad=1.0):
    S = 1024
    paths = mark_paths(592 * pad, S / 2 - 6, S / 2)
    body = "".join(f'<path d="{d}" fill="#ffffff"/>' for d in paths)
    r = S * radius_ratio
    leaf_svg = f'<g transform="translate({S-102-262} 102) scale({262/24})">{LEAF}</g>' if leaf else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" viewBox="0 0 {S} {S}">'
            f'<rect width="{S}" height="{S}" rx="{r}" fill="#191919"/>{body}{leaf_svg}</svg>')

import os; os.makedirs("out", exist_ok=True)
# Square, no rounding: Pinterest, iOS (rounds it itself), Android maskable
open("out/icon-square.svg", "w").write(svg(1024, 0))
for px in (1024, 512, 192, 180):
    cairosvg.svg2png(bytestring=svg(px, 0).encode(), write_to=f"out/icon-{px}.png")
# Rounded, for the browser tab; the leaf is dropped at tab size so the mark stays readable
fav = svg(32, 0.22, leaf=False, pad=1.12)
open("out/favicon.svg", "w").write(fav)
cairosvg.svg2png(bytestring=fav.encode(), write_to="out/favicon-32.png")
cairosvg.svg2png(bytestring=svg(1024, 0.22).encode(), write_to="out/preview-rounded.png", output_width=512, output_height=512)
print("gap em:", round(gap/upm, 3))
