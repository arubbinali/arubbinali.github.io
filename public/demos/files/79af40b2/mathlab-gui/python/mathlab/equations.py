"""Solves equations up to the fourth degree, and says how.

Everything that can be exact is: the coefficients are fractions, rational roots are found and checked
as fractions, and what comes from a quadratic is written with its root. Only what has no short form is
worked out with numbers, to more than 30 figures, and it is said when that is so.

Mathematics for the page is nested lists: "text", ["frac", top, bottom], ["root", what],
["cbrt", what], ["sup", what].
"""
from decimal import Decimal, localcontext
from fractions import Fraction
from math import gcd, lcm

from .calculate import PI, Wrong, _atan, _root, work_out

NAMES = {1: "linear", 2: "quadratic", 3: "cubic", 4: "quartic"}
WORDS = {1: "One", 2: "Two", 3: "Three", 4: "Four"}
LARGEST = 10 ** 15
ONLY_FIGURES = [{"say": "Not all of these numbers are fractions, so the roots are worked out in figures only."}]
FIGURES = 34


# Polynomials: the highest coefficient first

def value(c, x):
    total = Fraction(0)
    for one in c:
        total = total * x + one
    return total


def trim(c):
    c = list(c)
    while c and c[0] == 0:
        c.pop(0)
    return c


def slope(c):
    n = len(c) - 1
    return [one * (n - i) for i, one in enumerate(c[:-1])]


def divide(c, by):
    c, out = list(c), []
    while len(c) >= len(by):
        times = c[0] / by[0]
        out.append(times)
        for i, one in enumerate(by):
            c[i] -= times * one
        c.pop(0)
    return out, trim(c)


def common(a, b):
    a, b = trim(a), trim(b)
    while b:
        a, b = b, divide(a, b)[1]
    return [one / a[0] for one in a]


def whole(c):
    """The same equation with whole numbers that have no common factor."""
    up = lcm(*(one.denominator for one in c))
    c = [int(one * up) for one in c]
    down = gcd(*c) * (-1 if c[0] < 0 else 1)
    return [Fraction(one, down) for one in c]


def alone(c):
    """[(polynomial with every root once, how often these roots are there)]"""
    out, left = [], [one / c[0] for one in c]
    shared = common(left, slope(left))
    once = divide(left, shared)[0]
    times = 1
    while len(once) > 1:
        next_ = common(once, shared) if len(shared) > 1 else [Fraction(1)]
        part = divide(once, next_)[0]
        if len(part) > 1:
            out.append((part, times))
        once, shared, times = next_, divide(shared, next_)[0], times + 1
    return out


def real_count(c):
    """How many different real roots there are, by the theorem of Sturm."""
    chain = [c, slope(c)]
    while len(chain[-1]) > 1:
        left = divide(chain[-2], chain[-1])[1]
        if not left:
            break
        chain.append([-one for one in left])

    def turns(at_end):
        signs = [(one[0] > 0) == (at_end > 0 or len(one) % 2 == 1) for one in chain]
        return sum(a != b for a, b in zip(signs, signs[1:]))

    return turns(-1) - turns(1)


# Complex numbers with many figures, as pairs

def _mul(a, b):
    return a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]


def _div(a, b):
    size = b[0] * b[0] + b[1] * b[1]
    return (a[0] * b[0] + a[1] * b[1]) / size, (a[1] * b[0] - a[0] * b[1]) / size


def _wide(one):
    return Decimal(one.numerator) / Decimal(one.denominator)


