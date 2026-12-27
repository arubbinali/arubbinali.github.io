"""Finds out exactly which rows a query changes.

The tables a query names, and those the server changes along with them, are read before and after
it, all inside one transaction. What is different is what has changed. Where that cannot be known
for sure, `why` says so and nothing is shown: this never guesses.
"""
from dataclasses import dataclass, field

from . import sql

MOST = 20_000  # rows of a table that are read as a whole


class Unsure(Exception):
    """The changes cannot be told for certain. The text is for the person who asked."""


@dataclass
class Change:
    kind: str             # added, removed, changed
    before: tuple | None
    after: tuple | None


@dataclass
class Changed:
    database: str
    table: str
    columns: list
    rows: list = field(default_factory=list)
    along: bool = False   # not named in the query, but changed by a link between tables


@dataclass
class Report:
    tables: list = field(default_factory=list)
    affected: int = 0
    why: str = ""         # not empty: could not be told, and why
    note: str = ""

    def count(self, kind=None):
        return sum(1 for one in self.tables for row in one.rows if kind in (None, row.kind))


@dataclass
class _Watched:
    database: str
    name: str
    columns: list
    key: list             # places of the key columns
    part: str | None      # the condition, when only a part of the table is read
    along: bool
    before: dict | list | None = None


def _keyed(rows, key):
    return {tuple(row[i] for i in key): row for row in rows}


def _watch(link, statement, database):
    named = sql.targets(statement)
    if not named:
        raise Unsure("It is not clear from this query which tables it changes.")
    seen, found, notes = set(), [], []
    queue = [(one.database or database, one.name, False, one) for one in named]
    while queue:
        base, name, along, ref = queue.pop(0)
        if not base:
            return None, ""  # the server will say that no database is chosen
        about = link.about(base, name)
        if about is None:
            if along:
                continue
            return None, ""  # there is no such table, and the server will say so
        if (base.lower(), about["name"].lower()) in seen:
            continue
        seen.add((base.lower(), about["name"].lower()))
        if about["view"]:
            raise Unsure(f"{about['name']} is a view, so the rows behind it cannot be followed.")
        if not about["steady"]:
            raise Unsure(f"{about['name']} is a table of the kind {about['engine']}, which cannot be read before and after a query without others getting in between.")
        if about["triggers"]:
            notes.append(f"{about['name']} has triggers. They may have changed other tables as well.")
        columns = [one["name"] for one in about["columns"]]
        key = [columns.index(one) for one in about["key"]]
        part = None
        if about["rows"] > MOST:
            single = len(named) == 1 and not along and statement.verb in ("UPDATE", "DELETE") and not ref.alias
            touched = sql.is_set(statement) & {one.lower() for one in about["key"]}
            if not single or not key or touched:
                raise Unsure(f"{about['name']} has about {about['rows']:,} rows, too many to compare all of them.")
            at = sql.tail(statement)
            part = statement.text[at:] if at is not None else ""
        if not key and statement.verb == "UPDATE":
            raise Unsure(f"{about['name']} has no key, so it cannot be told for sure which old row became which new one.")
        found.append(_Watched(base, about["name"], columns, key, part, along))
        if statement.verb in ("DELETE", "UPDATE", "REPLACE"):
            queue += [(other["database"], other["table"], True, None) for other in link.follows(base, about["name"], statement.verb)]
    return found, " ".join(notes)


def run(link, statement, database, execute):
    """Runs a query that changes rows. `execute` sends it off and answers how many rows were affected."""
    report = Report()
    try:
        watched, report.note = _watch(link, statement, database)
    except Unsure as unsure:
        watched, report.why = None, str(unsure)
    if watched is None:
        report.affected = execute()
        return report
    ours = link.begin()
    try:
        try:
            for one in watched:
                one.before = link.read(one.database, one.name, one.part, MOST if one.part is None else MOST * 5)
                if one.before is None:
                    raise Unsure(f"{one.name} has too many rows to compare all of them.")
        except Unsure as unsure:
            watched, report.why = None, str(unsure)
        report.affected = execute()
        if watched is not None:
            try:
                for one in watched:
                    report.tables.append(_compare(link, one, statement))
                _count(report, statement, link, watched)
            except Unsure as unsure:
                report.tables, report.why = [], str(unsure)
    except BaseException:
        if ours:
            link.rollback()
        raise
    if ours:
        link.commit()
    report.tables = [one for one in report.tables if one.rows or not one.along]
    return report


def _compare(link, one, statement):
    changed = Changed(one.database, one.name, one.columns, along=one.along)
    if one.part is not None:
        after = link.read_keys(one.database, one.name, [one.columns[i] for i in one.key], [tuple(row[i] for i in one.key) for row in one.before])
    else:
        after = link.read(one.database, one.name, None, MOST * 2)
    if after is None:
        raise Unsure(f"{one.name} has too many rows by now to compare all of them.")
    if not one.key:
        # Without a key the same row can be there several times, so they are counted.
        left = {}
        for row in one.before:
            left[row] = left.get(row, 0) + 1
        for row in after:
            if left.get(row):
                left[row] -= 1
            else:
                changed.rows.append(Change("added", None, row))
        changed.rows[:0] = [Change("removed", row, None) for row, many in left.items() for _ in range(many)]
        return changed
    was, now = _keyed(one.before, one.key), _keyed(after, one.key)
    gone = [key for key in was if key not in now]
    new = [key for key in now if key not in was]
    pairs = {}
    if statement.verb == "UPDATE" and not one.along and gone and new:
        pairs = _paired(one, statement, was, now, gone, new)
    for key, row in was.items():
        if key in pairs:
            changed.rows.append(Change("changed", row, now[pairs[key]]))
        elif key not in now:
            changed.rows.append(Change("removed", row, None))
        elif now[key] != row:
            changed.rows.append(Change("changed", row, now[key]))
    taken = set(pairs.values())
    changed.rows += [Change("added", None, now[key]) for key in new if key not in taken]
    return changed


def _paired(one, statement, was, now, gone, new):
    """An UPDATE that changes the key itself: which old row became which new one?"""
    if len(gone) == len(new) == 1:
        return {gone[0]: new[0]}
    given = sql.is_set(statement)
    rest = [i for i, name in enumerate(one.columns) if name.lower() not in given]
    old = {tuple(was[key][i] for i in rest): key for key in gone}
    fresh = {tuple(now[key][i] for i in rest): key for key in new}
    if rest and len(old) == len(gone) and len(fresh) == len(new) and set(old) == set(fresh):
        return {key: fresh[mark] for mark, key in old.items()}
    raise Unsure("This query changes the key of its rows, so it cannot be told for sure which old row became which new one.")


def _count(report, statement, link, watched):
    """What was found has to agree with what the server counted."""
    if len(watched) != 1 or link.counts_matches:
        return
    found = report.count()
    plain = statement.verb in ("UPDATE", "DELETE") or statement.verb == "INSERT" and not any(one.up == "DUPLICATE" for one in statement.tokens)
    if plain and found != report.affected:
        raise Unsure("The server counted other rows than those that look different, so somebody else may have changed them at the same time.")
