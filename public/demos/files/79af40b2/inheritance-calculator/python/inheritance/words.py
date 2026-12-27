"""Says in plain words how a share came to be. Every sentence only repeats what rules.py did."""
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction as F

NAMES = {
    "husband": ("Husband", "Husband"), "wives": ("Wife", "Wives"), "father": ("Father", "Father"), "mother": ("Mother", "Mother"),
    "daughters": ("Daughter", "Daughters"), "sons": ("Son", "Sons"), "brothers": ("Brother", "Brothers"), "sisters": ("Sister", "Sisters"),
    "paternal_grandfather": ("Paternal grandfather", "Paternal grandfather"), "paternal_grandmother": ("Paternal grandmother", "Paternal grandmother"),
    "maternal_grandmother": ("Maternal grandmother", "Maternal grandmother"), "grandsons": ("Grandson", "Grandsons"), "granddaughters": ("Granddaughter", "Granddaughters"),
}
HIS = {"husband", "father", "sons", "brothers", "paternal_grandfather", "grandsons"}


def name(who, count=1):
    return NAMES[who][count != 1]


def part(fraction):
    return str(fraction)


def money(value):
    """12875 -> 12,875.00"""
    return f"{(Decimal(value.numerator) / Decimal(value.denominator)).quantize(Decimal('0.01'), ROUND_HALF_UP):,}"


def percent(value):
    text = f"{(Decimal(value.numerator) * 100 / Decimal(value.denominator)).quantize(Decimal('0.01'), ROUND_HALF_UP)}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def _the(one):
    word = name(one.who, one.count).lower()
    return f"the {word}"


def _together(one):
    return " together, in equal parts" if one.count > 1 else ""


def sentence(reason, one, division):
    the, many, his = _the(one), one.count > 1, "he" if one.who in HIS else "she"
    first, rest, share = part(one.first), part(one.rest), part(one.share)
    receives, takes = ("receive", "take") if many else ("receives", "takes")
    people = division.shares
    spouse = "husband" if "husband" in people else "wife"
    pair = {"sons": ("sons", "daughters", "son", "daughter"), "grandsons": ("grandsons", "granddaughters", "grandson", "granddaughter"), "brothers": ("brothers", "sisters", "brother", "sister")}
    couple = next((pair[men] for men in pair if one.who in pair[men][:2]), None)

    if reason == "children":
        return f"There is a son or a daughter, so {the} {receives} {first}{_together(one)}."
    if reason == "no children":
        if one.who in ("husband", "wives"):
            return f"There is no son and no daughter, so {the} {receives} {first}{_together(one)}."
        if one.who == "paternal_grandfather":
            return f"The father is no longer alive, and there is no son and no daughter. The grandfather receives {first}."
        if one.who == "mother":
            return f"There is no son and no daughter, and not more than one brother or sister. The mother receives {first}."
        return f"There is no son and no daughter, so {the} receives {first}."
    if reason in ("son", "daughter"):
        there = "There is a son" if reason == "son" else "There is a daughter and no son"
        if one.who == "paternal_grandfather":
            return f"The father is no longer alive. {there}, so the grandfather receives {first}."
        return f"{there}, so {the} receives {first}."
    if reason == "siblings":
        return f"There is no son and no daughter, but two or more brothers and sisters. So the mother receives {first}."
    if reason == "one daughter":
        return f"There is one daughter and no son. She receives {first}."
    if reason == "daughters":
        return f"There is no son, and more than one daughter. They receive {first} together, in equal parts."
    if reason == "both grandmothers":
        return "Father and mother are no longer alive, and there are two grandmothers. They share 1/6, so each receives 1/12."
    if reason == "grandmother":
        if one.who == "paternal_grandmother":
            return f"Father and mother are no longer alive, so she receives {first}."
        return f"The mother is no longer alive, so she receives {first}."
    if reason == "one daughter alive":
        return f"There is one daughter and no grandson, so {the} {receives} {first}{_together(one)}."
    if reason == "daughters alive":
        return f"There is more than one daughter and no grandson, so {the} {receives} nothing."
    if reason in ("one granddaughter", "granddaughters"):
        return f"There is no son, no daughter and no grandson, so {the} {receives} {first}{_together(one)}."

    if reason in ("sons take the rest", "grandsons take the rest"):
        return f"{the.capitalize()} {takes} everything the fixed shares leave: {rest}{', in equal parts' if many else ''}."
    if reason in ("children share the rest", "grandchildren share the rest"):
        everyone = people[couple[0]].rest + people[couple[1]].rest
        both = f"{name(couple[0], people[couple[0]].count).lower()} and {name(couple[1], people[couple[1]].count).lower()}"
        return f"The {both} share everything the fixed shares leave: {part(everyone)}. A {couple[2]} receives twice as much as a {couple[3]}."
    if reason == "siblings take the rest":
        others = [people[who] for who in ("brothers", "sisters") if who in people]
        if len(others) == 2:
            both = " and ".join(name(other.who, other.count).lower() for other in others)
            return f"There is no father, so the {both} share what the fixed shares leave: {part(others[0].rest + others[1].rest)}. A brother receives twice as much as a sister."
        return f"There is no father, so {the} {takes} what the fixed shares leave: {rest}{', in equal parts' if many else ''}."
    if reason in ("father takes the rest", "grandfather takes the rest"):
        return f"He also takes what is left over: {rest}. Together that is {share}."
    if reason == "parents share the rest":
        two = "2/3" if one.who == "father" else "1/3"
        return f"There is no son and no daughter. The {spouse} receives {part(people['husband' if 'husband' in people else 'wives'].first)} first. Father and mother share what is left, and the {one.who} takes {two} of it: {rest}."

    if reason == "raised":
        return f"A part is left over that nobody takes alone. So every share but the one of a husband or wife is raised in the same proportion, and {first} becomes {share}."
    if reason == "not raised":
        return "A part is left over. It goes to the others, and this share stays as it is."
    if reason == "reduced":
        return f"All fixed shares together are {part(division.fixed)}, more than the whole. So each is reduced in the same proportion, and {first} becomes {share}."
    if reason == "not reduced":
        return f"All fixed shares together are {part(division.fixed)}, more than the whole. These rules reduce the others, but not this one."

    if reason == "mother alive":
        return "The mother is alive, so the grandmother receives nothing."
    if reason == "father alive":
        return f"The father is alive, so {'the grandfather' if one.who == 'paternal_grandfather' else 'his mother'} receives nothing."
    if reason == "son alive":
        return f"There is a son, so {the} {receives} nothing."
    if reason == "grandsons took the rest":
        return f"What is left over goes to the {name('grandsons', people['grandsons'].count).lower()}, so {the} {receives} nothing."
    if reason == "father took the rest":
        return f"What is left over goes to the father, so {the} {receives} nothing."
    if reason == "parents took the rest":
        return f"Father and mother take everything the {spouse} leaves, so {the} {receives} nothing."
    if reason == "nothing left":
        return f"The fixed shares already take the whole, so nothing is left for {the}."
    if reason == "siblings before grandchildren":
        return f"There are two or more brothers and sisters. In these rules {the} then {receives} nothing."
    if reason == "single sibling":
        return f"There is only one brother or sister. In these rules a single one receives nothing here."
    raise KeyError(reason)