def numeric(c):
    """All roots of a polynomial that has each of them once, as pairs of decimals. Real ones have a real 0 behind them."""
    n = len(c) - 1
    if n < 1:
        return []
    with localcontext() as context:
        context.prec = FIGURES + 15
        context.Emin, context.Emax = -99_999_999, 99_999_999
        wide = [_wide(one / c[0]) for one in c]
        if n == 1:
            return [(-wide[1], Decimal(0))]
        # They begin on a circle that holds all of them, and push each other apart (Aberth).
        far = max((abs(one) ** (Decimal(1) / i) if one else Decimal(0)) for i, one in enumerate(wide) if i) * 2 or Decimal(1)
        start = [(0.95, 0.31), (-0.42, 0.9), (-0.74, -0.67), (0.36, -0.93)]
        roots = [(far * Decimal(x) / 2, far * Decimal(y) / 2) for x, y in start[:n]]
        near = Decimal(10) ** -(FIGURES + 5)
        for _ in range(400):
            most = Decimal(0)
            for i, z in enumerate(roots):
                p, d = (wide[0], Decimal(0)), (Decimal(0), Decimal(0))
                for one in wide[1:]:
                    d = _mul(d, z)
                    d = d[0] + p[0], d[1] + p[1]
                    p = _mul(p, z)
                    p = p[0] + one, p[1]
                if p == (0, 0):
                    continue
                if d == (0, 0):
                    d = near, near
                step = _div(p, d)
                push = Decimal(0), Decimal(0)
                for k, other in enumerate(roots):
                    if k != i:
                        gap = z[0] - other[0], z[1] - other[1]
                        if gap == (0, 0):
                            gap = near, near
                        one = _div((Decimal(1), Decimal(0)), gap)
                        push = push[0] + one[0], push[1] + one[1]
                under = _mul(step, push)
                step = _div(step, (1 - under[0], -under[1]))
                roots[i] = z[0] - step[0], z[1] - step[1]
                most = max(most, abs(step[0]) + abs(step[1]))
            size = max(abs(x) + abs(y) for x, y in roots) or Decimal(1)
            if most < near * size:
                break
        # How many of them are real is known for certain. Those that lie closest to the line are it.
        roots.sort(key=lambda one: abs(one[1]))
        real = real_count(c)
        flat = sorted((x, Decimal(0)) for x, _ in roots[:real])
        rest = sorted(roots[real:], key=lambda one: (one[0], -one[1]))
        return flat + sorted(rest, key=lambda one: (round(one[0], 20), -one[1]))


def rational(c):
    """The rational roots of a polynomial that has each root once."""
    c = whole(c)
    if abs(c[0]) > 10 ** 24:
        return []
    out = []
    with localcontext() as context:
        context.prec = FIGURES + 15
        for x, y in numeric(c):
            if y == 0:
                # Of a fraction p/q that is a root, q divides the first coefficient. So this is a whole number.
                near = Fraction(int((x * int(c[0])).to_integral_value()), int(c[0]))
                if abs(_wide(near) - x) < Decimal(10) ** -(FIGURES - 15) * max(1, abs(x)) and value(c, near) == 0:
                    out.append(near)
    return out


# Writing it down

def text(one):
    """A fraction as mathematics."""
    sign = "−" if one < 0 else ""
    one = abs(one)
    if one.denominator == 1:
        return [f"{sign}{one.numerator}"]
    return [sign, ["frac", [str(one.numerator)], [str(one.denominator)]]] if sign else [["frac", [str(one.numerator)], [str(one.denominator)]]]


def bracket(one):
    return ["(", *text(one), ")"] if one < 0 else text(one)


def small(n):
    return "".join("⁰¹²³⁴⁵⁶⁷⁸⁹"[int(i)] for i in str(n)) if n != 1 else ""


def poly(c, name="x", end=None):
    """x² − 5x + 6"""
    out, n = [], len(c) - 1
    for i, one in enumerate(c):
        if one == 0 and not (n == 0):
            continue
        top = n - i
        if out:
            out.append(" − " if one < 0 else " + ")
        elif one < 0:
            out.append("−")
        if abs(one) != 1 or top == 0:
            out += text(abs(one))
        if top:
            out.append(f"{name}{small(top)}")
    return (out or ["0"]) + ([f" = {end}"] if end is not None else [])


def factor(root, name="x"):
    """(x − 2)"""
    return [name] if root == 0 else ["(", *poly([Fraction(1), -root], name), ")"]


