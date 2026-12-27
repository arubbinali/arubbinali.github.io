"""Sample data to explore without a server. It lives in memory only and is gone with the app.

SQLite does the work. A thin layer lets it answer the way MySQL would: databases to choose from,
SHOW and DESCRIBE, the usual functions, and errors with the numbers of MySQL.
"""
import datetime
import functools
import re
import sqlite3
import sys
import threading
import time
from decimal import Decimal

from . import sql
from .errors import Problem

SEED = """
CREATE TABLE school.students (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(40) NOT NULL COLLATE NOCASE, grade INT, section CHAR(1) COLLATE NOCASE, city VARCHAR(30) COLLATE NOCASE);
INSERT INTO school.students VALUES (1,'Student A',11,'A','Jeddah'),(2,'Student B',11,'B','Jeddah'),(3,'Student C',12,'A','Riyadh'),(4,'Student D',10,'C','Lahore'),(5,'Student E',12,'B','Kuala Lumpur'),(6,'Student F',10,'A','Karachi'),(7,'Student G',11,'C',NULL),(8,'Student H',12,'B','Jeddah');
CREATE TABLE school.subjects (code VARCHAR(8) PRIMARY KEY NOT NULL COLLATE NOCASE, title VARCHAR(40) NOT NULL COLLATE NOCASE, hours INT DEFAULT 4);
INSERT INTO school.subjects VALUES ('CS','Computer Science',5),('MA','Mathematics',6),('PH','Physics',4),('EN','English',4);
CREATE TABLE school.marks (student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE, subject VARCHAR(8) NOT NULL COLLATE NOCASE REFERENCES subjects(code), mark INT, PRIMARY KEY (student_id, subject));
INSERT INTO school.marks VALUES (1,'CS',94),(1,'MA',88),(2,'CS',71),(2,'PH',80),(3,'MA',97),(3,'CS',90),(4,'EN',76),(5,'PH',85),(5,'CS',68),(6,'MA',73),(7,'EN',NULL),(8,'PH',91);
CREATE TABLE shop.products (id INTEGER PRIMARY KEY AUTOINCREMENT, product VARCHAR(40) NOT NULL COLLATE NOCASE, price DECIMAL(8,2), stock INT DEFAULT 0);
INSERT INTO shop.products VALUES (1,'Keyboard',129.90,14),(2,'Mouse',59.50,32),(3,'Monitor',689.00,6),(4,'USB hub',45.00,0),(5,'Headphones',219.00,11);
CREATE TABLE shop.customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(40) NOT NULL COLLATE NOCASE, city VARCHAR(30) COLLATE NOCASE);
INSERT INTO shop.customers VALUES (1,'Customer A','Jeddah'),(2,'Customer B','Lahore'),(3,'Customer C',NULL);
CREATE TABLE shop.orders (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INT NOT NULL REFERENCES customers(id), product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE, quantity INT NOT NULL, ordered_on DATE);
INSERT INTO shop.orders VALUES (1,1,1,2,'2024-08-14'),(2,2,3,1,'2024-08-20'),(3,1,2,5,'2024-09-02'),(4,3,1,1,'2024-09-05'),(5,2,5,2,'2024-09-11');
CREATE TABLE space.planets (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(20) NOT NULL UNIQUE COLLATE NOCASE, radius_km INT NOT NULL, day_hours DECIMAL(6,1), moons INT DEFAULT 0);
INSERT INTO space.planets VALUES (1,'Mercury',2440,4222.6,0),(2,'Venus',6052,2802.0,0),(3,'Earth',6371,24.0,1),(4,'Mars',3390,24.7,2),(5,'Jupiter',69911,9.9,97),(6,'Saturn',58232,10.7,146),(7,'Uranus',25362,17.2,28),(8,'Neptune',24622,16.1,16);
CREATE TABLE space.missions (id INTEGER PRIMARY KEY AUTOINCREMENT, launched DATE NOT NULL, planet_id INT REFERENCES planets(id), name VARCHAR(30) NOT NULL COLLATE NOCASE);
INSERT INTO space.missions VALUES (1,'1977-08-20',8,'Voyager 2'),(2,'1977-09-05',6,'Voyager 1'),(3,'1989-10-18',5,'Galileo'),(4,'1997-10-15',6,'Cassini'),(5,'2004-08-03',1,'Messenger'),(6,'2011-08-05',5,'Juno'),(7,'2020-07-30',4,'Perseverance');
CREATE TABLE space.readings (id INTEGER PRIMARY KEY AUTOINCREMENT, planet_id INT NOT NULL REFERENCES planets(id), day INT NOT NULL, light INT NOT NULL, note VARCHAR(20) COLLATE NOCASE);
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100000)
INSERT INTO space.readings SELECT i, 1 + (i * 7919) % 8, 1 + (i - 1) / 8, 200 + (i * 104729) % 811, CASE WHEN i % 17 = 0 THEN 'storm' WHEN i % 5 = 0 THEN 'clear' END FROM n;
"""
SYSTEM = {"main", "temp"}
GONE = (2006, "MySQL server has gone away")
OTHERS = {"NOTHING", "INDEXED", "DEFERRABLE", "TRANSACTION", "RETURNING", "NOTNULL"}  # words of SQLite that are names for MySQL


