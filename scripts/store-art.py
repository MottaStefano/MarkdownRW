"""Microsoft Store images for the Markdown RW page (store/images/).

  python scripts/store-art.py

- box-art-2160.png     1:1 box art, 2160 x 2160: the app logo on its blue
- poster-art-1440x2160.png  9:16 poster art: logo and product name
- super-hero-3840x2160.png  16:9 super hero art: the app on its blue,
                            without the product name (Store rule)

The logo is drawn here at full size (same geometry as the app icon), so it
stays sharp at any resolution. Needs Pillow and the Segoe UI fonts of Windows.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "store" / "images"
TOP, BOTTOM = (56, 139, 253), (10, 48, 105)
FONT = "C:/Windows/Fonts/seguisb.ttf"


def gradient(w, h):
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)) + (255,))
    return img


def mark(img, cx, cy, width):
    """The Markdown mark (M and down arrow), white, centred on cx, cy."""
    m = [(30, 98), (30, 30), (50, 30), (70, 55), (90, 30), (110, 30), (110, 98), (90, 98), (90, 59), (70, 84), (50, 59), (50, 98)]
    arrow = [(155, 98), (125, 65), (145, 65), (145, 30), (165, 30), (165, 65), (185, 65)]
    x0, x1, y0, y1 = 30, 185, 30, 98
    s = width / (x1 - x0)
    tr = lambda pts: [((x - (x0 + x1) / 2) * s + cx, (y - (y0 + y1) / 2) * s + cy) for x, y in pts]
    d = ImageDraw.Draw(img)
    d.polygon(tr(m), fill=(255, 255, 255, 255))
    d.polygon(tr(arrow), fill=(255, 255, 255, 255))


def supersample(draw, w, h, k=2):
    """Draw at k times the size, then reduce: smooth edges."""
    return draw(w * k, h * k, k).resize((w, h), Image.LANCZOS)


def box_art(w, h, k):
    img = gradient(w, h)
    mark(img, w / 2, h / 2 + h * 0.01, w * 0.62)
    return img


def poster_art(w, h, k):
    img = gradient(w, h)
    mark(img, w / 2, h * 0.40, w * 0.62)
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, int(w * 0.135))
    d.text((w / 2, h * 0.66), "Markdown RW", font=font, fill=(255, 255, 255, 255), anchor="mm")
    return img


def super_hero(w, h, k):
    img = gradient(w, h)
    shot = Image.open(ROOT / "docs" / "screenshots" / "rendered.png").convert("RGBA")
    sw = int(w * 0.70)
    shot = shot.resize((sw, round(shot.height * sw / shot.width)), Image.LANCZOS)
    x, y = (w - sw) // 2, int(h * 0.12)
    # soft shadow under the window
    shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rectangle([x + 10 * k, y + 24 * k, x + sw + 10 * k, y + shot.height + 24 * k], fill=(0, 0, 0, 120))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(30 * k)))
    img.alpha_composite(shot, (x, y))
    return img


OUT.mkdir(parents=True, exist_ok=True)
supersample(box_art, 2160, 2160).convert("RGB").save(OUT / "box-art-2160.png")
supersample(poster_art, 1440, 2160).convert("RGB").save(OUT / "poster-art-1440x2160.png")
super_hero(3840, 2160, 1).convert("RGB").save(OUT / "super-hero-3840x2160.png")
print("ok", sorted(p.name for p in OUT.iterdir()))