def square(n):
    """n = k² · m, as (k, m), for a whole number from 0"""
    if n == 0:
        return 0, 1
    k, m, p = 1, 1, 2
    while p * p <= n and p < 20_000:
        while n % (p * p) == 0:
            n //= p * p
            k *= p
        if n % p == 0:
            n //= p
            m *= p
        p += 1 if p == 2 else 2
    root = _root(Fraction(n), 2, (0, 0))
    if isinstance(root, Fraction):
        return k * int(root), m
    return k, m * n


def under(size):
    """√size = k·√m, for a fraction from 0"""
    k, m = square(size.numerator * size.denominator)
    return Fraction(k, size.denominator), m


def pair(mid, wide, m, imaginary, sign):
    """mid ± wide·√m, as mathematics. `sign` is "+", "−" or "±"."""
    under_ = lcm(mid.denominator, wide.denominator)
    p, r = int(mid * under_), int(wide * under_)
    if under_ > 1 and (common_ := gcd(gcd(p, r), under_)) > 1:
        p, r, under_ = p // common_, r // common_, under_ // common_
    much = [] if r == 1 and (m != 1 or imaginary) else [str(r)]
    tail = much + (["i"] if imaginary else []) + ([["root", [str(m)]]] if m != 1 else [])
    if p == 0:
        top = ([sign] if sign != "+" else []) + tail
        return top if under_ == 1 else ([sign] if sign != "+" else []) + [["frac", tail, [str(under_)]]]
    top = [("−" if p < 0 else "") + str(abs(p)), f" {sign} ", *tail]
    return top if under_ == 1 else [["frac", top, [str(under_)]]]


def rounded(x, places=6):
    """A decimal as text, without zeros at its end."""
    with localcontext() as context:
        context.prec = 60
        if x and (abs(x) >= 10 ** 9 or abs(x) < Decimal(10) ** -4):
            x = +x
            context.prec = 7
            x = +x
            top = x.adjusted()
            figures = format((x.scaleb(-top)).normalize(), "f").replace("-", "−")
            return [figures, " × 10", ["sup", [str(top).replace("-", "−")]]]
        short = x.quantize(Decimal(1).scaleb(-places))
        out = format(short.normalize(), "f")
        return ["0" if out in ("-0", "0") else out.replace("-", "−")]


def near(z):
    x, y = z
    if y == 0:
        return rounded(x)
    size = rounded(abs(y))
    size = [] if size == ["1"] else size
    if abs(x) < Decimal(10) ** -30:
        return (["−"] if y < 0 else []) + size + ["i"]
    return [*rounded(x), " − " if y < 0 else " + ", *size, "i"]


class Root:
    """A root: `z` in figures, `exact` as mathematics if there is a short form, `times` how often it is there."""

    def __init__(self, z, exact=None, times=1, value=None):
        self.z, self.exact, self.times, self.value = z, exact, times, value

    def about(self):
        simple = self.value is not None and (self.value.denominator == 1 or self.value * 10 ** 6 % 1 == 0)
        return {"math": self.exact, "near": None if self.exact == near(self.z) or simple and self.value.denominator == 1 else near(self.z),
                "sure": bool(simple or self.exact is not None and self.z[1] != 0 and self.exact == near(self.z)),
                "re": float(self.z[0]), "im": float(self.z[1]), "real": self.z[1] == 0, "times": self.times}


def plain(root, times=1):
    with localcontext() as context:
        context.prec = FIGURES
        return Root((_wide(root), Decimal(0)), text(root), times, root)


# Solving

def of_two(c, times=1):
    """The roots of a quadratic, exactly."""
    a, b, k = c
    under_ = b * b - 4 * a * k
    if under_ == 0:
        return [plain(-b / (2 * a), 2 * times)]
    wide, m = under(abs(under_))
    mid, wide = -b / (2 * a), abs(wide / (2 * a))
    if under_ > 0 and m == 1:
        return [plain(one, times) for one in sorted((mid - wide, mid + wide))]
    with localcontext() as context:
        context.prec = FIGURES + 10
        x, off = _wide(mid), _wide(wide) * Decimal(m).sqrt()
    if under_ > 0:
        return [Root((x - off, Decimal(0)), pair(mid, wide, m, False, "−"), times), Root((x + off, Decimal(0)), pair(mid, wide, m, False, "+"), times)]
    return [Root((x, off), pair(mid, wide, m, True, "+"), times), Root((x, -off), pair(mid, wide, m, True, "−"), times)]


