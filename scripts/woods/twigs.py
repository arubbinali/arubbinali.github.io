# Cuts the four best sprays out of the picture of fir twigs (Poly Haven, fir_tree_01, CC0) into one clean sheet,
# each with its stem at the middle of the lower edge. python twigs.py <twig.png> <out.png>
import sys
import cv2, numpy as np
src = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED); k = src.shape[1] / 900; SIDE = 512
out = np.zeros((SIDE * 2, SIDE * 2, 4), np.uint8)
count, marks, stats, _ = cv2.connectedComponentsWithStats((src[..., 3] > 90).astype(np.uint8), connectivity=8)
for i, (x, y) in enumerate([(728, 325), (435, 690), (710, 730), (487, 352)]):  # where their stems are
    around = marks[int(y * k) - 14:int(y * k) + 6, int(x * k) - 12:int(x * k) + 12]; ids = around[around > 0]
    one = np.bincount(ids).argmax(); left, top, wide, high = stats[one][:4]
    cut = src[top:top + high, left:left + wide].copy(); mine = marks[top:top + high, left:left + wide] == one
    cut[..., 3] = np.where(mine, cut[..., 3], 0)
    colour = cv2.inpaint(cut[..., :3], (cut[..., 3] < 128).astype(np.uint8), 3, cv2.INPAINT_TELEA) # so that no edge gets a halo
    stem = x * k - left; half = max(stem, wide - stem); size = max(2 * half, high); f = (SIDE - 8) / size
    move = np.float32([[f, 0, SIDE / 2 - stem * f], [0, f, SIDE - 4 - high * f]])
    c = cv2.warpAffine(colour, move, (SIDE, SIDE), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); a = cv2.warpAffine(cut[..., 3], move, (SIDE, SIDE), flags=cv2.INTER_CUBIC)
    r, q = (i // 2) * SIDE, (i % 2) * SIDE
    out[r:r + SIDE, q:q + SIDE, :3] = c; out[r:r + SIDE, q:q + SIDE, 3] = a
    print(i, wide, high, round(float((a > 128).mean()), 3))
cv2.imwrite(sys.argv[2], out)
