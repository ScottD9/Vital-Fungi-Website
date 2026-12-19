#!/usr/bin/env python3
"""Regenerate optimised storefront images from the source pouch mockups.

Usage: python3 scripts/optimize-images.py [SOURCE_DIR]
Requires Pillow (pip install pillow). Output goes to public/assets/.
"""
import sys
from pathlib import Path
from PIL import Image

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/workspace/vital-fungi-labels/rebrand-concepts")
OUT = Path(__file__).resolve().parent.parent / "public" / "assets"
OUT.mkdir(parents=True, exist_ok=True)

IMAGES = {
    "artistic-1-mycelial-gold.png": "pouch-mycelial-gold",
    "artistic-3-naturalist-etching.png": "pouch-naturalist-etching",
}
WIDTHS = (640, 1152)

for src_name, out_name in IMAGES.items():
    im = Image.open(SRC / src_name).convert("RGB")
    for w in WIDTHS:
        h = round(im.height * w / im.width)
        r = im if w == im.width else im.resize((w, h), Image.LANCZOS)
        r.save(OUT / f"{out_name}-{w}.webp", "WEBP", quality=78, method=6)
        r.save(OUT / f"{out_name}-{w}.jpg", "JPEG", quality=80, optimize=True, progressive=True)
        print(f"{out_name}-{w}: {w}x{h}")

# Open Graph / Twitter card image (1200x630) cropped from the hero mockup.
im = Image.open(SRC / "artistic-1-mycelial-gold.png").convert("RGB")
crop_h = round(im.width * 630 / 1200)
top = (im.height - crop_h) // 2 - 30
og = im.crop((0, max(top, 0), im.width, max(top, 0) + crop_h)).resize((1200, 630), Image.LANCZOS)
og.save(OUT / "og-vitality-blend.jpg", "JPEG", quality=82, optimize=True, progressive=True)
print("og-vitality-blend.jpg: 1200x630")