def steps_of_two(c, name="x"):
    a, b, k = c
    under_ = b * b - 4 * a * k
    says = "It is above zero, so there are two real roots." if under_ > 0 else "It is zero, so there is one real root, and it counts twice." if under_ == 0 else "It is below zero, so there is no real root, but two complex ones."
    out = [{"say": f"What stands under the root in the formula decides. {says}", "lines": [["b² − 4ac = ", *bracket(b), "² − 4 · ", *bracket(a), " · ", *bracket(k), " = ", *text(under_)]]}]
    lines = [[f"{name} = ", ["frac", ["−b ± ", ["root", ["b² − 4ac"]]], ["2a"]], " = ", ["frac", [*text(-b), " ± ", ["root", text(under_)]], text(2 * a)] if 2 * a != 1 else [*text(-b), " ± ", ["root", text(under_)]]]]
    found = of_two(c)
    if len(found) == 1:
        lines.append([f"{name} = ", *found[0].exact])
    elif found[0].value is not None:
        lines.append([f"{name}₁ = ", *found[0].exact, "     ", f"{name}₂ = ", *found[1].exact])
    else:
        wide, m = under(abs(under_))
        lines.append([f"{name} = ", *pair(-b / (2 * a), abs(wide / (2 * a)), m, under_ < 0, "±")])
    out.append({"say": "The formula gives", "lines": lines})
    return out


def taken_out(c, found, name="x"):
    """The steps for rational roots: try, divide, and go on with what is left."""
    steps = []
    left = c
    for root in found:
        if root == 0:
            left = left[:-1]
            steps.append({"say": f"There is no number without {name}, so {name} = 0 is a root, and {name} can be taken out.", "lines": [[*poly(c, name), " = ", name, " · (", *poly(left, name), ")"]]})
        else:
            next_ = divide(left, [Fraction(1), -root])[0]
            put = []
            n = len(left) - 1
            for i, one in enumerate(left):
                if one:
                    put.append((" − " if one < 0 else " + ") if put else "−" if one < 0 else "")
                    top = n - i
                    if top == 0 or abs(one) != 1:
                        put += text(abs(one))
                    if top:
                        put += [" · " if abs(one) != 1 else "", *bracket(root), small(top)]
            steps.append({"say": f"Trying numbers finds a root: with this one in the place of {name}, it is zero.", "lines": [[f"{name} = ", *text(root), ":     ", *put, " = 0"]]})
            steps.append({"say": "So this factor can be divided out.", "lines": [[*poly(left, name), " = ", *factor(root, name), "(", *poly(next_, name), ")"]]})
            left = next_
    return steps, left


