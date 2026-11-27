"""Composes the scene for the 100-number paint-by-numbers picture "Reef Turtle" (S-04).

    python tools/make-reef-scene.py <fluent emoji checkout> <out.png>
    npm run pbn -- <out.png> reef-turtle "Reef Turtle" 48 100

A sea that fades from light to deep blue, light rays, bubbles, sand, and the Fluent Emoji 3D turtle and tropical fish
(MIT, see THIRD_PARTY_NOTICES.md). The soft gradients are what give the picture 100 distinct colors.
"""
import sys

from PIL import Image, ImageDraw

W = H = 384


def gradient(d, y0, y1, top, bottom):
    for y in range(int(y0), int(y1)):
        t = (y - y0) / max(1, y1 - y0 - 1)
        d.line([(0, y), (W, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))


def main(fluent, out):
    img = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(img)
    gradient(d, 0, H, (196, 240, 255), (24, 92, 160))
    gradient(d, H * 0.82, H, (246, 222, 160), (214, 170, 100))
    rays = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rays)
    for x0 in (40, 150, 260):
        rd.polygon([(x0, 0), (x0 + 40, 0), (x0 + 110, H * 0.82), (x0 + 60, H * 0.82)], fill=(255, 255, 255, 28))
    img = Image.alpha_composite(img, rays)
    bd = ImageDraw.Draw(img)
    for x, y, r in ((52, 70, 12), (70, 40, 8), (60, 14, 5), (330, 250, 10), (318, 222, 6)):
        bd.ellipse([x - r, y - r, x + r, y + r], fill=(225, 248, 255, 255), outline=(150, 210, 240, 255), width=3)
    sprite = lambda name, file, size: Image.open(f'{fluent}/assets/{name}/3D/{file}_3d.png').convert('RGBA').resize((size, size), Image.LANCZOS)
    img.alpha_composite(sprite('Turtle', 'turtle', 250), (70, 110))
    img.alpha_composite(sprite('Tropical fish', 'tropical_fish', 120), (232, 30))
    img.convert('RGB').save(out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
