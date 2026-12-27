"""The student form: what was entered is checked, kept in a file of its own, and becomes a spreadsheet."""
import re
import time

from .spreadsheet import xlsx

# id, label, width in the spreadsheet as in the first version, longest
FIELDS = [("name", "Name", 15, 80), ("number", "Student ID", 13, 30), ("grade", "Grade", 12, 12), ("section", "Section", 17, 12), ("phone", "Phone", 17, 24), ("email", "Email", 20, 120), ("address", "Address", 18, 240)]
MOST = 5000


def check(entry, others=()):
    """What is not right, by field."""
    wrong = {}
    entry = {name: str(entry.get(name) or "").strip() for name, *_ in FIELDS}
    if not any(entry.values()):
        return entry, {"name": "No data entered, fill in the information"}
    if not entry["name"]:
        wrong["name"] = "Every entry needs a name"
    elif not any(one.isalpha() for one in entry["name"]):
        wrong["name"] = "A name has letters in it"
    if not entry["number"]:
        wrong["number"] = "Every entry needs an ID"
    else:
        same = next((one for one in others if one["number"].casefold() == entry["number"].casefold()), None)
        if same:
            wrong["number"] = f"{same['name']} has this ID already"
    if entry["phone"]:
        figures = sum(one.isdecimal() for one in entry["phone"])
        if not re.fullmatch(r"\+?[\d\s().\-/]+", entry["phone"]):
            wrong["phone"] = "Only figures, spaces and + ( ) - belong here"
        elif not 5 <= figures <= 15:
            wrong["phone"] = "This is too short for a phone number" if figures < 5 else "This is too long for a phone number"
    if entry["email"] and not re.fullmatch(r"[^\s@]+@[^\s@.]+(\.[^\s@.]+)+", entry["email"]):
        wrong["email"] = "An address looks like name@example.com"
    for name, label, _, longest in FIELDS:
        if name not in wrong and len(entry[name]) > longest:
            wrong[name] = f"At most {longest} letters fit here"
    return entry, wrong


class Students:
    def __init__(self, store):
        self.store = store

    def all(self):
        return self.store.get("entries", [])

    def save(self, entry, number=None):
        """A new entry, or another one in the place of `number`. Answers (entry, what is wrong)."""
        entries = self.all()
        entry, wrong = check(entry, [one for one in entries if one["key"] != number])
        if not wrong and number is None and len(entries) >= MOST:
            wrong = {"name": f"There is room for {MOST:,} entries"}
        if wrong:
            return None, wrong
        if number is not None and any(one["key"] == number for one in entries):
            entry["key"] = number
            entries = [entry if one["key"] == number else one for one in entries]
        else:
            entry["key"] = max([one["key"] for one in entries], default=0) + 1
            entry["at"] = int(time.time())
            entries = [*entries, entry]
        self.store.put(entries=entries)
        return entry, {}

    def remove(self, number):
        """Takes an entry out. Answers (its place, the entry), to put it back."""
        entries = self.all()
        at = next((i for i, one in enumerate(entries) if one["key"] == number), None)
        if at is None:
            return None
        self.store.put(entries=entries[:at] + entries[at + 1:])
        return at, entries[at]

    def back(self, at, entry):
        entries = [one for one in self.all() if one["key"] != entry["key"]]
        self.store.put(entries=[*entries[:at], entry, *entries[at:]])

    def spreadsheet(self):
        return xlsx("Students", [label for _, label, *_ in FIELDS], [width for _, _, width, _ in FIELDS], [[one.get(name, "") for name, *_ in FIELDS] for one in self.all()])
