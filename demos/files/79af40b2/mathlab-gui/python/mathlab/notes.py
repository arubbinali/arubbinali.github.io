"""Notes that are kept as they are written."""
import codecs
import threading
import time

LARGEST = 2_000_000  # letters


def title(text):
    """The first line that says something."""
    line = next((one.strip() for one in text.splitlines() if one.strip()), "")
    return line[:80]


def decoded(data):
    """The text of a file, whatever it was written with."""
    for mark, name in ((codecs.BOM_UTF8, "utf-8-sig"), (codecs.BOM_UTF16_LE, "utf-16"), (codecs.BOM_UTF16_BE, "utf-16")):
        if data.startswith(mark):
            return data.decode(name, "replace")
    if b"\0" in data[:4000]:
        raise ValueError("This is not a text file")
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252", "replace")


class Notes:
    def __init__(self, store, now=time.time):
        self.store, self.now = store, now
        self.one_by_one = threading.RLock()

    def _all(self):
        return self.store.get("notes", [])

    def list(self):
        """Without the text itself, the newest first."""
        return [{"key": one["key"], "title": title(one["text"]), "changed": one["changed"], "long": len(one["text"])} for one in reversed(self._all())]

    def text(self, key):
        return next((one["text"] for one in self._all() if one["key"] == key), None)

    def new(self, text=""):
        with self.one_by_one:
            notes = self._all()
            # An empty note that nobody wrote into is used again.
            if not text and notes and not notes[-1]["text"].strip():
                return notes[-1]["key"]
            key = max([one["key"] for one in notes], default=0) + 1
            self.store.put(notes=[*notes, {"key": key, "text": text[:LARGEST], "changed": self.now()}])
            return key

    def write(self, key, text):
        with self.one_by_one:
            notes = self._all()
            self.store.put(notes=[{**one, "text": text[:LARGEST], "changed": self.now()} if one["key"] == key and one["text"] != text else one for one in notes])

    def remove(self, key):
        with self.one_by_one:
            notes = self._all()
            at = next((i for i, one in enumerate(notes) if one["key"] == key), None)
            if at is None:
                return None
            self.store.put(notes=notes[:at] + notes[at + 1:])
            return at, notes[at]

    def back(self, at, note):
        with self.one_by_one:
            notes = [one for one in self._all() if one["key"] != note["key"]]
            self.store.put(notes=[*notes[:at], note, *notes[at:]])
