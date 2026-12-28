"""pack.py - the station's raw pictures to the files the office loads.

usage: pack.py <raw dir> <public dir>   (build.mjs runs it)

Each art pixel becomes 3 x 3, so the art stays crisp on a large window and a
2x display, and colours are cut to a palette, which is both the look and the
file size. Walk frames are WebP (src/walk.ts), everything else PNG.
"""
import pathlib
import sys

from PIL import Image

raw, public = map(pathlib.Path, sys.argv[1:3])
for src in sorted(raw.rglob("*.png")):
    im = Image.open(src).convert("RGBA")
    out = public / src.relative_to(raw)
    out.parent.mkdir(parents=True, exist_ok=True)
    big = im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST)
    if "rooms" in src.parts:
        few = im.convert("RGB").quantize(255, Image.Quantize.MAXCOVERAGE, kmeans=3, dither=Image.Dither.NONE).convert("RGB")
        few.resize(big.size, Image.Resampling.NEAREST).quantize(256, dither=Image.Dither.NONE).save(out, optimize=True)
    elif "-walk" in src.stem:
        big.save(out.with_suffix(".webp"), lossless=True, method=6)
    else:
        big.quantize(200, Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(out, optimize=True)
