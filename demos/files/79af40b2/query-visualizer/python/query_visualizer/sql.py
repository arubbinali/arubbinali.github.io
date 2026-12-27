"""Reads SQL just well enough to know what a query is about to do, and to which tables.

It never decides whether a query is right. That is for the server to say.
"""
import re
from dataclasses import dataclass, field

PARTS = re.compile(r"""
    (?P<space>\s+|/\*!\d*|\*/)
  | (?P<comment>--(?=\s|$)[^\n]*|\#[^\n]*|/\*.*?(?:\*/|$))
  | (?P<string>'(?:[^'\\]|\\.|'')*(?:'|$)|"(?:[^"\\]|\\.|"")*(?:"|$))
  | (?P<name>`(?:[^`]|``)*(?:`|$))
  | (?P<number>0x[0-9a-f]+|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?![\w$]))
  | (?P<word>@{0,2}[\w$]+)
  | (?P<sign><=>|->>|->|:=|<=|>=|<>|!=|\|\||&&|.)
""", re.X | re.S | re.I)


@dataclass
class Token:
    kind: str
    text: str
    start: int
    end: int
    up: str = ""

    def named(self):
        """The name it stands for, if it can be one."""
        if self.kind == "name":
            return self.text.strip("`").replace("``", "`")
        return self.text if self.kind == "word" else None


def tokens(text, all_of_them=False):
    found = []
    for one in PARTS.finditer(text):
        kind = one.lastgroup
        if all_of_them or kind not in ("space", "comment"):
            found.append(Token(kind, one.group(), one.start(), one.end(), one.group().upper() if kind in ("word", "sign") else ""))
    return found


READS = {"SELECT", "SHOW", "DESCRIBE", "DESC", "EXPLAIN", "TABLE", "VALUES", "ANALYZE", "CHECK", "CHECKSUM", "HELP"}
CHANGES = {"INSERT", "REPLACE", "UPDATE", "DELETE"}
SHAPES = {"CREATE", "ALTER", "DROP", "TRUNCATE", "RENAME"}


@dataclass
class Statement:
    text: str
    start: int
    tokens: list = field(default_factory=list)
    verb: str = ""
    at: int = 0  # which token the verb is, after a WITH

    @property
    def kind(self):
        verb = self.verb
        return "read" if verb in READS else "change" if verb in CHANGES else "shape" if verb in SHAPES else "use" if verb == "USE" else "other"

    @property
    def secret(self):
        """Queries about users may hold a password, so they are never kept."""
        words = {one.up for one in self.tokens}
        return "IDENTIFIED" in words or "PASSWORD" in words and self.verb in ("SET", "CREATE", "ALTER", "GRANT")


def _statement(text, start, end):
    piece = text[start:end]
    start += len(piece) - len(piece.lstrip())
    piece = piece.strip()
    found = tokens(piece)
    if not found:
        return None
    verb, at, depth = found[0].up, 0, 0
    if verb == "(":
        verb = next((one.up for one in found if one.up != "("), "")
    if verb == "WITH":
        for i, one in enumerate(found):
            depth += (one.up == "(") - (one.up == ")")
            if depth == 0 and one.up in CHANGES | {"SELECT", "TABLE", "VALUES"}:
                verb, at = one.up, i
                break
    return Statement(piece, start, found, verb, at)


def statements(text):
    """Splits at the semicolons that end a query."""
    found, start = [], 0
    marks = tokens(text)
    first = [one.up for one in marks[:8]]
    whole = first[:1] == ["CREATE"] and {"PROCEDURE", "FUNCTION", "TRIGGER", "EVENT"} & set(first)
    if not whole:
        for one in marks:
            if one.text == ";":
                piece = _statement(text, start, one.start)
                if piece:
                    found.append(piece)
                start = one.end
    piece = _statement(text, start, len(text))
    if piece:
        found.append(piece)
    return found


@dataclass
class Ref:
    """A table that is named in a query."""
    name: str
    database: str | None
    start: int
    end: int
    depth: int
    token: int
    alias: str | None = None


ENDS = {"WHERE", "GROUP", "ORDER", "HAVING", "LIMIT", "UNION", "EXCEPT", "INTERSECT", "SET", "VALUES", "VALUE", "SELECT", "WINDOW", "FOR", "ON", "USING", "ADD", "DROP", "MODIFY", "CHANGE", "RENAME", "TO", "AS", "LIKE", "PARTITION", "USE", "IGNORE", "FORCE", "INTO", "LOCK", "PROCEDURE", "RETURNING"}
JOINS = {"JOIN", "INNER", "LEFT", "RIGHT", "CROSS", "NATURAL", "STRAIGHT_JOIN", "OUTER"}
TALKS = {"EXTRACT", "TRIM", "SUBSTRING", "SUBSTR", "MID", "OVERLAY", "POSITION"}  # they use FROM for something else