# SQLite would show 129.90 as 129.9. The number of decimals is kept in the name of the type, as in
# DECIMAL_2(8,2), and taken out again wherever a type is shown.
for _places in range(31):
    sqlite3.register_converter(f"DECIMAL_{_places}", lambda raw, one=Decimal(1).scaleb(-_places): Decimal(raw.decode()).quantize(one))


def _date(kind):
    def read(raw):
        try:
            return kind.fromisoformat(raw.decode())
        except ValueError:
            return raw.decode()  # SQLite lets anything into a column of dates
    return read


sqlite3.register_converter("DATE", _date(datetime.date))
for _kind in ("DATETIME", "TIMESTAMP"):
    sqlite3.register_converter(_kind, _date(datetime.datetime))
DECIMALS = re.compile(r"\b(DECIMAL|NUMERIC|DEC)\b(\s*\(\s*\d+\s*(?:,\s*(\d+)\s*)?\))?", re.I)


def _with_places(text):
    return DECIMALS.sub(lambda one: f"DECIMAL_{one[3] or 0}{one[2] or '(10,0)'}", text)


def _without_places(text):
    return re.sub(r"\bDECIMAL_\d+", "DECIMAL", text)


def _aside(ask):
    """For questions on the side. They wait for their turn, and ask again if they were hit by a stop
    that was meant for a query."""
    @functools.wraps(ask)
    def turn(self, *given):
        with self.lock:
            for left in (2, 1, 0):
                if self.shut:
                    raise Problem(*GONE)
                try:
                    return ask(self, *given)
                except sqlite3.OperationalError as error:
                    if not left or "interrupted" not in str(error):
                        raise
    return turn


def _quote(name):
    return "`" + name.replace("`", "``") + "`"


