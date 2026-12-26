"""Says in plain words what a message of MySQL means, and where in the query it points to."""
import difflib
import re

from . import sql


class Problem(Exception):
    """An error as the server puts it."""

    def __init__(self, number, message, state=""):
        super().__init__(message)
        self.number, self.message, self.state = number, message, state


def _find(pattern, text):
    found = re.search(pattern, text, re.S)
    return found.groups() if found else None


def _near(name, known, close=0.6):
    close = difflib.get_close_matches(name.lower(), [one.lower() for one in known], 1, close)
    return next((one for one in known if close and one.lower() == close[0]), None)


def _place(statement, *names):
    """The first place in the query where this name stands."""
    for name in names:
        plain = name.split(".")[-1].strip("`").lower()
        for one in sql.tokens(statement):
            if (one.named() or "").lower() == plain or one.kind == "string" and one.text.strip("'\"").lower() == plain or one.kind == "number" and one.text == plain:
                return [one.start, one.end]
    return None


def _whole(statement, place):
    """The same place, and the name of the database before it."""
    before = place and re.search(r"(?:`[^`]*`|[\w$]+)\s*\.\s*$", statement[:place[0]])
    return [before.start(), place[1]] if before else place


def written(name):
    """A name as it can stand in a query."""
    return name if re.fullmatch(r"[A-Za-z_$][\w$]*", name) and name.upper() not in WORDS else "`" + name.replace("`", "``") + "`"


def _syntax(message, statement):
    got = _find(r"near '(.*)' at line (\d+)", message)
    if not got:
        return None, ""
    near, line = got[0], int(got[1])
    if not near:
        return [len(statement.rstrip()), len(statement.rstrip())], ""
    lines = statement.split("\n")
    begin = sum(len(one) + 1 for one in lines[: line - 1])
    at = statement.find(near, begin)
    if at < 0:
        at = statement.find(near)
    if at < 0:
        first = near.split("\n")[0][:20]
        at = statement.find(first)
        if at < 0:
            return None, ""
    word = next((one for one in sql.tokens(statement) if one.end > at), None)
    return ([word.start, word.end] if word else [at, at + 1]), word.text if word else ""


STARTS = ["SELECT", "INSERT", "UPDATE", "DELETE", "SHOW", "DESCRIBE", "CREATE", "DROP", "ALTER", "USE", "TRUNCATE", "REPLACE", "EXPLAIN", "WITH"]
WORDS = STARTS + ["FROM", "WHERE", "GROUP", "ORDER", "HAVING", "LIMIT", "VALUES", "INTO", "JOIN", "TABLE", "DATABASE", "DATABASES", "TABLES", "SET"]


