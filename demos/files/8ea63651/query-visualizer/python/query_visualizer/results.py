"""What a query answered. All rows stay here; the page only fetches the ones it shows."""
import csv
import datetime
import io
import itertools
from decimal import Decimal

MOST = 200_000   # rows that are fetched
SHORT = 400      # letters of a cell that go to the page


def written(value):
    """A value as MySQL writes it. NULL stays None."""
    if value is None or isinstance(value, str):
        return value
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() and abs(value) < 1e15 else repr(value)
    if isinstance(value, Decimal):
        return format(value, "f")
    if isinstance(value, datetime.datetime):
        return value.isoformat(" ")
    if isinstance(value, datetime.date):
        return value.isoformat()
    if isinstance(value, datetime.timedelta):
        whole = int(value.total_seconds())
        sign, whole = "-" if whole < 0 else "", abs(whole)
        return f"{sign}{whole // 3600:02}:{whole % 3600 // 60:02}:{whole % 60:02}" + (f".{value.microseconds:06}" if value.microseconds else "")
    if isinstance(value, (bytes, bytearray)):
        try:
            text = bytes(value).decode("utf-8")
            if text.isprintable() or "\n" in text:
                return text
        except UnicodeDecodeError:
            pass
        return "0x" + bytes(value).hex().upper()
    if isinstance(value, (set, frozenset)):
        return ",".join(sorted(map(str, value)))
    return str(value)


def _order(value):
    """Numbers before text, each in its own order. NULL comes first, as in MySQL."""
    if value is None:
        return (0, 0)
    if isinstance(value, (int, float, Decimal)):
        return (1, value)
    if isinstance(value, (datetime.date, datetime.timedelta)):
        return (2, written(value))
    return (2, written(value).casefold())


