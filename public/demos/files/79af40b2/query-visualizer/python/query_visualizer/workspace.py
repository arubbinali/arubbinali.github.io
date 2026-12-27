"""One connection and everything that happens on it: running queries, their results and history."""
import time

from . import changes, sql
from .errors import Problem, explain
from .results import MOST, Changes, Result


class Workspace:
    def __init__(self, link):
        self.link = link
        self.results = {}
        self.history = []
        self.last = None

    # What there is

    def about(self):
        return {"label": self.link.label, "demo": self.link.demo, "version": self.link.version, "databases": self.link.databases(), "database": self.link.database}

    def explain(self, problem, statement=""):
        """The words for a problem, with names that come close to the one that is not there."""
        tables, columns, databases, elsewhere = [], [], [], []
        try:
            if problem.number in (1146, 1051, 1054, 1049):
                databases = self.link.databases()
                if self.link.database:
                    for table in self.link.schema(self.link.database)["tables"]:
                        tables.append(table["name"])
                        columns += [one["name"] for one in table["columns"]]
            if problem.number in (1146, 1051):
                base, _, name = problem.message.partition("'")[2].partition("'")[0].rpartition(".")
                elsewhere = [one for one in self.link.elsewhere(name) if one.lower() != base.lower()][:3]
        except Problem:
            pass
        return explain(problem, statement, tables, columns, databases, getattr(self.link, "host", ""), getattr(self.link, "port", ""), getattr(self.link, "user", ""), elsewhere)

    # Asking first

    def risky(self, statement):
        """What would be lost by this query, in words. None when there is nothing to ask."""
        found = sql.danger(statement)
        if not found:
            return None
        what, named = found
        database = self.link.database

        def size(ref):
            try:
                about = self.link.about(ref.database or database or "", ref.name)
            except Problem:
                about = None
            if not about:
                return None
            if about["view"]:
                return -1
            return about["rows"] if self.link.demo else self._count(ref.database or database, ref.name, about["rows"])

        def rows(many):
            return "1 row" if many == 1 else f"{many:,} rows"

        if what in ("update", "delete"):
            if not named:
                return None
            one, many = named[0], size(named[0])
            if many is None or many == 0:
                return None
            name = ", ".join(ref.name for ref in named)
            every = f"all {rows(many)}" if many > 1 else "the only row"
            if many < 0:
                every = "every row"
            if what == "delete":
                return {"title": f"Delete {every} of {name}?", "text": ["There is no WHERE in this query, so nothing is left out."], "yes": "Delete all rows"}
            columns = sorted(sql.is_set(statement))
            return {"title": f"Change {every} of {name}?", "text": [f"There is no WHERE in this query, so {' and '.join(columns) if len(columns) < 3 else 'everything after SET'} gets a new value in every row."], "yes": "Change all rows"}
        if what == "truncate":
            many = size(named[0]) if named else None
            if many is None:
                return None
            return {"title": f"Empty {named[0].name}?", "text": [f"TRUNCATE takes out all of its {rows(many)} at once. That cannot be undone." if many > 0 else "TRUNCATE empties the table at once. That cannot be undone."], "yes": "Empty the table"}
        if what == "drop table":
            there = [(ref, size(ref)) for ref in named]
            there = [(ref, many) for ref, many in there if many is not None]
            if not there:
                return None
            text = [f"{ref.name} goes with its columns and {rows(many)}." if many >= 0 else f"{ref.name} is a view and goes." for ref, many in there]
            pointed = self._pointed(there)
            return {"title": f"Drop {' and '.join(ref.name for ref, _ in there)}?", "text": [" ".join(text) + " That cannot be undone.", *pointed], "yes": "Drop the table" if len(there) == 1 else "Drop the tables"}
        if what == "drop database":
            name = next((one for one in self.link.databases() if one.lower() == named[0].name.lower()), None)
            if not name:
                return None
            tables = self.link.schema(name)["tables"]
            inside = ", ".join(one["name"] for one in tables[:6]) + (f" and {len(tables) - 6} more" if len(tables) > 6 else "")
            return {"title": f"Drop the database {name}?", "text": [f"It holds {len(tables)} {'table' if len(tables) == 1 else 'tables'}: {inside}. All of it goes, and that cannot be undone." if tables else "It is empty. That cannot be undone."], "yes": "Drop the database"}
        if what == "drop column":
            many = size(named[0])
            if many is None:
                return None
            columns = " and ".join(one.name for one in named[1:])
            return {"title": f"Drop {columns} from {named[0].name}?", "text": [f"What stands there in {rows(many)} goes with it, and that cannot be undone." if many > 0 else "That cannot be undone."], "yes": "Drop it"}
        return {"title": f"Drop the {named[0].name[:60].lower() if named[0].name else 'object'}?", "text": ["That cannot be undone."], "yes": "Drop it"}

    def _count(self, database, name, about):
        """The exact number, unless the table is so large that counting would take long."""
        if about > 2_000_000:
            return about
        try:
            quoted = ".".join("`" + one.replace("`", "``") + "`" for one in (database, name))
            return self.link._ask(f"SELECT COUNT(*) FROM {quoted}")[0][0]
        except Problem:
            return about

    def _pointed(self, there):
        gone = {ref.name.lower() for ref, _ in there}
        try:
            links = self.link.schema(there[0][0].database or self.link.database)["links"]
        except Problem:
            return []
        others = sorted({one["table"] for one in links if one["to"].lower() in gone and one["table"].lower() not in gone})
        return [f"Other tables point to it: {', '.join(others)}. The server may refuse because of that."] if others else []

    # Running

    def run(self, text, database=None, sure=False, job=None):
        found = sql.statements(text)
        if not found:
            return {"nothing": True}
        with self.link.lock:  # the connection is not closed before this is over
            return self._run(found, database, sure, job)

    def _run(self, found, database, sure, job):
        if database is not None:
            self.link.database = database or None
        if not sure:
            for one in found:
                question = self.risky(one)
                if question:
                    return {"ask": question, "query": one.text}
        done = []
        for one in found:
            if job:
                job.check()
            step = self._one(one, job)
            done.append(step)
            if "error" in step:
                break
        last = done[-1]
        # A result is worth more to look at than a USE behind it.
        shown = last if "error" in last else next((one for one in reversed(done) if one.get("result") or one.get("changes")), last)
        shown["steps"] = len(done)
        shown["waiting"] = len(found) - len(done)
        shown["database"] = self.link.database
        shown["shape"] = any(one["shape"] for one in done)
        shown["open"] = bool(self.link.open)
        self.last = shown
        return shown

    def _one(self, statement, job):
        answer = {"query": statement.text, "verb": statement.verb, "kind": statement.kind, "shape": statement.kind == "shape", "start": statement.start}
        taken = {}

        def take(names, rows):
            """Fetches in portions, so that a query can be stopped in the middle."""
            all_rows, more = [], False
            while True:
                if job:
                    job.check()
                part = rows[len(all_rows):len(all_rows) + 5000] if isinstance(rows, list) else rows.fetchmany(5000)
                if not part:
                    break
                all_rows += part
                if len(all_rows) >= MOST:
                    more = len(all_rows) > MOST or bool(not isinstance(rows, list) and rows.fetchone())
                    del all_rows[MOST:]
                    break
            plain = [one if isinstance(one, tuple) else (one, None) for one in names]
            taken["result"] = Result([one[0] for one in plain], [one[1] for one in plain], all_rows, more)

        start = time.perf_counter()
        if job:
            job.on_stop(self.link.stop)
        try:
            if hasattr(self.link, "ready"):
                self.link.ready()
            if statement.kind == "change":
                report = changes.run(self.link, statement, self.link.database, lambda: self.link.run(statement, take))
                answer.update(affected=report.affected if report.why or not report.tables else report.count() if self.link.counts_matches else report.affected, why=report.why, note=report.note)
                if self.link.counts_matches and report.tables and not report.why:
                    answer["affected"] = sum(len(one.rows) for one in report.tables if not one.along)
                answer["changes"] = [self._keep(Changes(one)).about() for one in report.tables if one.rows]
                answer["table"] = report.tables[0].table if report.tables else (sql.targets(statement) or [sql.Ref("", None, 0, 0, 0, 0)])[0].name
            else:
                answer["affected"] = self.link.run(statement, take)
                named = sql.refs(statement)
                answer["table"] = named[0].name if len({one.name.lower() for one in named}) == 1 else ""
        except Problem as problem:
            if job:
                job.check()
            answer["error"] = self.explain(problem, statement.text)
        answer["ms"] = round((time.perf_counter() - start) * 1000, 1)
        if "result" in taken and "error" not in answer:
            answer["result"] = self._keep(taken["result"]).about()
        if not statement.secret:
            self.history.append({"query": statement.text, "ok": "error" not in answer, "ms": answer["ms"], "database": self.link.database, "at": time.time(), "said": self._said(answer)})
            del self.history[:-500]
        return answer

    @staticmethod
    def _said(answer):
        def many(count, word="row"):
            return f"{count:,} {word}{'' if count == 1 else 's'}"

        if "error" in answer:
            return answer["error"]["title"]
        if "result" in answer:
            return many(answer["result"]["all"])
        if answer["kind"] == "change":
            word = {"INSERT": "added", "REPLACE": "written", "UPDATE": "changed", "DELETE": "deleted"}[answer["verb"]]
            return f"{many(answer['affected'])} {word}"
        return "Done"

    def _keep(self, result):
        """Keeps the last few results. Older ones make room."""
        self.results[result.number] = result
        for number in sorted(self.results)[:-14]:
            del self.results[number]
        return result
