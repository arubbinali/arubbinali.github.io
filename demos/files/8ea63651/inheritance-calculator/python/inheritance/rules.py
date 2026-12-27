"""The rules of Inheritance.py, with exact fractions.

Nothing here was changed, added or corrected. Where the original leaves a part of the estate without
an heir, or gives away more than there is, this does the same, and `Division.total` says so. The
places that look inconsistent are listed in the README, for Arub to decide.

    divide({"wives": 1, "daughters": 2, "sons": 1}).shares["wives"].share  ->  Fraction(1, 8)
"""
from dataclasses import dataclass, field
from fractions import Fraction as F

# In the order in which the original asks for them, with the most it accepts. None: any number.
LIMITS = {
    "husband": 1, "wives": 4, "father": 1, "mother": 1, "daughters": None, "sons": None, "brothers": None, "sisters": None,
    "paternal_grandfather": 1, "paternal_grandmother": 1, "maternal_grandmother": 1, "grandsons": None, "granddaughters": None,
}
PEOPLE = tuple(LIMITS)


@dataclass
class Share:
    """What a relative receives, or all of a group together, as a part of what is divided."""
    who: str
    count: int
    first: F = F(0)        # the fixed share, before anything is added to it or taken from it
    rest: F = F(0)         # what is left over after the fixed shares
    share: F = F(0)        # in the end
    changed: str = ""      # "raised" or "reduced", when the fixed shares did not fill the whole
    why: list = field(default_factory=list)   # reasons, see words.py

    @property
    def each(self):
        return self.share / self.count


@dataclass
class Division:
    shares: dict                 # who -> Share, for everyone who is there
    case: str                    # which part of the rules it was
    fixed: F = F(0)              # all fixed shares together
    changed: str = ""            # "raised" or "reduced"
    notes: list = field(default_factory=list)

    @property
    def total(self):
        return sum((one.share for one in self.shares.values()), F(0))


def check(family):
    """Whole numbers within the limits of the original, and not a husband and a wife."""
    unknown = set(family) - set(PEOPLE)
    if unknown:
        raise ValueError(f"Unknown relative: {sorted(unknown)[0]}")
    counts = {who: family.get(who, 0) or 0 for who in PEOPLE}
    for who, number in counts.items():
        most = LIMITS[who]
        if isinstance(number, bool) or not isinstance(number, int) or number < 0 or (most is not None and number > most):
            raise ValueError(f"{who}: {number!r} is not possible")
    if counts["husband"] and counts["wives"]:
        raise ValueError("A husband and a wife cannot both be left behind")
    return counts


