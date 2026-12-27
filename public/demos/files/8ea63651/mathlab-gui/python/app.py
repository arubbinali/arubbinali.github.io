"""MathLab GUI. The mathematics and everything that is kept is in mathlab/, the pages are in ui/."""
import base64
import sys
import threading
from decimal import Decimal
from fractions import Fraction
from functools import cache
from pathlib import Path

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from shell import App, Refused  # noqa: E402
from shell.store import Store  # noqa: E402

from mathlab import calculate, equations, storage  # noqa: E402
from mathlab.calculate import Wrong  # noqa: E402
from mathlab.notes import Notes, decoded, title  # noqa: E402
from mathlab.students import FIELDS, Students  # noqa: E402
from mathlab.timer import Timer  # noqa: E402

app = App("MathLab GUI", __file__, single=True)
TEXT = [("Text file", "*.txt"), ("All files", "*.*")]


def said(wrong):
    return {"wrong": wrong.message, "start": wrong.start, "end": wrong.end, "open": wrong.open, "which": getattr(wrong, "which", None)}


# What somebody chose, so that it is the same the next time

@app.call("kept")
def kept():
    return app.settings.get("chosen", {})


@app.call("keep")
def keep(name, value):
    if name in ("clock", "storage", "equation", "timer", "note") and len(str(value)) < 500:
        app.settings.put(chosen={**app.settings.get("chosen", {}), name: value})


# The calculator

@cache
def paper():
    return Store(app.data / "calculator.json")


def last():
    """The last answer, exactly as it was."""
    lines = paper().get("lines", [])
    if not lines:
        return None
    exact = lines[-1]["value"]
    return Decimal(exact[1:]) if exact.startswith("~") else Fraction(exact)


@app.call("calculator.look", lane="calculator")
def look(text):
    """What it would be, while it is still being typed."""
    if not text.strip():
        return None
    try:
        return calculate.show(calculate.work_out(text, last()))
    except Wrong as wrong:
        return said(wrong)


@app.call("calculator.take", lane="calculator")
def take(text):
    try:
        found = calculate.work_out(text, last())
    except Wrong as wrong:
        return {**said(wrong), "open": False}
    lines = paper().get("lines", [])
    exact = str(found) if isinstance(found, Fraction) else f"~{found:.60g}"
    if len(exact) > 5000:
        exact = f"~{Decimal(found.numerator) / Decimal(found.denominator)}"
    line = {"key": max([one["key"] for one in lines], default=0) + 1, "text": text.strip(), "shown": calculate.show(found), "value": exact}
    paper().put(lines=[*lines, line][-200:])
    return line


@app.call("calculator.lines", lane="calculator")
def lines():
    return paper().get("lines", [])


@app.call("calculator.forget", lane="calculator")
def forget(key=None):
    was = paper().get("lines", [])
    paper().put(lines=[one for one in was if key is not None and one["key"] != key], gone=was)


@app.call("calculator.back", lane="calculator")
def back():
    """What was thrown away last is there again, and so is what came after it."""
    now, gone = paper().get("lines", []), paper().get("gone", [])
    known = {one["key"] for one in now}
    paper().put(lines=sorted([*now, *(one for one in gone if one["key"] not in known)], key=lambda one: one["key"])[-200:], gone=[])
    return lines()


# Equations and storage

@app.call("solve", lane="solve")
def solve(c):
    try:
        return equations.solve(*equations.read([one.strip() or "0" for one in c]))
    except Wrong as wrong:
        return said(wrong)


@app.call("convert", lane="convert")
def convert(text, unit, step):
    try:
        return storage.convert(text, unit, step)
    except Wrong as wrong:
        return said(wrong)


# The timer. In its own window the app rings itself, elsewhere the page does it.

def ring():
    app.emit("timer", timer.about())
    if app.window is None:
        return
    import winsound

    app.on_window(app.window.attention)
    winsound.PlaySound(str(app.file("ui", "sound", "alarm.wav")), winsound.SND_FILENAME | winsound.SND_ASYNC | winsound.SND_LOOP)
    turn = timer.turn()
    threading.Timer(60, lambda: timer.turn() == turn and hush()).start()


def hush():
    if app.window is not None:
        import winsound

        winsound.PlaySound(None, 0)


timer = Timer(ring, waits=sys.platform != "emscripten")


@app.call("timer", lane="timer")
def tell_timer(do="about", seconds=None):
    if do != "about":
        hush()
    if do == "set":
        return timer.set(seconds)
    if do == "end":  # where there are no threads, the page says when
        timer.end()
    return {"about": timer.about, "end": timer.about, "start": timer.start, "pause": timer.pause, "reset": timer.reset}[do]()


# Notes

@cache
def notes():
    return Notes(Store(app.data / "notes.json"))


@app.call("notes.list", lane="notes")
def list_notes():
    return notes().list()


@app.call("notes.text", lane="notes")
def text_of(key):
    return notes().text(key)


@app.call("notes.new", lane="notes")
def new_note(text=""):
    return notes().new(text)


@app.call("notes.write", lane="notes")
def write_note(key, text):
    notes().write(key, text)


gone_notes = []


@app.call("notes.remove", lane="notes")
def remove_note(key):
    found = notes().remove(key)
    if found:
        gone_notes.append(found)


@app.call("notes.back", lane="notes")
def note_back():
    if gone_notes:
        at, note = gone_notes.pop()
        notes().back(at, note)
        return note["key"]
    return None


@app.call("notes.bring", lane="notes")
def bring_note(data):
    """A text file that the page has read itself."""
    try:
        return notes().new(decoded(base64.b64decode(data)))
    except ValueError as problem:
        raise Refused(str(problem)) from None


@app.call("notes.open")
def open_note():
    path = app.ask_open("Open a text file", TEXT)
    if not path:
        return None
    try:
        data = Path(path).read_bytes()
        if len(data) > 8_000_000:
            raise Refused("This file is too large for a note")
        return notes().new(decoded(data))
    except OSError as problem:
        raise Refused(f"The file could not be opened. {problem.strerror or ''}".strip()) from None
    except ValueError as problem:
        raise Refused(str(problem)) from None


@app.call("notes.save")
def save_note(key):
    text = notes().text(key) or ""
    name = "".join(one for one in title(text) if one not in '\\/:*?"<>|' and ord(one) > 31).strip(" .")[:60] or "Note"
    return app.save("Save as a text file", f"{name}.txt", TEXT, text.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8"))


# The student form

@cache
def students():
    return Students(Store(app.data / "students.json"))


@app.call("students.all", lane="students")
def all_students():
    return {"fields": [[name, label, longest] for name, label, _, longest in FIELDS], "entries": students().all()}


@app.call("students.save", lane="students")
def save_student(entry, key=None):
    saved, wrong = students().save(entry, key)
    return {"entry": saved, "wrong": wrong}


gone_students = []


@app.call("students.remove", lane="students")
def remove_student(key):
    found = students().remove(key)
    if found:
        gone_students.append(found)


@app.call("students.back", lane="students")
def student_back():
    if not gone_students:
        return None
    at, entry = gone_students.pop()
    students().back(at, entry)
    return entry


@app.call("students.export")
def export():
    return app.save("Export to Excel", "Students.xlsx", [("Excel workbook", "*.xlsx")], students().spreadsheet)


app.closing.append(hush)

if __name__ == "__main__":
    app.run()