def three_steps(c):
    """Cardano, or three angles, for a cubic without a rational root."""
    a, b, k, d = c
    b, k, d = b / a, k / a, d / a
    p, q = k - b * b / 3, 2 * b ** 3 / 27 - b * k / 3 + d
    steps = [{"say": "No fraction is a root of it. " + ("It has no x² already." if b == 0 else "Moving everything by a third of b takes the x² out.")}]
    move = -b / 3
    reduced = poly([Fraction(1), Fraction(0), p, q], "t", 0)
    steps[0]["lines"] = [["x³", *([" + " if p > 0 else " − ", *(text(abs(p)) if abs(p) != 1 else []), "x"] if p else []), " + " if q > 0 else " − ", *text(abs(q)), " = 0"]] if b == 0 else [["x = t", " + " if move > 0 else " − ", *text(abs(move))], reduced]
    name = "x" if b == 0 else "t"
    tail = [] if b == 0 else [" + " if move > 0 else " − ", *text(abs(move))]
    under_ = q * q / 4 + p ** 3 / 27
    with localcontext() as context:
        context.prec = FIGURES
        if p == 0:
            steps.append({"say": "What is left is a cube root.", "lines": [[f"{name} = ", ["cbrt", text(-q)]]]})
        elif under_ > 0:
            side = _wide(under_).sqrt()
            parts = [_root(-_wide(q) / 2 + one, 3, (0, 0)) for one in (side, -side)]
            steps.append({"say": "The formula of Cardano gives the one real root.", "lines": [
                [f"{name} = ", ["cbrt", ["−", ["frac", ["q"], ["2"]], " + ", ["root", [["frac", ["q²"], ["4"]], " + ", ["frac", ["p³"], ["27"]]]]]], " + ", ["cbrt", ["−", ["frac", ["q"], ["2"]], " − ", ["root", [["frac", ["q²"], ["4"]], " + ", ["frac", ["p³"], ["27"]]]]]]],
                [f"p = ", *text(p), ",   q = ", *text(q), ",   ", ["frac", ["q²"], ["4"]], " + ", ["frac", ["p³"], ["27"]], " = ", *text(under_)],
                [f"{name} ≈ ", *rounded(_wide_of(parts[0])), " + ", *_signed(rounded(_wide_of(parts[1]))), " = ", *rounded(_wide_of(parts[0]) + _wide_of(parts[1]))],
                *([[f"x ≈ ", *rounded(_wide_of(parts[0]) + _wide_of(parts[1])), *tail, " = ", *rounded(_wide_of(parts[0]) + _wide_of(parts[1]) + _wide(move))]] if tail else [])]})
            steps.append({"say": "Dividing this root out leaves a quadratic, and its two roots are complex."})
        else:
            long = 2 * (-_wide(p) / 3).sqrt()
            inside = 3 * _wide(q) / (2 * _wide(p)) * (-3 / _wide(p)).sqrt()
            angle = PI / 2 if inside == 0 else _arc(inside)
            steps.append({"say": "All three roots are real. Then they stand on a circle, a third of a turn apart.", "lines": [
                [f"{name} = 2", ["root", ["−", ["frac", ["p"], ["3"]]]], " · cos ( ", ["frac", ["A + 360° · n"], ["3"]], " )   with   cos A = ", ["frac", ["3q"], ["2p"]], ["root", ["−", ["frac", ["3"], ["p"]]]]],
                ["p = ", *text(p), ",   q = ", *text(q), ",   A ≈ ", *rounded(angle * 180 / PI, 4), "°"],
                [f"{name} ≈ ", *rounded(long), " · cos ( ", *rounded(angle * 60 / PI, 4), "° + 120° · n )", *([",   n = 0, 1, 2"]), *([",   and   x = t", *tail] if tail else [])]]})
    return steps


def _wide_of(one):
    return _wide(one) if isinstance(one, Fraction) else one


def _signed(parts):
    return ["(", *parts, ")"] if parts and str(parts[0]).startswith("−") else parts


def _arc(x):
    """arccos"""
    if x >= 1:
        return Decimal(0)
    if x <= -1:
        return PI
    return PI / 2 - _atan(x / (1 - x * x).sqrt())


def two_twos(c):
    """A quartic as a product of two quadratics with rational numbers, if there is one."""
    a, b, k, d, e = c
    b, k, d, e = b / a, k / a, d / a, e / a
    move = b / 4
    p, q, r = k - 3 * b * b / 8, b ** 3 / 8 - b * k / 2 + d, -3 * b ** 4 / 256 + b * b * k / 16 - b * d / 4 + e
    helper = [Fraction(1), 2 * p, p * p - 4 * r, -q * q]
    for part, _ in alone(helper):
        for z in rational(part):
            if z > 0:
                s = _root(z, 2, (0, 0))
                if isinstance(s, Fraction):
                    halves = [[Fraction(1), s, (p + z - q / s) / 2], [Fraction(1), -s, (p + z + q / s) / 2]]
                    # back from y to x = y − move
                    return [[one[0], one[1] + 2 * move, one[2] + one[1] * move + move * move] for one in halves]
            elif z == 0 and q == 0 and p * p >= 4 * r:
                s = _root(p * p - 4 * r, 2, (0, 0))
                if isinstance(s, Fraction):
                    halves = [[Fraction(1), Fraction(0), (p + s) / 2], [Fraction(1), Fraction(0), (p - s) / 2]]
                    return [[one[0], one[1] + 2 * move, one[2] + one[1] * move + move * move] for one in halves]
    return None


