# From the photographs to the pieces the film is put together from.
import json, shutil
import cv2, numpy as np
from PIL import Image

# Windows draws the edges of its letters in colour. Seen from close by that has to go: the colour is spread over a few pixels.
def calm(im):
    im = im.astype(np.float32); grey = im @ np.float32([.114, .587, .299])
    colour = cv2.blur(im - grey[..., None], (9, 1))
    return np.clip(grey[..., None] + colour + .5, 0, 255).astype(np.uint8)

def cut(marks, full, typed, out):
    shutil.rmtree(out, ignore_errors=True); out.mkdir()
    W, H = marks["size"]
    def save(name, im): Image.fromarray(im[:, :, ::-1]).save(out / f"{name}.webp", lossless=True, quality=80, method=4)
    def piece(im, r): x, y, w, h = (round(v * f) for v, f in zip(r, (W, H, W, H))); return im[y:y + h, x:x + w], [x / W, y / H, w / W, h / H]

    R, L, pieces = marks["rects"], marks["lines"], {}
    left = R["dml"]["result"][0]
    def around(lines, wide, x=left, pad=.0116): return [x, lines[0]["y"] - pad, wide, lines[-1]["y"] + lines[-1]["h"] - lines[0]["y"] + pad * 2]
    rows = lambda name, box="result": [l for l in L[name][box] if l["text"].strip() and not l["text"].startswith("***") and "Connected" not in l["text"] and l["text"] != "Initialization"]
    wanted = {}
    for name in ("dml-1", "dml-3", "dql-3", "dql-4"): wanted[f"table-{name}"] = (name, around(rows(name), .4245))
    wanted["error"] = ("dml-2", around(rows("dml-2"), .2625))
    wanted["chosen"] = ("dql-1", around(rows("dql-1"), .2245))
    # The box with the query that was run, cut so that its words are exactly where they were in the box they were typed into.
    def top(im): rows_ = np.where(im[24:-24, 40:-40].max((1, 2)) > 120)[0]; return rows_[0] + 24
    for name, key in (("dml-1", "a-027"), ("dml-2", "a-027"), ("dml-3", "c-006"), ("dql-4", "u-039")):
        line, (_, _, w, h) = L[name]["current"][0], R["dml"]["entry"]; r = [line["cells"][0][1] - marks["carets"]["a"][0] * w, line["y"] + line["h"] / 2 - h / 2, w, h]
        if name != "dml-2": drop = top(piece(cv2.imread(str(full / f"{name}.png")), r)[0]) - top(cv2.imread(str(typed / f"{key}.png")))
        r[1] += drop / H; wanted[f"ran-{name}"] = (name, r)
    wanted["list"] = ("dql-2", around(rows("dql-2"), .2245))
    for name in ("dml-1", "dml-2", "dml-3"): wanted[f"history-{name}"] = (name, around([l for l in L[name]["history"] if l["text"].strip()], .2245, pad=.0088))
    box = R["tab"]["description"]; wanted["description"] = ("tab-2", around(rows("tab-2", "description"), .775, box[0]))
    wanted["tables"] = ("dql-1", R["dql"]["tables"]); wanted["tables-over"] = ("dql-1-over", R["dql"]["tables"])
    for n, state in (("0", "tab-0"), ("1", "tab-1"), ("2", "tab-2")):
        for box in ("bases", "tables"): wanted[f"pick-{box}-{n}"] = (state, R["tab"][box])
    for path in sorted(full.glob("*.png")):
        im = calm(cv2.imread(str(path))); save(f"win-{path.stem}", cv2.resize(im, (3840, 2160), interpolation=cv2.INTER_AREA))
        for key, (state, r) in wanted.items():
            if state == path.stem: one, exact = piece(im, r); save(key, one); pieces[key] = {"rect": exact, "size": [one.shape[1], one.shape[0]]}
    for path in sorted(typed.glob("*.png")): save(f"key-{path.stem}", calm(cv2.imread(str(path))))
    (out / "marks.json").write_text(json.dumps({**marks, "pieces": pieces}), encoding="utf-8")