class Demo:
    demo = True
    counts_matches = True  # SQLite counts every row a query touches, changed or not
    label = "Demo data"
    version = "8.0"

    def __init__(self):
        self.lock, self.wake, self.shut = threading.RLock(), threading.Event(), False
        self.longest = 15 if sys.platform == "emscripten" else None  # seconds; on a website nobody could stop a query
        self.until = float("inf")
        self.at = sqlite3.connect(":memory:", isolation_level=None, check_same_thread=False, detect_types=sqlite3.PARSE_DECLTYPES)
        for name in ("school", "shop", "space"):
            self.at.execute(f"ATTACH ':memory:' AS {name}")
        self._functions()
        self.at.executescript(_with_places(SEED))
        self.at.execute("PRAGMA foreign_keys = ON")
        self.database = None
        self.open = False

    def _functions(self):
        def of_date(part):
            return lambda text: int(str(text)[slice(*part)]) if text else None

        make = self.at.create_function
        make("CONCAT", -1, lambda *parts: None if None in parts else "".join(_plain(one) for one in parts), deterministic=True)
        make("CONCAT_WS", -1, lambda gap, *parts: gap.join(_plain(one) for one in parts if one is not None), deterministic=True)
        make("NOW", 0, lambda: datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
        make("CURDATE", 0, lambda: datetime.date.today().isoformat())
        make("CURTIME", 0, lambda: datetime.datetime.now().strftime("%H:%M:%S"))
        make("YEAR", 1, of_date((0, 4))); make("MONTH", 1, of_date((5, 7))); make("DAY", 1, of_date((8, 10)))
        make("IF", 3, lambda test, yes, no: yes if test else no)
        make("LEFT", 2, lambda text, many: None if text is None else _plain(text)[:max(0, many)])
        make("RIGHT", 2, lambda text, many: None if text is None else _plain(text)[-many:] if many > 0 else "")
        make("CHAR_LENGTH", 1, lambda text: None if text is None else len(_plain(text)))
        make("REVERSE", 1, lambda text: None if text is None else _plain(text)[::-1])
        make("DATEDIFF", 2, lambda a, b: None if not a or not b else (datetime.date.fromisoformat(a[:10]) - datetime.date.fromisoformat(b[:10])).days)
        make("DATABASE", 0, lambda: self.database)
        make("SCHEMA", 0, lambda: self.database)
        make("VERSION", 0, lambda: "demo")
        make("USER", 0, lambda: "demo@localhost")
        make("SLEEP", 1, lambda seconds: int(self.wake.wait(max(0, min(30, seconds or 0)))))

    # What there is

    @_aside
    def databases(self):
        return sorted(row[1] for row in self.at.execute("PRAGMA database_list") if row[1] not in SYSTEM)

    @_aside
    def elsewhere(self, table):
        """The databases that have a table of this name."""
        return [base for base in self.databases() if any(one.lower() == table.lower() for one in self._tables(base))]

    def _base(self, name):
        return next((one for one in self.databases() if one.lower() == name.lower()), None)

    def _tables(self, base):
        return {name: kind for name, kind in self.at.execute(f"SELECT name, type FROM {_quote(base)}.sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name")}

    @_aside
    def schema(self, name):
        base = self._base(name)
        if not base:
            raise Problem(1049, f"Unknown database '{name}'")
        tables = [{"name": one, "view": kind == "view", "rows": self._size(base, one), "columns": self._columns(base, one)} for one, kind in self._tables(base).items()]
        return {"tables": tables, "links": self._links(base, [one["name"] for one in tables])}

    def _size(self, base, table):
        return self.at.execute(f"SELECT COUNT(*) FROM {_quote(base)}.{_quote(table)}").fetchone()[0]

    def _columns(self, base, table):
        info = self.at.execute(f"PRAGMA {_quote(base)}.table_info({_quote(table)})").fetchall()
        points = {row[3].lower() for row in self.at.execute(f"PRAGMA {_quote(base)}.foreign_key_list({_quote(table)})")}
        single = set()
        for row in self.at.execute(f"PRAGMA {_quote(base)}.index_list({_quote(table)})").fetchall():
            if row[2]:
                inside = [one[2] for one in self.at.execute(f"PRAGMA {_quote(base)}.index_info({_quote(row[1])})")]
                if len(inside) == 1:
                    single.add(inside[0].lower())
        keys = sum(1 for row in info if row[5])
        made = (self.at.execute(f"SELECT sql FROM {_quote(base)}.sqlite_master WHERE name = ?", (table,)).fetchone() or [""])[0] or ""
        columns = []
        for _, name, kind, notnull, default, key in info:
            counts = bool(key and keys == 1 and re.search(r"AUTOINCREMENT", made, re.I))
            mark = "PRI" if key else "UNI" if name.lower() in single else "MUL" if name.lower() in points else ""
            columns.append({"name": name, "type": "int" if kind.upper() == "INTEGER" else _without_places(kind).lower() or "text", "key": mark, "null": not (notnull or key), "default": None if default is None else str(default).strip("'"), "extra": "auto_increment" if counts else "", "points": name.lower() in points})
        return columns

    def _links(self, base, tables):
        found = []
        for table in tables:
            for row in self.at.execute(f"PRAGMA {_quote(base)}.foreign_key_list({_quote(table)})").fetchall():
                there = next((one for one in tables if one.lower() == row[2].lower()), row[2])
                found.append({"table": table, "column": row[3], "toDatabase": base, "to": there, "toColumn": row[4] or "id", "onUpdate": row[5], "onDelete": row[6]})
        return found

    # For changes.py

    @_aside
    def about(self, base, name):
        base = self._base(base)
        table = next((one for one in self._tables(base) if one.lower() == name.lower()), None) if base else None
        if table is None:
            return None
        columns = self._columns(base, table)
        order = {row[1]: row[5] for row in self.at.execute(f"PRAGMA {_quote(base)}.table_info({_quote(table)})")}
        triggers = self.at.execute(f"SELECT COUNT(*) FROM {_quote(base)}.sqlite_master WHERE type = 'trigger' AND tbl_name = ?", (table,)).fetchone()[0]
        return {"name": table, "view": self._tables(base)[table] == "view", "steady": True, "engine": "", "triggers": bool(triggers), "columns": columns,
                "key": sorted((one for one in order if order[one]), key=order.get), "rows": self._size(base, table)}

    @_aside
    def follows(self, base, name, verb):
        base = self._base(base)
        which = "onUpdate" if verb == "UPDATE" else "onDelete"
        return [{"database": base, "table": one["table"]} for one in self._links(base, list(self._tables(base))) if one["to"].lower() == name.lower() and one[which] in ("CASCADE", "SET NULL", "SET DEFAULT")]

    def read(self, base, name, part, most):
        rows = self.at.execute(f"SELECT * FROM {_quote(self._base(base))}.{_quote(name)} {self._fit(part) if part else ''}").fetchmany(most + 1)
        return None if len(rows) > most else rows

    def read_keys(self, base, name, key, keys):
        found = []
        for i in range(0, len(keys), 300):
            some = keys[i:i + 300]
            test = " OR ".join("(" + " AND ".join(f"{_quote(one)} IS ?" for one in key) + ")" for _ in some)
            found += self.at.execute(f"SELECT * FROM {_quote(self._base(base))}.{_quote(name)} WHERE {test}", [_store(value) for row in some for value in row]).fetchall()
        return found

    def begin(self):
        if self.open:
            return False
        self.at.execute("BEGIN")
        return True

    def commit(self):
        self.at.execute("COMMIT")

    def rollback(self):
        if self.at.in_transaction:
            self.at.execute("ROLLBACK")

    def stop(self):
        self.wake.set()
        try:
            self.at.interrupt()
        except sqlite3.ProgrammingError:
            pass  # closed already

    def close(self):
        """Waits until nothing runs any more. Closing it under a running query would end the whole app."""
        self.shut = True
        self.stop()
        if self.lock.acquire(timeout=5):
            self.at.close()
            self.lock.release()

    # Running

    def run(self, statement, take):
        """Sends a query off. `take(names, rows)` gets what it answers. Answers how many rows it affected."""
        with self.lock:
            if self.shut:
                raise Problem(*GONE)
            self.wake.clear()
            if self.longest:
                self.until = time.monotonic() + self.longest
                self.at.set_progress_handler(lambda: time.monotonic() > self.until, 100_000)
            try:
                return self._run(statement, take)
            finally:
                self.until = float("inf")

    def _run(self, statement, take):
        own = self._own(statement, take)
        if own is not None:
            return own
        text = self._translate(statement)
        try:
            cursor = self.at.execute(text)
        except sqlite3.Error as error:
            raise self._problem(error, statement, text) from None
        except OverflowError:
            raise Problem(1264, "Out of range value for column at row 1") from None
        if cursor.description:
            try:
                take([one[0] for one in cursor.description], cursor)
            except sqlite3.Error as error:
                raise self._problem(error, statement, text) from None
            return 0
        return max(0, cursor.rowcount)

    def _own(self, statement, take):
        """What SQLite does not know by itself."""
        words = [one.up for one in statement.tokens]
        names = [one.named() for one in statement.tokens]
        verb = statement.verb
        tables = [one for one in sql.refs(statement)]
        if verb == "USE" and len(names) > 1:
            base = self._base(names[1] or "")
            if not base:
                raise Problem(1049, f"Unknown database '{names[1]}'")
            self.database = base
            return 0
        if verb == "SHOW":
            like = next((statement.tokens[i + 1].text.strip("'\"") for i, one in enumerate(words[:-1]) if one == "LIKE"), None)
            fits = (lambda name: re.fullmatch(re.escape(like).replace("%", ".*").replace("_", "."), name, re.I)) if like else (lambda name: True)
            if words[1:2] in (["DATABASES"], ["SCHEMAS"]):
                take(["Database"], [(one,) for one in self.databases() if fits(one)])
                return 0
            if words[1:2] == ["TABLES"] or words[1:3] == ["FULL", "TABLES"]:
                base = next((names[i + 1] for i, one in enumerate(words[:-1]) if one in ("FROM", "IN")), self.database)
                real = self._chosen(base)
                take([f"Tables_in_{real}"], [(one,) for one in self._tables(real) if fits(one)])
                return 0
            if words[1:2] in (["COLUMNS"], ["FIELDS"]) or words[1:3] == ["FULL", "COLUMNS"]:
                at = next((i for i, one in enumerate(words) if one in ("FROM", "IN")), None)
                if at is not None:
                    return self._describe(names[at + 1:], take)
            if words[1:3] == ["CREATE", "TABLE"]:
                base, table = self._table(names[3:])
                made = self.at.execute(f"SELECT sql FROM {_quote(base)}.sqlite_master WHERE name = ?", (table,)).fetchone()[0]
                take(["Table", "Create Table"], [(table, re.sub(r"\s+COLLATE NOCASE|\bAUTOINCREMENT\b", lambda one: "AUTO_INCREMENT" if one.group() == "AUTOINCREMENT" else "", _without_places(made)))])
                return 0
            raise Problem(0, "The demo does not know this kind of SHOW. A real server does")
        if verb in ("DESCRIBE", "DESC") or verb == "EXPLAIN" and len(words) in (2, 4) and words[1] != "SELECT":
            return self._describe(names[1:], take)
        if verb == "EXPLAIN":
            raise Problem(0, "The demo cannot explain queries. A real server can")
        if verb == "TRUNCATE" and tables:
            base, table = self._table([tables[0].database, ".", tables[0].name] if tables[0].database else [tables[0].name])
            pointed = [one for one in self._links(base, list(self._tables(base))) if one["to"].lower() == table.lower() and one["table"] != table]
            if pointed:
                raise Problem(1701, f"Cannot truncate a table referenced in a foreign key constraint (`{base}`.`{pointed[0]['table']}`)")
            self.at.execute(f"DELETE FROM {_quote(base)}.{_quote(table)}")
            return 0
        if verb in ("CREATE", "DROP") and words[1:2] in (["DATABASE"], ["SCHEMA"]):
            name = names[-1] if verb == "DROP" else next((one for one in names[2:] if one and one.upper() not in ("IF", "NOT", "EXISTS")), "")
            there = self._base(name)
            if verb == "CREATE":
                if there and "EXISTS" not in words:
                    raise Problem(1007, f"Can't create database '{name}'; database exists")
                if not there:
                    if len(self.databases()) >= 9:
                        raise Problem(0, "The demo has room for nine databases")
                    self.at.execute(f"ATTACH ':memory:' AS {_quote(name)}")
                return 1
            if not there:
                if "EXISTS" in words:
                    return 0
                raise Problem(1008, f"Can't drop database '{name}'; database doesn't exist")
            many = len(self._tables(there))
            self.at.execute(f"DETACH {_quote(there)}")
            if self.database == there:
                self.database = None
            return many
        if verb in ("START", "BEGIN") or verb == "SET" and "AUTOCOMMIT" in words and "0" in words:
            if not self.open:
                self.at.execute("BEGIN")
            self.open = True
            return 0
        if verb in ("COMMIT", "ROLLBACK") and len(words) == 1:
            if self.open:
                self.at.execute(verb)
            self.open = False
            return 0
        if verb in ("SET", "GRANT", "REVOKE", "FLUSH", "CALL", "LOCK", "UNLOCK", "LOAD", "OPTIMIZE", "ANALYZE", "CHECK", "KILL", "HANDLER", "DO") or verb == "RENAME" or verb in ("CREATE", "ALTER", "DROP") and words[1:2] and words[1] in ("USER", "ROLE", "PROCEDURE", "FUNCTION", "EVENT"):
            raise Problem(0, f"The demo does not know {verb}. A real server does")
        return None

    def _chosen(self, base):
        if not base:
            raise Problem(1046, "No database selected")
        real = self._base(base)
        if not real:
            raise Problem(1049, f"Unknown database '{base}'")
        return real

    def _table(self, names):
        base, name = (names[0], names[2]) if len(names) > 2 and names[1] in (None, ".") else (self.database, names[0] if names else "")
        base = self._chosen(base)
        table = next((one for one in self._tables(base) if one.lower() == (name or "").lower()), None)
        if table is None:
            raise Problem(1146, f"Table '{base}.{name}' doesn't exist")
        return base, table

    def _describe(self, names, take):
        base, table = self._table([one for one in names])
        take(["Field", "Type", "Null", "Key", "Default", "Extra"], [(one["name"], one["type"], "YES" if one["null"] else "NO", one["key"], one["default"], one["extra"]) for one in self._columns(base, table)])
        return 0

    def _fit(self, text):
        """The parts of a query that SQLite would understand in another way."""
        out = []
        for one in sql.tokens(text, True):
            out.append(" * 1.0 / " if one.kind == "sign" and one.text == "/" else " <> " if one.text == "!=" else " IS " if one.text == "<=>" else _single(one.text) if one.kind == "string" else one.text)
        return "".join(out)

    def _translate(self, statement):
        text, marks = statement.text, statement.tokens
        puts = []
        creates = statement.verb == "CREATE" and any(one.up == "TABLE" for one in marks[:3])
        for ref in sql.refs(statement):
            base = self._chosen(ref.database or self.database)
            known = next((one for one in self._tables(base) if one.lower() == ref.name.lower()), None)
            if known is None and not creates and not any(one.up == "EXISTS" for one in marks[:5]):
                raise Problem(1051 if statement.verb == "DROP" else 1146, f"Unknown table '{base}.{ref.name}'" if statement.verb == "DROP" else f"Table '{base}.{ref.name}' doesn't exist")
            alias = "" if ref.alias or statement.verb in ("INSERT", "REPLACE", "UPDATE", "DELETE", "CREATE", "DROP", "ALTER") and ref.depth == 0 else f" AS {_quote(known or ref.name)}"
            puts.append((ref.start, ref.end, f"{_quote(base)}.{_quote(known or ref.name)}{alias}"))
        if creates or statement.verb == "ALTER":
            for i, one in enumerate(marks):
                if one.up in ("DECIMAL", "NUMERIC", "DEC") and i and marks[i - 1].named():
                    kind = DECIMALS.match(text, one.start)
                    puts.append((one.start, kind.end(), _with_places(kind.group())))
        if creates:
            for i, one in enumerate(marks):
                if one.up == "AUTO_INCREMENT":
                    kind = next((marks[k] for k in range(i, 0, -1) if marks[k].up in ("INT", "BIGINT", "SMALLINT", "TINYINT", "MEDIUMINT", "INTEGER")), None)
                    if kind:
                        puts.append((kind.start, kind.end, "INTEGER"))
                    puts.append((one.start, one.end, ""))
                elif one.up == "UNSIGNED":
                    puts.append((one.start, one.end, ""))
            last = max((one.end for one in marks if one.text == ")"), default=None)
            if last and not any(one.up == "SELECT" for one in marks):
                puts.append((last, len(text), ""))
        for one, before, after in zip(marks, [None, *marks], [*marks[1:], None]):
            if one.up in OTHERS and before and before.up == "AS" or one.up in ("LEFT", "RIGHT") and after and after.text == "(":
                puts.append((one.start, one.end, _quote(one.text)))  # an older SQLite takes these for its own words
            elif one.kind == "sign" and one.text == "/":
                puts.append((one.start, one.end, " * 1.0 / "))
            elif one.text in ("<=>",):
                puts.append((one.start, one.end, " IS "))
            elif one.kind == "string":
                fixed = _single(one.text)
                if fixed != one.text:
                    puts.append((one.start, one.end, fixed))
        for start, end, new in sorted(puts, reverse=True):
            text = text[:start] + new + text[end:]
        return text

    def _problem(self, error, statement, text):
        said = str(error)
        base = self.database or "demo"
        if "interrupted" in said:
            if time.monotonic() > self.until:
                return Problem(3024, "Query execution was interrupted, maximum statement execution time exceeded")
            return Problem(1317, "Query execution was interrupted")
        found = re.search(r"no such column: (\S+)", said)
        if found:
            return Problem(1054, f"Unknown column '{found[1].strip(chr(34))}' in 'field list'")
        found = re.search(r"no such table: (?:\S+\.)?(\S+)", said)
        if found:
            return Problem(1146, f"Table '{base}.{found[1]}' doesn't exist")
        found = re.search(r"ambiguous column name: (\S+)", said)
        if found:
            return Problem(1052, f"Column '{found[1].split('.')[-1]}' in field list is ambiguous")
        found = re.search(r"no such function: (\S+)", said)
        if found:
            return Problem(1305, f"FUNCTION {base}.{found[1]} does not exist")
        found = re.search(r"UNIQUE constraint failed: (\S+?)\.(\S+?)(?:,|$)", said)
        if found:
            return Problem(1062, f"Duplicate entry '{self._twice(statement, found[2])}' for key '{found[1]}.{found[2]}'")
        found = re.search(r"NOT NULL constraint failed: \S+\.(\S+)", said)
        if found:
            return Problem(1048, f"Column '{found[1]}' cannot be null")
        if "FOREIGN KEY constraint failed" in said:
            pointed = statement.verb in ("DELETE", "DROP")
            if statement.verb == "UPDATE":
                named = sql.targets(statement)[0]
                own = {one["name"].lower() for one in self._columns(self._base(named.database or base), named.name) if one["points"]}
                pointed = not own & sql.is_set(statement)
            return Problem(1451, "Cannot delete or update a parent row: a foreign key constraint fails") if pointed else Problem(1452, "Cannot add or update a child row: a foreign key constraint fails")
        if re.search(r"\d+ values? for \d+ columns?|has \d+ columns? but \d+ values? were supplied|all VALUES must have the same number", said):
            return Problem(1136, "Column count doesn't match value count at row 1")
        found = re.search(r"(?:table|view) [`\"]?([^`\"\s]+)[`\"]? already exists", said)
        if found:
            return Problem(1050, f"Table '{found[1]}' already exists")
        if "misuse of aggregate" in said:
            return Problem(1111, "Invalid use of group function")
        found = re.search(r"duplicate column name: (\S+)", said)
        if found:
            return Problem(1060, f"Duplicate column name '{found[1]}'")
        if "incomplete input" in said:
            return Problem(1064, f"You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '' at line {statement.text.count(chr(10)) + 1}")
        found = re.search(r'near "(.*?)": syntax error', said, re.S)
        if found or "unrecognized token" in said:
            at = self._breaks(statement, found[1] if found else None)
            rest = statement.text[at:at + 80]
            return Problem(1064, f"You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '{rest}' at line {statement.text.count(chr(10), 0, at) + 1}")
        return Problem(0, f"The demo cannot do this: {said}")

    def _breaks(self, statement, word):
        """The place where SQLite stopped to understand: the first beginning of the query that is already wrong."""
        for one in statement.tokens:
            if word is not None and one.text.lower() != word.lower():
                continue
            piece = sql.Statement(statement.text[:one.end], 0, sql.tokens(statement.text[:one.end]), statement.verb, statement.at)
            try:
                self.at.execute("EXPLAIN " + self._translate(piece))
            except sqlite3.Error as error:
                if "syntax error" in str(error) or "unrecognized" in str(error):
                    return one.start
            except Problem:
                pass
        return statement.tokens[-1].start if statement.tokens else 0

    @staticmethod
    def _twice(statement, column):
        """The value that is there already, when the query says it plainly."""
        words = [one.up for one in statement.tokens]
        if words.count("VALUES") != 1:
            return ""
        at = words.index("VALUES")
        named = [one.named() for one in statement.tokens[:at]]
        place = 0
        if "(" in words[:at]:
            inside = [one for one in named[words.index("(") + 1:] if one]
            place = inside.index(column) if column in inside else -1
        values = [one.text.strip("'\"") for one in statement.tokens[at + 1:] if one.kind in ("string", "number")]
        return values[place] if words[at + 1:].count("(") == 1 and 0 <= place < len(values) else ""


def _single(text):
    """'It\\'s' and "Mars" as SQLite writes them."""
    if len(text) < 2 or text[-1] != text[0]:
        return text
    inside = text[1:-1].replace(text[0] * 2, text[0])
    inside = re.sub(r"\\(.)", lambda one: {"n": "\n", "t": "\t", "0": "\0", "r": "\r", "%": "\\%", "_": "\\_"}.get(one[1], one[1]), inside, flags=re.S)
    return "'" + inside.replace("'", "''") + "'"


def _plain(value):
    return str(value) if not isinstance(value, float) or not value.is_integer() else str(int(value))


def _store(value):
    """A value the way SQLite keeps it."""
    if isinstance(value, datetime.datetime):
        return value.isoformat(" ")
    return value.isoformat() if isinstance(value, datetime.date) else str(value) if isinstance(value, Decimal) else value