def biquadratic(c, times):
    """ax⁴ + cx² + e, as a quadratic for x²."""
    out = []
    for one in of_two([c[0], c[2], c[4]]):
        u = one.z
        with localcontext() as context:
            context.prec = FIGURES + 10
            if u[1] == 0:
                size = abs(u[0]).sqrt()
                z = (size, Decimal(0)) if u[0] > 0 else (Decimal(0), size)
            else:
                far = (u[0] * u[0] + u[1] * u[1]).sqrt()
                z = ((far + u[0]) / 2).sqrt(), ((far - u[0]) / 2).sqrt().copy_sign(u[1])
        if one.value is not None:
            wide, m = under(abs(one.value))
            forms = [pair(Fraction(0), wide, m, one.value < 0, sign) for sign in ("−", "+")]
            values = [-wide, wide] if m == 1 and one.value > 0 else [None, None]
        elif u[1] == 0 and u[0] > 0:
            forms, values = [["−", ["root", one.exact]], [["root", one.exact]]], [None, None]
        else:
            forms, values = [None, None], [None, None]
        for sign, form, exact in zip((-1, 1), forms, values):
            out.append(plain(exact, times) if exact is not None else Root((z[0] * sign, z[1] * sign), form, times))
    return out


def solve(given, loose=False):
    """Everything there is to say about an equation. `given` are its coefficients, the highest first."""
    asked = len(given) - 1
    c = trim(given)
    degree = len(c) - 1
    about = {"asked": asked, "degree": degree, "c": [float(one) for one in given], "roots": [], "steps": [], "note": None}
    if degree < asked:
        gone = f"x{small(asked)}"
        about["note"] = f"With a = 0 there is no {gone}" + (f", so this is a {NAMES[degree]} equation." if degree > 0 else ".")
    if degree < 1:
        about["kind"] = "Every number is a solution" if not c else "No number is a solution"
        about["steps"] = [{"say": "Without x there is nothing left to solve.", "lines": [["0 = 0" if not c else [*text(c[0]), " = 0"]] if not c else [*text(c[0]), " = 0"]]}]
        about["turns"] = []
        return about
    if degree == 1:
        roots = [plain(-c[1] / c[0])]
        about["steps"] = [{"say": "Solved for x:", "lines": [["x = ", ["frac", ["−", *bracket(c[1])], text(c[0])], " = ", *text(-c[1] / c[0])]]}]
    else:
        roots, about["steps"] = _solve(c, loose)
    order = sorted((one for one in roots if one.z[1] == 0), key=lambda one: one.z[0])
    rest = sorted((one for one in roots if one.z[1] != 0), key=lambda one: (float(one.z[0]), abs(float(one.z[1])), -one.z[1]))
    about["roots"] = [one.about() for one in order + rest]
    about["kind"] = _kind(order, rest, degree)
    if order and all(one.value is not None for one in order + rest) and degree > 1:
        lead = [] if c[0] == 1 else ["−"] if c[0] == -1 else text(c[0])
        about["factored"] = [*poly(c), " = ", *lead, *(piece for one in order for piece in [*factor(one.value), *([small(one.times)] if one.times > 1 else [])])]
    about["turns"] = _turns(c)
    return about