def divide(family):
    n = check(family)
    shares = {who: Share(who, number) for who, number in n.items() if number}
    if not shares:
        return Division({}, "nobody")

    def fix(who, part, why):
        if who in shares:
            shares[who].first = shares[who].share = part
            shares[who].why.append(why)

    def nothing(who, why):
        if who in shares:
            shares[who].why.append(why)

    def leftover(who, part, why):
        if who in shares:
            shares[who].rest += part
            shares[who].share += part
            shares[who].why.append(why)

    def two_to_one(men, women, part, why):
        """A man receives twice as much as a woman."""
        parts = 2 * n[men] + n[women]
        leftover(men, part * 2 * n[men] / parts, why)
        leftover(women, part * n[women] / parts, why)

    def change(everyone, by, name):
        for who in everyone:
            one = shares.get(who)
            if one and one.share:
                one.share *= by
                one.changed = name
                one.why.append(name)

    def spouse(husband, wives, why):
        fix("husband", husband, why)
        fix("wives", wives, why)

    def grandmothers():
        if n["mother"]:
            nothing("paternal_grandmother", "mother alive")
            nothing("maternal_grandmother", "mother alive")
            return
        both = n["paternal_grandmother"] and n["maternal_grandmother"] and not n["father"]
        if n["father"]:
            nothing("paternal_grandmother", "father alive")
        else:
            fix("paternal_grandmother", F(1, 12) if both else F(1, 6), "both grandmothers" if both else "grandmother")
        fix("maternal_grandmother", F(1, 12) if both else F(1, 6), "both grandmothers" if both else "grandmother")

    def fixed():
        return sum((one.first for one in shares.values()), F(0))

    siblings = n["brothers"] + n["sisters"]

    # 1. There is a son: the fixed shares first, and sons and daughters take what is left.
    if n["sons"]:
        spouse(F(1, 4), F(1, 8), "children")
        fix("father", F(1, 6), "son")
        if n["father"]:
            nothing("paternal_grandfather", "father alive")
        else:
            fix("paternal_grandfather", F(1, 6), "son")
        fix("mother", F(1, 6), "son")
        grandmothers()
        result = Division(shares, "sons", fixed())
        two_to_one("sons", "daughters", 1 - result.fixed, "children share the rest" if n["daughters"] else "sons take the rest")
        for who in ("brothers", "sisters", "grandsons", "granddaughters"):
            nothing(who, "son alive")
        return result

    # 2. There is a daughter and no son.
    if n["daughters"]:
        spouse(F(1, 4), F(1, 8), "children")
        fix("daughters", F(1, 2) if n["daughters"] == 1 else F(2, 3), "one daughter" if n["daughters"] == 1 else "daughters")
        fix("father", F(1, 6), "daughter")
        if n["father"]:
            nothing("paternal_grandfather", "father alive")
        else:
            fix("paternal_grandfather", F(1, 6), "daughter")
        fix("mother", F(1, 6), "daughter")
        grandmothers()
        if not n["grandsons"]:
            if n["daughters"] == 1:
                fix("granddaughters", F(1, 6), "one daughter alive")
            else:
                nothing("granddaughters", "daughters alive")
        result = Division(shares, "daughters", fixed())
        rest = 1 - result.fixed
        if rest > 0:
            if n["grandsons"]:
                two_to_one("grandsons", "granddaughters", rest, "grandchildren share the rest" if n["granddaughters"] else "grandsons take the rest")
                for who in ("brothers", "sisters"):
                    nothing(who, "grandsons took the rest")
            elif n["father"]:
                leftover("father", rest, "father takes the rest")
                for who in ("brothers", "sisters"):
                    nothing(who, "father took the rest")
            elif siblings:
                two_to_one("brothers", "sisters", rest, "siblings take the rest")
            else:
                spouses = sum((shares[who].first for who in ("husband", "wives") if who in shares), F(0))
                change([who for who in shares if who not in ("husband", "wives")], 1 + rest / (result.fixed - spouses), "raised")
                result.changed = "raised"
                for who in ("husband", "wives"):
                    nothing(who, "not raised")
        else:
            for who in ("grandsons", "brothers", "sisters") + (("granddaughters",) if n["grandsons"] else ()):
                nothing(who, "nothing left")
            if rest < 0:
                change(list(shares), 1 / result.fixed, "reduced")
                result.changed = "reduced"
        return result

    # 3. No son and no daughter, with two or more brothers and sisters.
    if siblings >= 2:
        spouse(F(1, 2), F(1, 4), "no children")
        fix("father", F(1, 3), "no children")
        if n["father"]:
            nothing("paternal_grandfather", "father alive")
        else:
            fix("paternal_grandfather", F(1, 6), "no children")
        fix("mother", F(1, 6), "siblings")
        grandmothers()
        result = Division(shares, "siblings", fixed())
        rest = 1 - result.fixed
        if rest > 0 and n["father"]:
            leftover("father", rest, "father takes the rest")
        elif rest > 0:
            two_to_one("brothers", "sisters", rest, "siblings take the rest")
        if n["father"]:
            for who in ("brothers", "sisters"):
                nothing(who, "father took the rest" if rest > 0 else "nothing left")
        for who in ("grandsons", "granddaughters"):
            nothing(who, "siblings before grandchildren")
        return result

    # 4. Both parents and a husband or one wife, and no children.
    if n["father"] and n["mother"] and n["husband"] + n["wives"] == 1:
        spouse(F(1, 2), F(1, 4), "no children")
        rest = 1 - fixed()
        result = Division(shares, "parents", fixed())
        leftover("father", rest * F(2, 3), "parents share the rest")
        leftover("mother", rest * F(1, 3), "parents share the rest")
        nothing("paternal_grandfather", "father alive")
        for who in ("paternal_grandmother", "maternal_grandmother"):
            nothing(who, "mother alive")
        for who in ("brothers", "sisters", "grandsons", "granddaughters"):
            nothing(who, "parents took the rest")
        return result

    # 5. Everyone else without children.
    spouse(F(1, 2), F(1, 4), "no children")
    fix("father", F(1, 3), "no children")
    if n["father"]:
        nothing("paternal_grandfather", "father alive")
    else:
        fix("paternal_grandfather", F(1, 6), "no children")
    fix("mother", F(1, 3), "no children")
    grandmothers()
    if not n["grandsons"]:
        fix("granddaughters", F(1, 2) if n["granddaughters"] == 1 else F(2, 3), "one granddaughter" if n["granddaughters"] == 1 else "granddaughters")
    result = Division(shares, "others", fixed())
    rest = 1 - result.fixed
    if rest > 0:
        if n["grandsons"]:
            two_to_one("grandsons", "granddaughters", rest, "grandchildren share the rest" if n["granddaughters"] else "grandsons take the rest")
        # The original asks this on its own, after the grandsons. So the rest can be given twice.
        if n["father"]:
            leftover("father", rest, "father takes the rest")
        elif n["grandsons"]:
            leftover("paternal_grandfather", rest, "grandfather takes the rest")
    else:
        for who in ("grandsons",) + (("granddaughters",) if n["grandsons"] else ()):
            nothing(who, "nothing left")
        if rest < 0:
            change([who for who in shares if who != "granddaughters"], 1 / result.fixed, "reduced")
            result.changed = "reduced"
            nothing("granddaughters", "not reduced")
    for who in ("brothers", "sisters"):
        nothing(who, "single sibling")
    return result
