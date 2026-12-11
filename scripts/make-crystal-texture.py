# Makes web/phone/tex/crystal.png: python3 scripts/make-crystal-texture.py web/phone/tex/crystal.png 256
# A tileable crystalline texture for Nova Phone's Invoicer: flat Voronoi facets, each lit at its own angle, with thin
# bright seams between them and a fine mineral grain. Grey + alpha (LA), so the theme's colours show through.
import numpy as np, sys
from PIL import Image, ImageFilter
N = int(sys.argv[2]) if len(sys.argv) > 2 else 256
rng = np.random.default_rng(7)
# (points kept apart, so no facet is a sliver)
pts = []
while len(pts) < 42:
    c = rng.random(2) * N
    if all(min(abs(c[0]-q[0]), N-abs(c[0]-q[0]))**2 + min(abs(c[1]-q[1]), N-abs(c[1]-q[1]))**2 > 26**2 for q in pts): pts.append(c)
pts = np.array(pts)
lit = rng.random(len(pts))                     # each facet's own light
grad = rng.normal(size=(len(pts), 2)) * 0.6    # and a slight slope across it (flat glass, a facet catching light)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
best = np.full((N, N), 1e9, np.float32); second = np.full((N, N), 1e9, np.float32); idx = np.zeros((N, N), np.int32); bx = np.zeros((N, N), np.float32); by = np.zeros((N, N), np.float32)
for i, (px, py) in enumerate(pts):
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            d = np.hypot(xx - (px + ox), yy - (py + oy))
            m = d < best
            second = np.where(m, best, np.minimum(second, d)); idx = np.where(m, i, idx); bx = np.where(m, px + ox, bx); by = np.where(m, py + oy, by); best = np.where(m, d, best)
edge = second - best                       # distance to the nearest seam
face = lit[idx] * 0.75 + ((xx - bx) * grad[idx, 0] + (yy - by) * grad[idx, 1]) / N
face = (face - face.min()) / (face.max() - face.min())
seam = np.clip(1.25 - edge, 0, 1)          # a ~1px bright seam
grain = np.zeros((N, N))  # (the grain comes from the finishes' own textures)
L = np.clip(140 + face * 115 + seam * 90, 0, 255)
A = np.clip(6 + face * 46 + seam * 64, 0, 255)
img = Image.fromarray((np.dstack([L, A]) // 4 * 4).astype(np.uint8), "LA")
img.save(sys.argv[1], optimize=True)
print(sys.argv[1], img.size)