class Result:
    numbers = itertools.count(1)

    def __init__(self, names, kinds, rows, more=False):
        self.number = next(Result.numbers)
        self.names, self.rows, self.more = names, rows, more
        self.kinds = [kind or self._kind(i) for i, kind in enumerate(kinds)]
        self.view = None      # places of the rows, sorted and filtered, or None for all as they came
        self.sort, self.find = None, ""
        self._texts = None

    def _kind(self, i):
        seen = [row[i] for row in self.rows[:200] if row[i] is not None]
        return "number" if seen and all(isinstance(one, (int, float, Decimal)) for one in seen) else "text"

    @property
    def count(self):
        return len(self.rows) if self.view is None else len(self.view)

    def about(self):
        return {"id": self.number, "names": self.names, "kinds": self.kinds, "count": self.count, "all": len(self.rows), "more": self.more, "sort": self.sort, "find": self.find, "wide": self._wide()}

    def _wide(self):
        """How long the texts of each column are, so that the page can give it a fitting width."""
        some = self.rows[:: max(1, len(self.rows) // 400)][:400] + self.rows[:60]
        out = []
        for i in range(len(self.names)):
            longs = sorted(len(written(row[i]) or "NULL") for row in some)
            long = longs[int(len(longs) * 0.96)] if len(longs) > 25 else longs[-1] if longs else 0
            # A number must never be cut off, so its column looks at the largest and the smallest one.
            if self.kinds[i] == "number" and len(self.rows) * len(self.names) < 4_000_000:
                values = [row[i] for row in self.rows if row[i] is not None]
                try:
                    long = max([long, *(len(written(one)) for one in (max(values), min(values)))]) if values else long
                except TypeError:
                    pass  # SQLite keeps texts among numbers, too
            out.append(long)
        return out

    def arrange(self, sort, find, check=lambda: None):
        """Sorts by [column, "up" or "down"] and keeps the rows that hold the text."""
        places = range(len(self.rows))
        find = (find or "").strip().casefold()
        if find:
            if self._texts is None:
                texts = []
                for n, row in enumerate(self.rows):
                    if n % 20000 == 0:
                        check()
                    texts.append("\n".join([written(one) or "" for one in row]).casefold())
                self._texts = texts
            check()
            texts = self._texts
            places = [i for i in places if find in texts[i]]
        if sort:
            column, way = sort
            check()
            keys = [_order(row[column]) for row in self.rows]
            places = sorted(places, key=keys.__getitem__, reverse=way == "down")
        check()
        self.view = None if not find and not sort else list(places)
        self.sort, self.find = sort, find
        return self.count

    def row(self, i):
        return self.rows[i if self.view is None else self.view[i]]

    def part(self, first, count):
        out = []
        for i in range(max(0, first), min(self.count, first + count)):
            cells = []
            for value in self.row(i):
                text = written(value)
                cells.append(text if text is None or len(text) <= SHORT else text[:SHORT] + "…")
            out.append(cells)
        return out

    def places(self, first, count):
        """Which row of the answer stands at each place, once it is sorted."""
        last = min(self.count, first + count)
        return list(range(first, last)) if self.view is None else self.view[first:last]

    def cell(self, i, column):
        return written(self.row(i)[column])

    def text(self, first=0, last=None, columns=None, names=True):
        """Rows for the clipboard, with a tab between the cells, as spreadsheets like it."""
        out = io.StringIO()
        pen = csv.writer(out, delimiter="\t", lineterminator="\r\n")
        some = range(len(self.names)) if columns is None else columns
        if names:
            pen.writerow([self.names[i] for i in some])
        for i in range(first, self.count if last is None else min(self.count, last + 1)):
            row = self.row(i)
            pen.writerow(["NULL" if row[k] is None else written(row[k]) for k in some])
        return out.getvalue()

    def csv(self, file):
        pen = csv.writer(file)
        pen.writerow(self.names)
        for i in range(self.count):
            pen.writerow(["" if one is None else written(one) for one in self.row(i)])


class Changes:
    """Rows a query has changed, ready to be shown: old and new next to each other."""

    def __init__(self, changed):
        self.number = next(Result.numbers)
        self.names, self.table, self.database, self.along = changed.columns, changed.table, changed.database, changed.along
        self.rows = changed.rows
        shown = [one.after or one.before for one in self.rows[:200]]
        self.kinds = ["number" if any(row[i] is not None for row in shown) and all(row[i] is None or isinstance(row[i], (int, float, Decimal)) and not isinstance(row[i], bool) for row in shown) else "text" for i in range(len(self.names))]

    def about(self):
        kinds = {}
        for one in self.rows:
            kinds[one.kind] = kinds.get(one.kind, 0) + 1
        touched = sorted({i for one in self.rows if one.kind == "changed" for i, (a, b) in enumerate(zip(one.before, one.after)) if a != b})
        wide = [max([len(name)] + [len(written((row or ())[i]) or "NULL") for one in self.rows[:300] for row in (one.before, one.after) if row]) for i, name in enumerate(self.names)]
        return {"id": self.number, "changes": True, "table": self.table, "database": self.database, "along": self.along, "names": self.names, "kinds": self.kinds, "count": len(self.rows), "of": kinds, "touched": touched, "wide": wide}

    def part(self, first, count):
        def cells(row):
            return None if row is None else [text if text is None or len(text) <= SHORT else text[:SHORT] + "…" for text in map(written, row)]

        return [[one.kind, cells(one.before), cells(one.after)] for one in self.rows[first:first + count]]

    def cell(self, i, column):
        """The value, or the old and the new one if it is another by now."""
        one = self.rows[i]
        if one.before and one.after and one.before[column] != one.after[column]:
            return [written(one.before[column]), written(one.after[column])]
        return written((one.after or one.before)[column])

    def text(self, first=0, last=None, columns=None, names=True):
        """Rows for the clipboard, as they are seen: what has changed as "old → new"."""
        out = io.StringIO()
        pen = csv.writer(out, delimiter="\t", lineterminator="\r\n")
        some = range(len(self.names)) if columns is None else columns
        if names:
            pen.writerow([self.names[i] for i in some])
        for i in range(first, len(self.rows) if last is None else min(len(self.rows), last + 1)):
            cells = [self.cell(i, k) for k in some]
            pen.writerow([" → ".join("NULL" if v is None else v for v in one) if isinstance(one, list) else "NULL" if one is None else one for one in cells])
        return out.getvalue()

    def csv(self, file):
        pen = csv.writer(file)
        pen.writerow(["change", *[f"{name} before" for name in self.names], *[f"{name} after" for name in self.names]])
        for one in self.rows:
            blank = [""] * len(self.names)
            pen.writerow([one.kind, *([("" if v is None else written(v)) for v in one.before] if one.before else blank), *([("" if v is None else written(v)) for v in one.after] if one.after else blank)])
