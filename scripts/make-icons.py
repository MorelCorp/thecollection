#!/usr/bin/env python3
"""Draw The Collection's app icons (a 3x3 shelf of coloured tiles).

Writes site/icons/icon.svg and the PNGs iOS and Android need. Run after changing the design:
    python3 scripts/make-icons.py
Needs Pillow (python3 -m pip install pillow).
"""
from pathlib import Path
from PIL import Image, ImageDraw

BG = "#12141c"
COLORS = ["#34415f", "#2f5c80", "#1f8a8a",
          "#2fa36b", "#e6c14f", "#f29a4a",
          "#e0436f", "#b545c9", "#6d5cff"]
OUT = Path(__file__).resolve().parent.parent / "site" / "icons"


def layout(size, pad_ratio):
    """Yield (x, y, cell, radius) for the 9 tiles, inside a padded square."""
    pad = size * pad_ratio
    gap = (size - 2 * pad) * 0.07
    cell = (size - 2 * pad - 2 * gap) / 3
    for i, _ in enumerate(COLORS):
        r, c = divmod(i, 3)
        yield pad + c * (cell + gap), pad + r * (cell + gap), cell, cell * 0.22


def png(size, pad_ratio, name):
    scale = 4  # draw big, then downsample for smooth edges
    s = size * scale
    img = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(img)
    for (x, y, cell, rad), color in zip(layout(s, pad_ratio), COLORS):
        d.rounded_rectangle([x, y, x + cell, y + cell], radius=rad, fill=color)
    img.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)


def svg():
    rects = "\n".join(
        f'  <rect x="{x:.1f}" y="{y:.1f}" width="{cell:.1f}" height="{cell:.1f}" rx="{rad:.1f}" fill="{color}"/>'
        for (x, y, cell, rad), color in zip(layout(120, 0.16), COLORS)
    )
    (OUT / "icon.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">\n'
        f'  <rect width="120" height="120" rx="26" fill="{BG}"/>\n{rects}\n</svg>\n'
    )


OUT.mkdir(parents=True, exist_ok=True)
png(180, 0.16, "apple-touch-icon.png")  # iOS rounds the corners itself
png(192, 0.16, "icon-192.png")
png(512, 0.16, "icon-512.png")
png(512, 0.24, "icon-maskable-512.png")  # Android masks: keep tiles in the safe zone
svg()
print("icons written to", OUT)