def refs(statement):
    """Every table that is named where a table has to be."""
    marks, found, made = statement.tokens, [], set()
    depth, waits, listing, opened = 0, False, {}, []
    if marks and marks[0].up == "WITH":
        i = 1 + (len(marks) > 1 and marks[1].up == "RECURSIVE")
        level = 0
        ready = True
        while i < statement.at:
            one = marks[i]
            level += (one.up == "(") - (one.up == ")")
            if level == 0 and ready and one.named():
                made.add(one.named().lower())
                ready = False
            if level == 0 and one.up == ",":
                ready = True
            i += 1
    i = 0
    first = statement.verb
    while i < len(marks):
        one = marks[i]
        up = one.up
        if up == "(":
            opened.append((marks[i - 1].up if i else "") in TALKS)
            depth += 1
            listing[depth] = False
        elif up == ")":
            depth = max(0, depth - 1)
            if opened:
                opened.pop()
            waits = False
        elif waits and up in ("IF", "NOT", "EXISTS", "ONLY", "LATERAL", "LOW_PRIORITY", "HIGH_PRIORITY", "DELAYED", "IGNORE", "QUICK", "INTO", "TABLE", "TEMPORARY"):
            pass
        elif waits and up == "SELECT":
            waits = False
        elif waits and one.named() is not None and not one.text.startswith("@") and up not in ("OUTFILE", "DUMPFILE", "DUAL"):
            start, name, database, end, at = one.start, one.named(), None, one.end, i
            if i + 2 < len(marks) and marks[i + 1].text == "." and marks[i + 2].named() is not None:
                database, name, end = name, marks[i + 2].named(), marks[i + 2].end
                i += 2
            alias = None
            if i + 1 < len(marks) and marks[i + 1].up == "AS" and i + 2 < len(marks):
                alias = marks[i + 2].named()
                i += 2
            elif i + 1 < len(marks) and marks[i + 1].named() and marks[i + 1].up not in ENDS | JOINS:
                alias = marks[i + 1].named()
                i += 1
            if database or name.lower() not in made:
                found.append(Ref(name, database, start, end, depth, at, alias))
            waits = False
        elif up == "FROM" and not (opened and opened[-1]) or up in ("JOIN", "STRAIGHT_JOIN"):
            waits = True
            listing[depth] = True
        elif up == "INTO" and first in ("INSERT", "REPLACE", "SELECT", "WITH") or up == "TABLE" and first in SHAPES | {"TABLE", "ANALYZE", "CHECK", "CHECKSUM"}:
            waits = True
            listing[depth] = up == "TABLE"
        elif i == statement.at and up in ("INSERT", "REPLACE", "UPDATE", "TRUNCATE") or i == 0 and up in ("DESCRIBE", "DESC", "EXPLAIN"):
            waits = True
            listing[depth] = up == "UPDATE"
        elif up == "," and listing.get(depth):
            waits = True
        elif up in ENDS:
            listing[depth] = up == "USING" and first == "DELETE"
            waits = listing[depth]
        i += 1
    return found


def _at_top(statement, words, after=0):
    """The first of these words that is not inside brackets."""
    depth = 0
    for i, one in enumerate(statement.tokens):
        depth += (one.up == "(") - (one.up == ")")
        if depth == 0 and i >= after and one.up in words and one.kind == "word":
            return i
    return None


def targets(statement):
    """The tables a query changes: those it may change, if it names several."""
    if statement.kind != "change":
        return []
    named = [one for one in refs(statement) if one.depth == 0 and one.token > statement.at]
    if statement.verb in ("INSERT", "REPLACE"):
        return named[:1]
    if statement.verb == "UPDATE":
        end = _at_top(statement, {"SET"})
        return [one for one in named if end is None or one.token < end]
    return named


def tail(statement):
    """Where the condition of an UPDATE or DELETE begins, as a place in its text."""
    after = _at_top(statement, {"SET"}) or 0
    at = _at_top(statement, {"WHERE", "ORDER", "LIMIT"}, after)
    return None if at is None else statement.tokens[at].start


def has_condition(statement):
    return _at_top(statement, {"WHERE"}, statement.at) is not None


def is_set(statement):
    """The columns an UPDATE gives a new value."""
    begin = _at_top(statement, {"SET"}, statement.at)
    if begin is None:
        return set()
    end = _at_top(statement, {"WHERE", "ORDER", "LIMIT"}, begin) or len(statement.tokens)
    names, depth, fresh = set(), 0, True
    marks = statement.tokens
    for i in range(begin + 1, end):
        one = marks[i]
        depth += (one.up == "(") - (one.up == ")")
        if depth:
            continue
        if one.up == ",":
            fresh = True
        elif fresh and one.up in ("=", ":=") and marks[i - 1].named():
            names.add(marks[i - 1].named().lower())
            fresh = False
    return names


def danger(statement):
    """What would be lost by a query that cannot be taken back: (what, [refs]), or nothing."""
    words = [one.up for one in statement.tokens]
    if statement.verb in ("UPDATE", "DELETE") and not has_condition(statement) and _at_top(statement, {"LIMIT"}) is None:
        return statement.verb.lower(), targets(statement)
    if statement.verb == "TRUNCATE":
        return "truncate", refs(statement)
    if statement.verb == "DROP" and len(words) > 1:
        what = next((one for one in words[1:4] if one not in ("TEMPORARY", "IF", "EXISTS")), "")
        if what in ("DATABASE", "SCHEMA"):
            last = statement.tokens[-1]
            return "drop database", [Ref(last.named() or "", None, last.start, last.end, 0, len(words) - 1)]
        if what == "TABLE":
            return "drop table", refs(statement)
        return "drop", [Ref(statement.text[statement.tokens[1].start:], None, 0, 0, 0, 0)]
    if statement.verb == "ALTER" and "DROP" in words:
        after = [statement.tokens[i + 1 + (words[i + 1:i + 2] == ["COLUMN"])] for i, one in enumerate(words[:-1]) if one == "DROP" and i + 1 + (words[i + 1:i + 2] == ["COLUMN"]) < len(words)]
        columns = [one.named() for one in after if one.named() and one.up not in ("INDEX", "KEY", "PRIMARY", "FOREIGN", "CONSTRAINT", "CHECK", "PARTITION", "DEFAULT")]
        if columns:
            return "drop column", [*refs(statement)[:1], *[Ref(one, None, 0, 0, 0, 0) for one in columns]]
    return None
