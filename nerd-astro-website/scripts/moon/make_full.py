"""Near side of the Moon as a disc, from the LROC colour map. Usage: python3 make_full.py base-color.webp out.webp"""
import sys
import numpy as np
from PIL import Image
src = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
h, w, _ = src.shape
n, k = 480, 2
g = (np.arange(n * k) + .5) / (n * k) * 2 - 1
x, y = np.meshgrid(g, -g)
r = np.hypot(x, y)
z = np.sqrt(np.clip(1 - r * r, 0, 1))
lat, lon = np.arcsin(np.clip(y, -1, 1)), np.arctan2(x, z)
c = src[np.clip(((.5 - lat / np.pi) * h).astype(int), 0, h - 1), np.clip(((lon / (2 * np.pi) + .5) * w).astype(int), 0, w - 1)]
img = Image.fromarray(np.clip(c * 1.25, 0, 255).astype('uint8')).resize((n, n), Image.LANCZOS)
img.save(sys.argv[2], quality=80)
