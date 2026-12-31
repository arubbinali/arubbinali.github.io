# Packs what make.mjs has drawn into the pictures the site loads: python scripts/woods/pack.py <drawn> <view> <width> <height>
# For each layer one grey picture: on top how bright it is, below what it covers. And for all of them together
# one half as fine: how far it is on top, how high above the ground below, each layer beside the next.
import json, sys
import cv2, numpy as np
from PIL import Image
src, view, w, h = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); to = 'src/scene/woods'
WANDER = [30, 20, 14, 10, 8, 8]  # how far a layer may move, in points: that much is kept behind the one before it
layers, hidden, maps = [], np.zeros((h, w), np.float32), []
def spread(v, a):  # carries what is known into the empty parts around it
    v, a = v * a, a.copy(); levels = [(v, a)]
    while min(a.shape) > 2: v, a = [cv2.resize(x, (max(1, x.shape[1] // 2), max(1, x.shape[0] // 2)), interpolation=cv2.INTER_AREA) for x in (v, a)]; levels.append((v, a))
    out = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)
    for v, a in reversed(levels[:-1]):
        up = cv2.resize(out, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(a * 2, 0, 1); out = up * (1 - k) + v / np.maximum(a, 1e-6) * k
    return out
for n in range(6):
    d = np.fromfile(f'{src}/{view}-{n}.f32', np.float32).reshape(h, w, 4)[::-1].copy(); a = np.clip(d[..., 1], 0, 1); own = np.maximum(a, 1e-4)
    light, far, high = d[..., 0] / own, d[..., 2] / own, d[..., 3] / own
    size = WANDER[n] * 2 + 1; gone = cv2.erode(hidden, np.ones((size, size), np.uint8)) > 0.985  # never seen
    hidden = np.maximum(hidden, a)
    seen = np.where(gone, 0, a); rows = np.where(seen.max(1) > 0.02)[0]; top, end = max(0, int(rows[0]) - 8) // 16 * 16, min(h, (int(rows[-1]) + 24) // 16 * 16)
    scale = float(np.percentile(light[seen > 0.5], 99.7)); shown = np.clip(spread(np.minimum(light, scale), seen) / scale, 0, 1) ** (1 / 2.2)
    # Behind the layer before it, the cover stays full: a hard edge there would only cost room.
    cover = np.where(gone, 1, a); low = np.where(gone.all(1))[0]
    sheet = np.concatenate([shown[top:end], cover[top:end]]); Image.fromarray((sheet * 255 + 0.5).astype(np.uint8)).convert('RGB').save(f'{to}/{view}-{n}.webp', quality=[74, 66, 60, 56, 52, 48][n], method=6)
    half = lambda x: cv2.resize(x, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    maps.append(np.concatenate([half(spread(far, np.where(gone, 0, a))), cv2.GaussianBlur(half(spread(high, np.where(gone, 0, a))), (0, 0), 3)]))
    layers.append({'top': top, 'end': end, 'gain': round(scale, 4)}); print(n, layers[-1], round(float(seen.mean()), 3))
grid = np.concatenate([np.concatenate(maps[:3], 1), np.concatenate(maps[3:], 1)]); Image.fromarray((np.clip(grid, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGB').save(f'{to}/{view}-far.webp', quality=78, method=6)
path = f'{to}/layers.json'
try: known = json.load(open(path))
except FileNotFoundError: known = {}
known[view] = {'width': w, 'height': h, 'layers': layers}; json.dump(known, open(path, 'w', newline='\n'), indent=1)
