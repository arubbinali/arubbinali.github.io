"""Query Visualizer. What it knows about databases is in query_visualizer/, the pages are in ui/."""
import os
import sys
import threading
from pathlib import Path

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from shell import WEB, App, Refused  # noqa: E402

app = App("Query Visualizer", __file__)
now = {"space": None}


def space():
    if now["space"] is None:
        raise Refused("There is no connection.")
    return now["space"]


@app.call("before")
def before():
    """What was typed into the connection the last time, never the password, and what is open."""
    kept = app.settings.get("connection") or {}
    return {"host": kept.get("host", "localhost"), "port": kept.get("port", 3306), "user": kept.get("user", ""), "space": now["space"].about() if now["space"] else None}


@app.call("connect", lane="connect")
def connect(job, host, port, user, password):
    if WEB:
        raise Refused("A website cannot reach a MySQL server. The app for Windows can.")
    from query_visualizer.errors import Problem, explain
    from query_visualizer.server import Server
    from query_visualizer.workspace import Workspace

    host = str(host).strip() or "localhost"
    try:
        port = int(str(port).strip() or 3306)
        if not 0 < port < 65536:
            raise ValueError
    except ValueError:
        raise Refused("The port has to be a number between 1 and 65535.", field="port") from None
    try:
        link = Server(host, port, str(user).strip(), password)
    except Problem as problem:
        said = explain(problem, "", host=host, port=port, user=str(user).strip())
        raise Refused(said["title"], help=said["help"], original=said["original"], field="user password" if problem.number in (1045, 1698) else "host") from None
    job.check()
    leave()
    now["space"] = Workspace(link)
    app.settings.put(connection={"host": host, "port": port, "user": str(user).strip()})
    return now["space"].about()


@app.call("demo", lane="connect")
def demo():
    from query_visualizer.demo import Demo
    from query_visualizer.workspace import Workspace

    leave()
    now["space"] = Workspace(Demo())
    return now["space"].about()


def leave():
    """Lets go of the connection. A query that still runs on it is stopped, and nobody waits for that."""
    was, now["space"] = now["space"], None
    if was and WEB:
        was.link.close()
    elif was:
        going = threading.Thread(target=was.link.close, daemon=True)
        going.start()
        return going
    return None


app.closing.append(lambda: (going := leave()) and going.join(0.7))


def told(problem, statement=""):
    said = space().explain(problem, statement)
    return Refused(said["title"], help=said["help"], original=said["original"])


@app.call("databases")
def databases():
    from query_visualizer.errors import Problem

    try:
        return space().about()
    except Problem as problem:
        raise told(problem) from None


@app.call("schema")
def schema(database):
    from query_visualizer.errors import Problem

    try:
        return space().link.schema(database)
    except Problem as problem:
        raise told(problem) from None


@app.call("run", lane="run")
def run(job, text, database=None, sure=False):
    from query_visualizer.errors import Problem

    try:
        answer = space().run(text, database, sure, job)
    except Problem as problem:
        raise told(problem) from None
    # The first rows travel with the answer, so that there is something to see at once.
    if answer.get("result"):
        answer["first"] = rows(answer["result"]["id"], 0, 120)
    if answer.get("changes"):
        answer["firsts"] = [rows(one["id"], 0, 120) for one in answer["changes"]]
    return answer


def result(number):
    found = space().results.get(number)
    if found is None:
        raise Refused("This result is no longer kept. Please run the query again.")
    return found


@app.call("rows")
def rows(result_id, first, count):
    one, count = result(result_id), min(count, 1000)
    return {"rows": one.part(first, count), "places": one.places(first, count) if hasattr(one, "places") else None}


@app.call("arrange", lane="arrange")
def arrange(job, result_id, sort=None, find=""):
    return result(result_id).arrange(sort, find, job.check)


@app.call("cell")
def cell(result_id, row, column):
    return result(result_id).cell(row, column)


@app.call("text")
def text(result_id, first=0, last=None, columns=None, names=True):
    return result(result_id).text(first, last, columns, names)


@app.call("export")
def export(result_id, name="result"):
    from shell.store import write
    import io

    one = result(result_id)
    path = app.ask_save("Save as CSV", f"{name or 'result'}.csv", [("CSV file", "*.csv")], app.settings.get("folder"))
    if not path:
        return None
    file = io.StringIO(newline="")
    one.csv(file)
    write(path, file.getvalue().encode("utf-8-sig"))
    app.settings.put(folder=os.path.dirname(path))
    return os.path.basename(path)


@app.call("history")
def history():
    return space().history


@app.call("clear_history")
def clear_history():
    space().history.clear()


def warm():
    """Loaded while the window opens, so that the first click is quick."""
    import query_visualizer.demo  # noqa: F401
    import query_visualizer.workspace  # noqa: F401


app.warm = warm

if __name__ == "__main__":
    app.run()
