"""Store (MSIX) images from build/icon.png: logos, tiles and taskbar icons."""
import os
import sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
icon = Image.open(src).convert("RGBA")
# drop the transparent margin of the icon, so that sizes below are the drawing itself
icon = icon.crop(icon.getbbox())


def place(w, h, fill):
    """The icon centred on a transparent w x h image, `fill` of the shorter side."""
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    side = round(min(w, h) * fill)
    img.alpha_composite(icon.resize((side, side), Image.LANCZOS), ((w - side) // 2, (h - side) // 2))
    return img


def save(img, name):
    img.save(os.path.join(out, name))


for scale in (100, 125, 150, 200, 400):
    k = scale / 100
    s = lambda v: round(v * k)
    save(place(s(50), s(50), 1.0), f"StoreLogo.scale-{scale}.png")
    save(place(s(44), s(44), 1.0), f"Square44x44Logo.scale-{scale}.png")
    if scale <= 200:
        save(place(s(71), s(71), 0.6), f"SmallTile.scale-{scale}.png")
        save(place(s(150), s(150), 0.55), f"Square150x150Logo.scale-{scale}.png")
        save(place(s(310), s(150), 0.55), f"Wide310x150Logo.scale-{scale}.png")
        save(place(s(310), s(310), 0.55), f"LargeTile.scale-{scale}.png")

# taskbar, Start menu list and file icons: exact pixel sizes, without a coloured plate
for size in (16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256):
    img = place(size, size, 1.0)
    save(img, f"Square44x44Logo.targetsize-{size}.png")
    save(img, f"Square44x44Logo.targetsize-{size}_altform-unplated.png")
    save(img, f"Square44x44Logo.targetsize-{size}_altform-lightunplated.png")

print(len(os.listdir(out)), "images")