def explain(one, division):
    return [sentence(reason, one, division) for reason in one.why]


def notes(division):
    """What has to be said about the division as a whole."""
    if division.case == "nobody":
        return []
    total = division.total
    if total < 1:
        return [f"In these rules nobody receives the remaining {part(1 - total)}. It stays undivided here, so please ask a scholar about this case."]
    if total > 1:
        if division.changed == "reduced":
            one = division.shares["granddaughters"]
            why = f"The fixed shares are more than the whole, and these rules reduce all of them except the one of {_the(one)}."
        else:
            men = name("grandsons", division.shares["grandsons"].count).lower()
            other = "father" if "father" in division.shares else "grandfather"
            why = f"These rules give what is left over twice: to the {men} and to the {other}."
        return [f"{why} Together the shares are {part(total)} of the estate, which is more than there is. Please ask a scholar about this case."]
    return []


def told(division, divided):
    """Everything a page needs, as plain data."""
    def pair(value):
        return [value.numerator, value.denominator]
    people = []
    for one in division.shares.values():
        people.append({
            "who": one.who, "name": name(one.who, one.count), "single": name(one.who), "count": one.count,
            "share": pair(one.share), "first": pair(one.first), "each": pair(one.each), "changed": one.changed,
            "percent": percent(one.share), "eachPercent": percent(one.each), "amount": money(one.share * divided), "eachAmount": money(one.each * divided),
            "firstAmount": money(one.first * divided), "why": explain(one, division),
        })
    total = division.total
    return {"people": people, "case": division.case, "changed": division.changed, "fixed": pair(division.fixed), "total": pair(total),
            "left": pair(max(F(0), 1 - total)), "leftAmount": money(max(F(0), 1 - total) * divided), "leftPercent": percent(max(F(0), 1 - total)),
            "over": pair(max(F(0), total - 1)), "totalAmount": money(total * divided), "totalPercent": percent(total), "notes": notes(division)}
