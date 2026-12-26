# The last step of make.mjs: from numbers to the pictures the site loads.
# For each shape, wide and tall, there are two. In the first one red, green and blue are the light of the
# front, the middle and the back. The second one says how much can be seen through each of them, and in
# a strip below that how far away they are. src/scene/nebula.js puts them together again. Besides, there are
# whole pictures (sky*), for as long as nothing moves yet.
import json, sys
import cv2, numpy as np
from PIL import Image
numbers, stars, out = sys.argv[1:4]
W, H, DIM = 3072, 1920, 0.38  # DIM as in src/scene/nebula.js
TALL = (1245, 1240)  # where the piece for tall screens begins, and how wide it is
blur = lambda im, size: cv2.GaussianBlur(im, (0, 0), size)
small = lambda im, w, h: cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
chance = np.random.default_rng(1)
byte = lambda x: (np.clip(x, 0, 1) * 255 + chance.uniform(0, 1, x.shape)).clip(0, 255).astype(np.uint8)

lights, throughs, deeps = [], [], []
for i in range(3):
    light, through, deep = np.moveaxis(np.fromfile(f"{numbers}-{i}.f32", np.float32).reshape(H, W, 3), 2, 0)
    light = np.maximum(light * 0.9, 0)
    light = light * 0.88 + (blur(light, 8) * 0.4 + blur(light, 31) * 0.35 + blur(light, 115) * 0.25) * 0.12
    # Printed like a photograph: the curve first, then a little more contrast in what is fine and in what is not.
    tone = np.sqrt(1 / (1 + 0.7 / np.maximum(light, 1e-6) ** 1.25))
    tone += (tone - blur(tone, 1.6)) * 0.55 + (tone - blur(tone, 14)) * 0.28 * np.clip(tone * 3, 0, 1)
    lights.append(np.clip(tone, 0, 1))
    throughs.append(np.clip(through, 0, 1))
    # How far away it is, where there is something. The gaps are filled from around them.
    there = (deep < 5) * np.clip(1 - through + tone * 0.5, 0.0005, 1)
    a, b = (sum(blur(small(x.astype(np.float32), 192, 120), k) * w for k, w in ((1.6, 1), (6, 0.05), (24, 0.002))) for x in (np.where(deep < 5, deep, 0) * there, there))
    deeps.append(blur(a / b, 2.4))
light, through, deep = (np.stack(x, -1) for x in (lights, throughs, deeps))

def layers(name, left, wide):
    Image.fromarray(byte(light[:, left:left + wide])).save(f"{out}/{name}-light.avif", quality=64, subsampling="4:4:4", speed=3)
    # Below it, in a strip of its own, the depth: 96 wide and 60 high.
    piece = small(through[:, left:left + wide], wide // 2, H // 2)
    far = small(deep[:, round(left * 192 / W):round((left + wide) * 192 / W)], 96, 60) / 2 + 0.5
    strip = np.pad(far, ((0, 4), (0, wide // 2 - 96), (0, 0)), mode="edge")
    Image.fromarray(byte(np.concatenate([piece, strip]))).save(f"{out}/{name}-through.avif", quality=66, subsampling="4:4:4", speed=3)

def still(name, left, wide, places, sizes):
    f, m, b = (light[:, left:left + wide, i] ** 2 for i in range(3))
    tf, tm, tb = (through[:, left:left + wide, i] for i in range(3))
    seen, sky = np.sqrt(np.clip(f + tf * (m + tm * b), 0, 1)), np.zeros((H, wide), np.float32)
    for x, y, bright, _ in np.reshape(places, (-1, 4)):
        px, py, size = x * H, (1 - y) * H, 1.0 + 0.42 * bright
        x0, y0 = int(px), int(py); r = int(size * 4) + 1
        if not (r < x0 < wide - r and r < y0 < H - r): continue
        ys, xs = np.mgrid[y0 - r:y0 + r + 1, x0 - r:x0 + r + 1]
        sky[ys, xs] += bright / DIM * np.exp(-((xs - px) ** 2 + (ys - py) ** 2) / (2 * size * size))
    im = Image.fromarray(byte(np.clip(seen + np.clip(sky, 0, 1) * tf * tm * tb, 0, 1)))
    for more, w, h in sizes:
        one = im if w == wide else im.resize((w, h), Image.LANCZOS)
        one.save(f"{out}/{name}{more}.avif", quality=58, speed=3)
        one.convert("RGB").save(f"{out}/{name}{more}.webp", quality=74, method=6)

stars = json.load(open(stars))
layers("wide", 0, W); layers("tall", *TALL)
still("sky", 0, W, stars["wide"], [("", W, H), ("-small", 1792, 1120)])
still("sky-tall", *TALL, stars["tall"], [("", TALL[1], H)])
