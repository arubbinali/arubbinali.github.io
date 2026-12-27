"""A real MySQL server.

Two connections: one for the queries, and one that looks up what there is and can stop a query, so
that the tables on the side can still be opened while a long query runs. The password stays in this
object, for connecting anew, and goes nowhere else.
"""
import threading

from .errors import Problem

KINDS = {}  # numbers of MySQL's column types -> "number", "date", "json", "blob"


def _connector():
    import mysql.connector as connector
    from mysql.connector.constants import FieldType as T

    if not KINDS:
        for one in (T.DECIMAL, T.NEWDECIMAL, T.TINY, T.SHORT, T.LONG, T.FLOAT, T.DOUBLE, T.LONGLONG, T.INT24, T.YEAR):
            KINDS[one] = "number"
        for one in (T.DATE, T.DATETIME, T.TIMESTAMP, T.TIME, T.NEWDATE):
            KINDS[one] = "date"
        KINDS[T.JSON] = "json"
        KINDS[T.BIT] = "blob"
    return connector


def _quote(name):
    return "`" + name.replace("`", "``") + "`"


class Server:
    demo = False
    counts_matches = False

    def __init__(self, host, port, user, password):
        self.host, self.port, self.user, self._password = host, port, user, password
        self.label = f"{host}:{port}" if port != 3306 else host
        self.lock, self.aside = threading.RLock(), threading.RLock()
        self.database = None
        self.lost = self.shut = False
        self.at = self._connect()
        self.look = None
        self.version = ".".join(map(str, self.at.server_version[:2]))
        self.number = self.at.connection_id

    def _connect(self):
        if self.shut:
            raise Problem(2006, "MySQL server has gone away")
        connector = _connector()
        try:
            return connector.connect(host=self.host, port=self.port, user=self.user, password=self._password, database=self.database, connection_timeout=8, autocommit=True, use_unicode=True, charset="utf8mb4", allow_local_infile=False, get_warnings=False)
        except connector.Error as error:
            raise self._problem(error) from None
        except (OSError, UnicodeError) as error:
            raise Problem(2003, f"Can't connect to MySQL server on '{self.host}:{self.port}' ({error})") from None

    @staticmethod
    def _problem(error):
        return Problem(error.errno if error.errno and error.errno > 0 else 2003, error.msg or str(error), getattr(error, "sqlstate", "") or "")

    def _alive(self):
        """Connects anew when the server has hung up in the meantime."""
        if self.lost or not self.at.is_connected():
            self.at = self._connect()
            self.number, self.lost = self.at.connection_id, False

    def _ask(self, text, given=()):
        """A question on the side: what is there?"""
        connector = _connector()
        with self.aside:
            for again in (False, True):
                try:
                    if self.look is None:
                        self.look = self._connect()
                    cursor = self.look.cursor()
                    cursor.execute(text, given)
                    rows = cursor.fetchall()
                    cursor.close()
                    return [tuple(one.decode("utf-8", "replace") if isinstance(one, (bytes, bytearray)) else one for one in row) for row in rows]
                except connector.Error as error:
                    if again or error.errno not in (2006, 2013, 2055, -1):
                        raise self._problem(error) from None
                    self.look = None

    # What there is

    def databases(self):
        system = {"information_schema", "performance_schema", "mysql", "sys"}
        names = [row[0] for row in self._ask("SHOW DATABASES")]
        return [one for one in names if one not in system] + [one for one in names if one in system]

    def elsewhere(self, table):
        """The databases that have a table of this name."""
        return [row[0] for row in self._ask("SELECT TABLE_SCHEMA FROM information_schema.TABLES WHERE TABLE_NAME = %s ORDER BY TABLE_SCHEMA", (table,))]

    def schema(self, name):
        if name not in self.databases():
            raise Problem(1049, f"Unknown database '{name}'")
        tables = {row[0]: {"name": row[0], "view": row[1] != "BASE TABLE", "rows": row[2], "columns": []} for row in self._ask("SELECT TABLE_NAME, TABLE_TYPE, TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = %s ORDER BY TABLE_NAME", (name,))}
        links = self._links("k.TABLE_SCHEMA = %s", (name,))
        points = {(one["table"], one["column"]) for one in links}
        for table, *column in self._ask("SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, COLUMN_KEY, IS_NULLABLE, COLUMN_DEFAULT, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = %s ORDER BY TABLE_NAME, ORDINAL_POSITION", (name,)):
            if table in tables:
                tables[table]["columns"].append(self._column(column, (table, column[0]) in points))
        return {"tables": list(tables.values()), "links": links}

    @staticmethod
    def _column(row, points):
        name, kind, key, null, default, extra = row
        return {"name": name, "type": kind, "key": key, "null": null == "YES", "default": default, "extra": (extra or "").replace("DEFAULT_GENERATED", "").strip(), "points": points}

    def _links(self, where, given):
        rows = self._ask(f"SELECT k.TABLE_NAME, k.COLUMN_NAME, k.REFERENCED_TABLE_SCHEMA, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.UPDATE_RULE, r.DELETE_RULE, k.TABLE_SCHEMA FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND r.TABLE_NAME = k.TABLE_NAME WHERE k.REFERENCED_TABLE_NAME IS NOT NULL AND {where} ORDER BY k.TABLE_NAME, k.ORDINAL_POSITION", given)
        return [{"table": a, "column": b, "toDatabase": c, "to": d, "toColumn": e, "onUpdate": f, "onDelete": g, "database": h} for a, b, c, d, e, f, g, h in rows]

    # For changes.py

    def about(self, base, name):
        found = self._ask("SELECT TABLE_NAME, TABLE_TYPE, ENGINE, TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s", (base, name))
        if not found:
            return None
        table, kind, engine, rows = found[0]
        columns = [self._column(one, False) for one in self._ask("SELECT COLUMN_NAME, COLUMN_TYPE, COLUMN_KEY, IS_NULLABLE, COLUMN_DEFAULT, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s ORDER BY ORDINAL_POSITION", (base, name))]
        key = [row[0] for row in self._ask("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s AND INDEX_NAME = 'PRIMARY' ORDER BY SEQ_IN_INDEX", (base, name))]
        triggers = self._ask("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA = %s AND EVENT_OBJECT_TABLE = %s", (base, name))[0][0]
        return {"name": table, "view": kind != "BASE TABLE", "steady": (engine or "").lower() == "innodb", "engine": engine or "?", "triggers": bool(triggers), "columns": columns, "key": key, "rows": rows or 0}

    def follows(self, base, name, verb):
        rule = "onUpdate" if verb == "UPDATE" else "onDelete"
        return [{"database": one["database"], "table": one["table"]} for one in self._links("k.REFERENCED_TABLE_SCHEMA = %s AND k.REFERENCED_TABLE_NAME = %s", (base, name)) if one[rule] in ("CASCADE", "SET NULL", "SET DEFAULT")]

    def _rows(self, text, given=(), most=None):
        connector = _connector()
        cursor = self.at.cursor()
        try:
            cursor.execute(text, given)
            rows = cursor.fetchall() if most is None else cursor.fetchmany(most + 1)
            if most is not None and len(rows) > most:
                self._drain()
                return None
            return [tuple(bytes(one) if isinstance(one, bytearray) else frozenset(one) if isinstance(one, set) else one for one in row) for row in rows]
        except connector.Error as error:
            raise self._problem(error) from None
        finally:
            try:
                cursor.close()
            except connector.Error:
                pass

    def _drain(self):
        """Lets go of rows that nobody wants any more. There may be billions of them, so the server is
        asked to stop first. It then ends the answer with the error 1317, and all is well."""
        if self.at.unread_result:
            self.stop()
            try:
                self.at.consume_results()
            except Exception as error:
                self.lost = getattr(error, "errno", None) != 1317

    def read(self, base, name, part, most):
        limit = f" LIMIT {most + 1}" if part is None else ""
        lock = " FOR UPDATE" if part is not None else ""  # so that nobody changes these rows in between
        return self._rows(f"SELECT * FROM {_quote(base)}.{_quote(name)} {part or ''}{limit}{lock}", most=most)

    def read_keys(self, base, name, key, keys):
        found = []
        for i in range(0, len(keys), 500):
            some = keys[i:i + 500]
            test = " OR ".join("(" + " AND ".join(f"{_quote(one)} <=> %s" for one in key) + ")" for _ in some)
            found += self._rows(f"SELECT * FROM {_quote(base)}.{_quote(name)} WHERE {test}", [value for row in some for value in row])
        return found

    def begin(self):
        if self.at.in_transaction:
            return False
        self.at.start_transaction(consistent_snapshot=True)
        return True

    @property
    def open(self):
        """Whether the person has begun a transaction that is not finished."""
        return bool(self.at.in_transaction)

    def commit(self):
        self.at.commit()

    def rollback(self):
        try:
            self.at.rollback()
        except Exception:
            self.lost = True

    def stop(self):
        """Stops the query that is running, over the other connection."""
        try:
            self._ask(f"KILL QUERY {int(self.number)}")
        except Problem:
            pass

    def close(self):
        """Stops what is still running, and then hangs up."""
        if not self.lock.acquire(blocking=False):
            self.stop()
            if not self.lock.acquire(timeout=5):
                return
        self.shut = True
        with self.aside:
            for one in (self.at, self.look):
                try:
                    if one is not None:
                        one.close()
                except Exception:
                    pass
            self.look = None
        self.lock.release()

    # Running

    def ready(self):
        """Called before a query of the person: is the connection still there, and at the right database?"""
        connector = _connector()
        try:
            self._alive()
            if self.database and self.at.database != self.database:
                self.at.database = self.database
        except connector.Error as error:
            raise self._problem(error) from None

    def run(self, statement, take):
        connector = _connector()
        with self.lock:
            cursor = self.at.cursor()
            try:
                cursor.execute(statement.text)
                if cursor.description:
                    take([(one[0], KINDS.get(one[1], "text")) for one in cursor.description], cursor)
                    self._drain()
                    return 0
                many = cursor.rowcount
                if statement.verb == "USE":
                    self.database = self.at.database
                return max(0, many or 0)
            except connector.Error as error:
                if error.errno in (2006, 2013, 2055):
                    self.lost = True
                raise self._problem(error) from None
            finally:
                try:
                    cursor.close()
                except Exception:
                    self.lost = True