def explain(problem, statement="", tables=(), columns=(), databases=(), host="", port="", user="", elsewhere=()):
    """{title, help, original, at, fix}. `at` is a place in the query, when the message gives one, and
    `fix` what probably should stand there. `elsewhere` are databases that do have the missing table."""
    number, text = problem.number, problem.message
    title, help, at, fix = "The server did not accept this query.", "", None, ""
    got = None

    if number in (2002, 2003, 2005, 11001, 10061, 10060):
        title = f"Nothing answers at {host}:{port}." if number != 2005 else f"There is no computer called {host}."
        help = "Is the MySQL server running, and are host and port right? A local server usually is at localhost, port 3306."
    elif number in (1045, 1698, 1044) and not statement:
        title = f"The server does not let {user or 'this user'} in."
        help = "Please check the user and the password. They are the ones of the MySQL server, not of Windows."
    elif number in (2006, 2013, 2055):
        title = "The connection to the server is lost."
        help = "It may have been closed after a long pause. Running the query again connects anew."
    elif number == 1040:
        title, help = "The server has no free connection.", "Too many programs are connected to it at the moment. Trying again in a while usually helps."
    elif number in (1044, 1142, 1143, 1227, 1370):
        title, help = "This user is not allowed to do that.", "Somebody who looks after the server can give the right to it."
    elif number == 1046:
        title, help = "No database is chosen yet.", "Choose one on the left, or write it before the table, as in school.students."
    elif number == 1049:
        got = _find(r"'([^']*)'", text)
        name = got[0] if got else ""
        title, at = f"There is no database called {name}.", _place(statement, name)
        near = _near(name, databases)
        help, fix = (f"Did you mean {near}?", written(near)) if near else ("SHOW DATABASES lists the ones there are.", "")
    elif number in (1146, 1051):
        got = _find(r"'([^']*)'", text)
        base, _, name = (got[0] if got else "").rpartition(".")
        title, at = f"There is no table called {name}{f' in {base}' if base and elsewhere else ''}.", _place(statement, name)
        near = _near(name, tables)
        if elsewhere:
            help = f"There is one in {' and one in '.join(elsewhere)}."
            if len(elsewhere) == 1:
                at, fix = _whole(statement, at), f"{written(elsewhere[0])}.{written(name)}"
        else:
            help, fix = (f"Did you mean {near}?", written(near)) if near else ("The tables of the database are on the left.", "")
    elif number == 1054:
        got = _find(r"'([^']*)' in '([^']*)'", text) or _find(r"'([^']*)'()", text)
        name = got[0] if got else ""
        title, at = f"There is no column called {name.split('.')[-1]}.", _place(statement, name)
        near = _near(name.split(".")[-1], columns)
        help, fix = (f"Did you mean {near}?", written(near)) if near else ("Text has to stand between quotes, as in 'Mars'.", "")
    elif number == 1052:
        got = _find(r"'([^']*)'", text)
        name = got[0] if got else ""
        title, at = f"More than one table has a column called {name}.", _place(statement, name)
        help = f"Write the table before it, as in students.{name}."
    elif number in (1064, 1149):
        at, word = _syntax(text, statement)
        known = _near(word, WORDS, 0.72) if word.isalpha() else None
        if at and at[0] >= len(statement.rstrip()):
            title, help = "The query ends too early.", "Something is still missing at the end."
        elif known and known != word.upper():
            title, help, fix = f"The server does not understand {word}.", f"Did you mean {known}?", known
        else:
            title, help = f"The server does not understand the query{f' from {word} on' if word else ''}.", "Often a comma, a bracket, a quote or a word just before this place is missing."
    elif number == 1062:
        got = _find(r"Duplicate entry '(.*)' for key '([^']*)'", text)
        title = f"There already is a row with {got[0]} in it." if got and got[0] else "There already is a row like that."
        key = got[1].split(".")[-1] if got else ""
        help = "Its primary key allows every value only once." if key == "PRIMARY" else f"{key} allows every value only once." if key else "A key allows every value only once."
        at = _place(statement, got[0]) if got and got[0] else None
    elif number in (1451, 1217):
        title, help = "Other rows still point to this one.", "Rows in another table refer to it, so it cannot be deleted or renamed before them."
    elif number in (1452, 1216):
        title, help = "This points to a row that does not exist.", "The column refers to another table, and the value has to be there first."
    elif number in (1048, 1364):
        got = _find(r"'([^']*)'", text)
        name = got[0] if got else "This column"
        title, help, at = f"{name} must not be empty.", "Give it a value in the query.", _place(statement, name)
    elif number == 1136:
        title, help = "There are not as many values as columns.", "Every row needs one value for each of the columns that are named, in the same order."
    elif number == 1406:
        got = _find(r"column '([^']*)' at row (\d+)", text)
        title, help = f"The text is too long for {got[0] if got else 'its column'}.", "The structure of the table shows how much fits in."
    elif number == 1264:
        got = _find(r"column '([^']*)'", text)
        title, help = f"The number is too large or too small for {got[0] if got else 'its column'}.", "The structure of the table shows which kind of number it holds."
    elif number in (1265, 1366, 1292):
        got = _find(r"column '([^']*)'", text) or _find(r"column `[^`]*`\.`[^`]*`\.`([^`]*)`", text)
        title, help = f"This value does not fit {got[0] if got else 'its column'}.", "A date has to look like 2026-01-31, and a number must not hold letters."
        value = _find(r"value: '([^']*)'", text)
        at = _place(statement, value[0]) if value else None
    elif number in (1050, 1007):
        got = _find(r"'([^']*)'", text)
        title, help = f"{got[0] if got else 'It'} already exists.", "Take another name, or add IF NOT EXISTS."
        at = _place(statement, got[0]) if got else None
    elif number in (1008, 1091):
        got = _find(r"'([^']*)'", text)
        title, help = f"There is no {got[0] if got else 'such thing'} to drop.", "Is the name spelled right?"
        at = _place(statement, got[0]) if got else None
    elif number == 1060:
        got = _find(r"'([^']*)'", text)
        title, at = f"There already is a column called {got[0] if got else ''}.", _place(statement, got[0]) if got else None
    elif number in (1055, 1140):
        title, help = "A column is neither grouped nor summed up.", "Every column after SELECT has to stand in GROUP BY, or inside something like COUNT or MAX."
    elif number == 1111:
        title, help = "COUNT, SUM and the like cannot stand here.", "A condition on them belongs into HAVING instead of WHERE."
    elif number in (1305, 1630):
        got = _find(r"FUNCTION (?:\S+\.)?(\S+)", text)
        title, at = f"There is no function called {got[0] if got else 'this'}.", _place(statement, got[0]) if got else None
        help = "Is it spelled right, and is there no space before its bracket?"
    elif number == 1248:
        title, help = "A query in brackets needs a name here.", "Write one behind it, as in (SELECT …) AS small."
    elif number in (1205, 1213):
        title, help = "Somebody else is working on the same rows.", "Nothing was changed. Trying again in a moment usually helps."
    elif number in (1317, 3024):
        title, help = "The query was stopped.", "It took longer than is allowed here." if number == 3024 else ""
    elif number == 3819:
        got = _find(r"'([^']*)'", text)
        title, help = "A rule of the table does not allow this value.", f"The rule is called {got[0]}." if got else ""
    elif number == 1175:
        title, help = "The server only allows this with a condition on a key.", "Its safe update mode is on. A WHERE with the key of the table is enough."
    elif number == 0:
        title = text if text.endswith(".") else f"{text}."
        text = ""
    return {"title": title, "help": help, "original": f"{number}: {text}" if number and text else text, "at": at, "fix": fix if at else ""}
