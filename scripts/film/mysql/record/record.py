# Photographs the real app for the film, step by step, and cuts the pictures into the pieces that the film is put together from:
#   python scripts/film/mysql/record/record.py <folder of the Query Visualizer>
# It needs Windows, MySQL, the packages of the app, and numpy, opencv-python and pillow. It takes a few minutes. The app gets a
# MySQL of its own with nothing but the database of the film in it, and never sees the one that is installed.
import json, pathlib, sys, tempfile, time
import cv2
from cut import cut
from server import own_mysql
from stage import H, KEYS, W, ctk, open_app, photo

# Full pictures of the window for every step, and for every key press the box that is typed into, with the place of the caret.
def session(folder, full, typed):
    app = open_app(folder); win = app["window"]
    for _ in range(60): win.update(); time.sleep(.025) # the third tool tells after a second that it is connected
    marks = {"size": [W, H], "rects": {}, "lines": {}, "typed": {}, "carets": {}}

    def rect(widget):
        return [round(v, 6) for v in ((widget.winfo_rootx() - win.winfo_rootx()) / W, (widget.winfo_rooty() - win.winfo_rooty()) / H, widget.winfo_width() / W, widget.winfo_height() / H)]
    def snap(name): cv2.imwrite(str(full / f"{name}.png"), photo(win), [cv2.IMWRITE_PNG_COMPRESSION, 1])
    def kids(frame, kind): return [c for c in frame.winfo_children() if isinstance(c, kind)]
    def button(frame, text): return next(b for b in kids(frame, ctk.CTkButton) if b.cget("text") == text)
    def wake(entry): entry._entry.configure(insertbackground=entry._entry.cget("bg")); entry._entry.event_generate("<FocusIn>"); win.update() # the film draws a caret of its own
    def rest(entry): entry._entry.event_generate("<FocusOut>"); win.update()
    def key(entry, name): KEYS[(entry, f"<{name}>")](None); win.update()
    def step(entry, name):
        # One picture of the box, and where the caret is in it. The box scrolls as it does for real keys.
        e = entry._entry; e.tk.call("tk::EntrySeeInsert", e._w); win.update(); x, y, w_, h_ = (round(v * f) for v, f in zip(rect(entry), (W, H, W, H)))
        cv2.imwrite(str(typed / f"{name}-{marks['typed'].setdefault(name, 0):03d}.png"), photo(win)[y:y + h_, x:x + w_], [cv2.IMWRITE_PNG_COMPRESSION, 1])
        at, last = e.index("insert"), e.index("end"); box = [int(v) for v in e.tk.call(e._w, "bbox", min(at, max(last - 1, 0)))] if last else [0, 0, 0, 0]
        left = e.winfo_rootx() - entry.winfo_rootx() + box[0] + (box[2] if at == last else 0)
        marks["carets"].setdefault(name, []).append(round(left / entry.winfo_width(), 5)); marks["typed"][name] += 1
    def write(entry, text, name):
        step(entry, name)
        for c in text:
            entry._entry.insert("insert", c); step(entry, name)
    def lines(box):
        # Where each line of a text box is, and each word that a tab stands before.
        t, every = box._textbox, []
        for n in range(1, int(t.index("end-1c").split(".")[0]) + 1):
            text = t.get(f"{n}.0", f"{n}.end"); at = t.dlineinfo(f"{n}.0")
            if not at: continue
            ox, oy, cells, i = t.winfo_rootx() - win.winfo_rootx(), t.winfo_rooty() - win.winfo_rooty(), [], 0
            for part in text.split("\t"):
                if part:
                    a, b = t.bbox(f"{n}.{i}"), t.bbox(f"{n}.{i + len(part) - 1}")
                    if a and b: cells.append([part[:40], round((ox + a[0]) / W, 6), round((ox + b[0] + b[2]) / W, 6)])
                i += len(part) + 1
            every.append({"text": text[:60], "y": round((oy + at[1]) / H, 6), "h": round(at[3] / H, 6), "cells": cells[:12]})
        return every

    # 1. The DML executor: a query, one with a typing mistake, and the history that helps to correct it.
    F = app["dml_executor"]; app["showframe"](F); win.update()
    entry = kids(F, ctk.CTkEntry)[0]; history, result, current = kids(F, ctk.CTkTextbox)
    marks["rects"]["dml"] = {"entry": rect(entry), "history": rect(history), "result": rect(result), "current": rect(current), "run": rect(button(F, "Run query [ENTER]"))}
    def now(name): snap(name); marks["lines"][name] = {"result": lines(result), "history": lines(history), "current": lines(current)}
    snap("dml-0"); wake(entry); write(entry, "select * from space.planets", "a"); key(entry, "Return"); now("dml-1")
    key(entry, "Up"); entry._entry.icursor("end"); write(entry, " order by moon desc", "b"); key(entry, "Return"); now("dml-2")
    key(entry, "Up"); entry._entry.icursor("end"); step(entry, "c")
    for _ in range(5): entry._entry.icursor(entry._entry.index("insert") - 1); step(entry, "c")
    entry._entry.insert("insert", "s"); step(entry, "c"); key(entry, "Return"); now("dml-3"); rest(entry); snap("dml-3")

    # 2. The DQL executor: a database, its tables, one table, and a change in it.
    F = app["dql_executor"]; app["showframe"](F); win.update()
    query, table, database = kids(F, ctk.CTkEntry); history, result, current = kids(F, ctk.CTkTextbox)
    marks["rects"]["dql"] = {"query": rect(query), "table": rect(table), "database": rect(database), "history": rect(history), "result": rect(result), "current": rect(current), **{k: rect(button(F, t)) for k, t in (("tables", "Show tables"), ("databases", "Show databases"), ("select", "Select database"), ("show", "Show table [ENTER]"), ("run", "Run query [ENTER]"))}}
    snap("dql-0"); wake(database); write(database, "space", "d"); key(database, "Return"); rest(database); now("dql-1")
    show = button(F, "Show tables"); show._on_enter(); win.update(); snap("dql-1-over"); show.invoke(); win.update(); show._on_leave(); now("dql-2")
    wake(table); write(table, "planets", "t"); key(table, "Return"); rest(table); now("dql-3")
    wake(query); write(query, "update planets set moons=274 where id=6", "u"); key(query, "Return"); rest(query); now("dql-4")

    # 3. The table description.
    F = app["table_description"]; app["showframe"](F); win.update()
    bases, tables = kids(F, ctk.CTkComboBox); status, description, content = kids(F, ctk.CTkTextbox)
    marks["rects"]["tab"] = {"bases": rect(bases), "tables": rect(tables), "status": rect(status), "description": rect(description), "content": rect(content)}
    snap("tab-0"); bases._dropdown_callback("space"); win.update(); snap("tab-1"); marks["choices"] = [list(bases.cget("values")), list(tables.cget("values"))]
    tables._dropdown_callback("planets"); win.update(); snap("tab-2"); marks["lines"]["tab-2"] = {"description": lines(description), "content": lines(content), "status": lines(status)}
    win.destroy()
    return marks

with own_mysql(), tempfile.TemporaryDirectory(prefix="film-pictures-", ignore_cleanup_errors=True) as room:
    full, typed = pathlib.Path(room) / "states", pathlib.Path(room) / "typed"; full.mkdir(); typed.mkdir()
    cut(session(sys.argv[1], full, typed), full, typed, pathlib.Path(__file__).resolve().parent.parent / "cut")
