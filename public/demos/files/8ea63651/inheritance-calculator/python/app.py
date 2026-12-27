"""Inheritance Calculator. The rules are in inheritance/rules.py, the pages in ui/."""
import sys
from pathlib import Path

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from shell import App, Refused  # noqa: E402

from inheritance import Estate, amount, divide  # noqa: E402
from inheritance.words import money, told  # noqa: E402

app = App("Inheritance Calculator", __file__)
AMOUNTS = ("wealth", "zakat", "mehr", "loan", "will")


@app.call("divide")
def division(family, amounts):
    wrong, read = {}, {}
    for name in AMOUNTS:
        try:
            read[name] = amount(amounts.get(name))
        except ValueError as problem:
            wrong[name], read[name] = str(problem), 0
    estate = Estate(**{name: read[name] for name in AMOUNTS})
    try:
        result = divide(family)
    except ValueError as problem:
        raise Refused(str(problem)) from None
    answer = told(result, estate.divided)
    whole = float(estate.wealth) or 1.0
    answer["estate"] = {
        "wrong": wrong, "known": estate.wealth > 0, "divided": money(estate.divided), "enough": estate.after_debts > 0,
        "short": money(-estate.after_debts) if estate.after_debts < 0 else "",
        "willLimit": money(estate.will_limit), "willPaid": money(estate.will_paid), "willCut": estate.will > estate.will_limit and estate.after_debts > 0,
        "parts": {name: min(1.0, float(getattr(estate, name if name != "will" else "will_paid")) / whole) for name in AMOUNTS[1:]},
        **{name: money(read[name]) if read[name] else "" for name in AMOUNTS},
    }
    return answer


@app.call("report", lane="report")
def report(name):
    """Prints the sheet that is on the screen."""
    path = app.ask_save("Save as PDF", name, [("PDF", "*.pdf")])
    if path:
        app.print_pdf(path, {"preferCSSPageSize": True, "printBackground": False, "displayHeaderFooter": False, "generateTaggedPDF": True, "marginTop": 0, "marginBottom": 0, "marginLeft": 0, "marginRight": 0})
    return path


if __name__ == "__main__":
    app.run()