def _solve(c, loose):
    roots, steps = [], []
    parts = alone(c)
    fractions = [] if loose else [(one, times) for part, times in parts for one in rational(part)]
    fractions.sort(key=lambda one: (one[0] != 0, one[0].denominator, abs(one[0]), one[0]))
    degree = len(c) - 1
    if degree == 2:
        return (of_two(c), steps_of_two(c)) if not loose else ([Root(z) for z in numeric(c)] if len(parts[0][0]) == 3 else of_two(c), ONLY_FIGURES)
    # Divide by one rational root after the other until a quadratic is left.
    trying, left = [], c
    for root, times in fractions:
        for _ in range(times):
            if len(left) > 3:
                trying.append(root)
                left = divide(left, [Fraction(1), -root])[0]
    said, left = taken_out(c, trying)
    steps += said
    for root, times in fractions:
        roots.append(plain(root, times))
    rest = [(divide_all(part, [one for one, many in fractions if many == times]), times) for part, times in parts]
    for part, times in rest:
        size = len(part) - 1
        if size == 2:
            roots += of_two(part, times)
        elif size == 4 and part[1] == 0 and part[3] == 0 and not loose:
            roots += biquadratic(part, times)
        elif size == 4 and not loose and (halves := two_twos(part)):
            for half in halves:
                roots += of_two(half, times)
        elif size > 0:
            roots += [Root(z, None, times) for z in numeric(part)]
    if loose:
        return roots, ONLY_FIGURES
    size = len(left) - 1
    if size == 2:
        if steps:
            steps.append({"say": "What is left is a quadratic equation.", "lines": [poly(left, "x", 0)]})
        steps += steps_of_two(left)
    elif size == 3:
        steps += three_steps(left)
    elif size == 4:
        if left[1] == 0 and left[3] == 0:
            inner = [left[0], left[2], left[4]]
            steps.append({"say": "There is only x⁴ and x², so with u = x² it is a quadratic equation.", "lines": [poly(inner, "u", 0)]})
            steps += steps_of_two(inner, "u")
            found = of_two(inner)
            steps.append({"say": "And x is the root of u, with both signs.", "lines": [["x = ±", ["root", one.exact]] for one in found] if all(one.z[1] == 0 for one in found) else [["x = ±", ["root", ["u"]]]]})
        elif halves := two_twos(left):
            lead = [] if left[0] == 1 else text(left[0])
            steps.append({"say": "No fraction is a root of it, but it falls apart into two quadratics.", "lines": [[*poly(left), " = ", *lead, "(", *poly(halves[0]), ")(", *poly(halves[1]), ")"]]})
            for half in halves:
                steps.append({"say": "One of them is", "lines": [poly(half, "x", 0)]} if half is halves[0] else {"say": "And the other is", "lines": [poly(half, "x", 0)]})
                steps += steps_of_two(half)
        else:
            steps.append({"say": "No fraction is a root of it, and it does not fall apart into two quadratics with fractions either. There is a formula of Ferrari for such a case, but it is pages long. The roots are worked out in figures here, to more than 30 places, and each one is checked by putting it in."})
    return roots, steps


def divide_all(part, roots):
    for one in roots:
        part = divide(part, [Fraction(1), -one])[0]
    return part


def _kind(real, rest, degree):
    if not rest and len(real) == 1 and degree > 1:
        return f"One real root, {'twice' if degree == 2 else {3: 'three', 4: 'four'}[degree] + ' times'}"
    def many(count, word):
        return f"{WORDS[count]} {word} root{'' if count == 1 else 's'}"
    if not rest:
        return many(len(real), "real") if len(real) > 1 or degree > 1 else "One root"
    if not real:
        return f"No real root, {many(len(rest), 'complex').lower()}"
    return f"{many(len(real), 'real')} and {WORDS[len(rest)].lower()} complex"


def _turns(c):
    """Where the curve turns around: [x, y] in figures."""
    out = []
    for part, times in alone(slope(c)) if len(c) > 2 else []:
        if times % 2:
            for x, y in numeric(part):
                if y == 0:
                    at = Fraction(x)
                    out.append([float(x), float(value(c, at))])
    return sorted(out)


def read(texts):
    """Coefficients as they were typed. Answers (fractions, whether one of them is only near)."""
    out, loose = [], False
    for i, one in enumerate(texts):
        try:
            found = work_out(one)
        except Wrong as wrong:
            wrong.which = i
            raise
        if abs(found) > LARGEST or found and abs(found) < Fraction(1, LARGEST):
            wrong = Wrong("This number is too large here" if abs(found) > 1 else "This number is too small here", 0, len(one))
            wrong.which = i
            raise wrong
        if isinstance(found, Decimal):
            loose = True
            found = Fraction(found).limit_denominator(10 ** 18)
        elif found.denominator > 10 ** 6:
            loose = True
        out.append(found)
    return out, loose
