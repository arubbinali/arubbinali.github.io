"""Works out what is typed into the calculator.

Nothing of it is ever handed to Python to run: the text is taken apart into numbers, signs and words
here, and only the few that are known count. Fractions stay exact for as long as they can. Roots,
sines and logarithms are worked out with 60 figures, of which 15 are shown.
"""
import re
from decimal import MAX_EMAX, Decimal, localcontext
from fractions import Fraction
from math import isqrt

WORK, SHOWN = 60, 15
LONGEST = 2000        # letters of an expression
LARGEST = 40_000      # figures of an exact number, after that it is rounded
FARTHEST = min(999_999_999, MAX_EMAX)  # the largest exponent; the Python of a browser cannot go as far
DEEPEST = 80          # brackets inside each other
PI = Decimal("3.14159265358979323846264338327950288419716939937510582097494459230781640628620899862803482534211706798214808651")
E = Decimal("2.71828182845904523536028747135266249775724709369995957496696762772407663035354759457138217852516642742746")
RAISED = {"⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9"}
SIGNS = {"*": "×", "·": "×", "∙": "×", "x": "×", "X": "×", "/": "÷", ":": "÷", "∕": "÷", "−": "-", "–": "-", "[": "(", "]": ")", "{": "(", "}": ")"}


class Wrong(Exception):
    """What is wrong, in words, and where it stands in the text. `open` says that it may only be unfinished."""

    def __init__(self, message, start, end, open=False):
        super().__init__(message)
        self.message, self.start, self.end, self.open = message, start, end, open


class Part(Fraction):
    """A percentage. In 200 + 10 % it is a part of what stands before it."""


# Numbers that are not fractions

def _wide(value):
    return value if isinstance(value, Decimal) else Decimal(value.numerator) / Decimal(value.denominator)


def _tidy(value):
    """A number like 0.4999…9, of which only the last of 60 figures are off, is what it seems to be."""
    if isinstance(value, Fraction) or not value.is_finite():
        return value
    size = value.adjusted()
    if value == 0 or size < -(WORK - 12):
        return Fraction(0)
    if size < 12:
        for under in (1, 2, 3, 4, 6, 8, 12):
            near = (value * under).to_integral_value()
            if near and abs(value * under - near) < abs(near).scaleb(-(WORK - 14)):
                return Fraction(int(near), under)
    return value


def _sin(x):
    x = x % (2 * PI)
    x = x - 2 * PI if x > PI else x + 2 * PI if x < -PI else x
    total = term = x
    n = 1
    while abs(term) > Decimal(10) ** -(WORK + 6):
        n += 2
        term *= -x * x / (n * (n - 1))
        total += term
    return total


def _atan(x):
    halved = 0
    while abs(x) > Decimal("0.1"):
        x = x / (1 + (1 + x * x).sqrt())
        halved += 1
    total, power, n = x, x, 1
    while abs(power) > Decimal(10) ** -(WORK + 6):
        n += 2
        power *= -x * x
        total += power / n
    return total * 2 ** halved


def _root(value, n, where):
    """The n-th root, exact if there is one."""
    if n % 2 == 0 and value < 0:
        raise Wrong("There is no real root of a negative number", *where)
    if isinstance(value, Fraction):
        parts = [_whole_root(abs(value.numerator), n), _whole_root(value.denominator, n)]
        if None not in parts:
            return Fraction(parts[0] if value >= 0 else -parts[0], parts[1])
    value = _wide(value)
    if n == 2:
        return value.sqrt()
    return (abs(value).ln() / n).exp().copy_sign(value) if value else Fraction(0)


def _whole_root(value, n):
    if value < 2:
        return value
    if n == 2:
        root = isqrt(value)
        return root if root * root == value else None
    if value.bit_length() > 4000:
        return None
    root = 1 << (-(-value.bit_length() // n))
    while True:
        less = ((n - 1) * root + value // root ** (n - 1)) // n
        if less >= root:
            return root if root ** n == value else None
        root = less


def _power(base, top, where):
    if base == 0:
        if top < 0:
            raise Wrong("Dividing by zero has no answer", *where)
        return Fraction(1) if top == 0 else Fraction(0)
    if isinstance(top, Fraction) and top.denominator == 1:
        n = int(top)
        if isinstance(base, Fraction):
            long = max(abs(base.numerator), base.denominator).bit_length() * abs(n) * 0.30103
            if long < LARGEST:
                return base ** n
        if abs(_wide(base).copy_abs().log10() * n) > 900_000:
            raise Wrong("This is too large to work out" if (abs(base) > 1) == (n > 0) else "This is too small to work out", *where)
        return _wide(base) ** n
    if isinstance(top, Fraction) and top.denominator < 1000 and (base > 0 or top.denominator % 2):
        return _power(_root(base, top.denominator, where), Fraction(top.numerator), where)
    if base < 0:
        raise Wrong("A negative number has no real power like this", *where)
    long = _wide(base).log10() * _wide(top)
    if abs(long) > 900_000:
        raise Wrong("This is too large to work out" if long > 0 else "This is too small to work out", *where)
    return (_wide(base).ln() * _wide(top)).exp()


def _angle(value, name, where):
    if abs(value) > Decimal(10) ** 40:
        raise Wrong(f"The number is too large for {name}", *where)
    return _wide(value)


def _tan(value, where):
    x = _angle(value, "tan", where)
    under = _sin(x + PI / 2)
    if abs(under) < Decimal(10) ** -(WORK - 12):
        raise Wrong("There is no tan at this angle", *where)
    return _sin(x) / under


def _asin(value, where, name="asin"):
    if abs(value) > 1:
        raise Wrong(f"{name} only takes numbers from −1 to 1", *where)
    if abs(value) == 1:
        return PI / 2 * int(value)
    x = _wide(value)
    return _atan(x / (1 - x * x).sqrt())


def _log(value, where, name):
    if value <= 0:
        raise Wrong(f"{name} only takes numbers above zero", *where)
    return _wide(value).log10() if name == "log" else _wide(value).ln()


def _exp(value, where):
    return _power(E, value, where) if value else Fraction(1)


def _factorial(value, where):
    if not isinstance(value, Fraction) or value.denominator != 1 or value < 0:
        raise Wrong("Only whole numbers from 0 have a factorial", *where)
    if value > 10_000:
        raise Wrong("This is too large to work out", *where)
    total = 1
    for one in range(2, int(value) + 1):
        total *= one
    return Fraction(total)


FUNCTIONS = {
    "sqrt": lambda x, at: _root(x, 2, at), "cbrt": lambda x, at: _root(x, 3, at), "abs": lambda x, at: abs(x),
    "sin": lambda x, at: _sin(_angle(x, "sin", at)), "cos": lambda x, at: _sin(_angle(x, "cos", at) + PI / 2), "tan": _tan,
    "asin": _asin, "acos": lambda x, at: PI / 2 - _wide(_asin(x, at, "acos")), "atan": lambda x, at: _atan(_wide(x)),
    "ln": lambda x, at: _log(x, at, "ln"), "log": lambda x, at: _log(x, at, "log"), "exp": _exp,
}
OTHER_NAMES = {"root": "sqrt", "arcsin": "asin", "arccos": "acos", "arctan": "atan", "lg": "log"}
NUMBER = re.compile(r"(?:(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d*)?|\.\d+)(?:[eE][+\-−]?\d+)?|\.")


# Reading

class _Reader:
    def __init__(self, text, last):
        self.text, self.last = text, last
        self.marks = list(self._marks())
        self.at = self.depth = 0

    def _marks(self):
        """(kind, what, start, end)"""
        text, i = self.text, 0
        while i < len(text):
            one = text[i]
            if one.isspace():
                i += 1
            elif one.isdecimal() or one == ".":
                end = NUMBER.match(text, i).end()
                raw = text[i:end].replace(",", "").replace("−", "-")
                if raw == "." or end < len(text) and text[end] == ".":
                    raise Wrong("A number has one point at most" if raw != "." else "There is a figure missing at the point", i, end + 1, raw == "." and end == len(text))
                if end < len(text) and text[end] == "," and text[end + 1:end + 2].isdecimal():
                    raise Wrong("Use a point for decimals", end, end + 1)
                top = re.search(r"[eE]([+-]?\d+)$", raw)
                if top and abs(int(top[1])) > LARGEST:
                    raise Wrong("This is too large to work out" if int(top[1]) > 0 else "This is too small to work out", i, end)
                yield "number", Fraction(raw), i, end
                i = end
            elif one in RAISED:
                end = i
                while end < len(text) and text[end] in RAISED:
                    end += 1
                yield "raised", Fraction(int("".join(RAISED[c] for c in text[i:end]))), i, end
                i = end
            elif text.startswith("**", i):
                yield "sign", "^", i, i + 2
                i += 2
            elif one in "xX" and not re.match(r"[A-Za-z]{2}", text[i:i + 2]):
                yield "sign", "×", i, i + 1
                i += 1
            elif one.isalpha() and one not in "πⁿ":
                end = i
                while end < len(text) and text[end].isalpha() and text[end] != "π":
                    end += 1
                yield from self._word(i, end)
                i = end
            else:
                sign = SIGNS.get(one, one)
                if sign not in "+-×÷^()!%°π√∛":
                    raise Wrong(f"“{one}” means nothing here", i, i + 1)
                yield "sign", sign, i, i + 1
                i += 1

    def _word(self, start, end):
        word = self.text[start:end].lower()
        word = OTHER_NAMES.get(word, word)
        if word in FUNCTIONS:
            yield "function", word, start, end
        elif word in ("pi", "e", "ans"):
            yield "constant", word, start, end
        elif word == "mod":
            yield "sign", "mod", start, end
        else:
            raise Wrong(f"“{self.text[start:end]}” is not known here", start, end, end == len(self.text) and any(one.startswith(word) for one in (*FUNCTIONS, *OTHER_NAMES, "pi", "ans", "mod")))

    def next(self):
        return self.marks[self.at] if self.at < len(self.marks) else ("end", "", len(self.text), len(self.text))

    def take(self, *signs):
        kind, what, *_ = self.next()
        if kind == "sign" and what in signs:
            self.at += 1
            return what
        return None

    def spot(self, first):
        """From the mark number `first` to the one that was read last."""
        return self.marks[first][2], self.marks[max(first, self.at - 1)][3]

    def missing(self):
        kind, what, start, end = self.next()
        before = self.marks[self.at - 1] if self.at else None
        if kind == "end":
            return Wrong(f"Something is missing after {self.text[before[2]:before[3]]}" if before else "Nothing is written yet", *(before[2:] if before else (0, 0)), True)
        if what == ")":
            return Wrong("There is nothing between the brackets" if before and before[1] == "(" else "Something is missing before this bracket", start, end)
        return Wrong(f"Something is missing before {self.text[start:end]}", start, end)

    # expression := product, then + or − and another product, and so on

    def expression(self):
        first = self.at
        total = self.product()
        while sign := self.take("+", "-"):
            right = self.product()
            if isinstance(right, Part) and not isinstance(total, Part):
                right = total * right if isinstance(total, Fraction) else total * _wide(right)
            total = self.sum(total, right, sign)
        self.small(total, first)
        return total

    @staticmethod
    def sum(left, right, sign):
        if isinstance(left, Decimal) or isinstance(right, Decimal):
            left, right = _wide(left), _wide(right)
            total = left + right if sign == "+" else left - right
            # What is left of two numbers that are the same is only the error of their last figures.
            return Fraction(0) if total and max(abs(left), abs(right)).adjusted() - total.adjusted() > WORK - 12 else total
        both = type(left) is Part and type(right) is Part
        total = left + right if sign == "+" else left - right
        return Part(total) if both else total

    def product(self):
        first = self.at
        total = self.signed()
        while True:
            sign = self.take("×", "÷", "mod")
            if not sign:
                kind, what, *_ = self.next()
                if kind not in ("number", "constant", "function") and what not in ("(", "π", "√", "∛"):
                    return total
                if kind == "number" and self.marks[self.at - 1][0] == "number":
                    raise Wrong("There is a sign missing between these numbers", self.marks[self.at - 1][2], self.next()[3])
                right = self.power()
                total = self.times(total, right)
                continue
            start = self.at
            right = self.signed()
            if sign == "×":
                total = self.times(total, right)
            elif right == 0:
                raise Wrong("Dividing by zero has no answer", *self.spot(start))
            elif sign == "÷":
                total = Fraction(total) / Fraction(right) if isinstance(total, Fraction) and isinstance(right, Fraction) else _wide(total) / _wide(right)
            else:
                if not isinstance(total, Fraction) or not isinstance(right, Fraction):
                    raise Wrong("mod only works with exact numbers", *self.spot(first))
                total = Fraction(total) % Fraction(right)
            self.small(total, first)

    def times(self, left, right):
        if isinstance(left, Fraction) and isinstance(right, Fraction):
            return Fraction(left) * Fraction(right)
        return _wide(left) * _wide(right)

    def small(self, value, first):
        if isinstance(value, Decimal) and value and abs(value.adjusted()) > 900_000:
            raise Wrong("This is too large to work out" if value.adjusted() > 0 else "This is too small to work out", *self.spot(first))

    def signed(self):
        less = False
        while sign := self.take("+", "-"):
            less ^= sign == "-"
        value = self.power()
        if not less:
            return value
        return Part(-value) if isinstance(value, Part) else -value

    def power(self):
        first = self.at
        self.depth += 1
        if self.depth > DEEPEST:
            raise Wrong("There is too much inside each other here", *self.next()[2:])
        base = self.behind()
        if self.take("^"):
            base = _tidy(_power(base, self.signed(), self.spot(first)))
        self.depth -= 1
        return base

    def behind(self):
        """A value and what may stand right behind it: !  %  °  ²"""
        first = self.at
        value = self.single()
        while True:
            kind, what, *_ = self.next()
            if kind == "raised":
                self.at += 1
                value = _power(value, what, self.spot(first))
            elif self.take("!"):
                value = _factorial(value, self.spot(first))
            elif self.take("%"):
                value = Part(value / 100) if isinstance(value, Fraction) else value / 100
            elif self.take("°"):
                value = _wide(value) * PI / 180
            else:
                return value

    def single(self):
        first = self.at
        kind, what, start, end = self.next()
        if kind == "number":
            self.at += 1
            return what
        if kind == "constant" or what == "π":
            self.at += 1
            if what == "ans":
                if self.last is None:
                    raise Wrong("There is no answer yet", start, end)
                return self.last
            return E if what == "e" else PI
        if self.take("("):
            value = self.expression()
            if not self.take(")") and self.next()[0] != "end":
                raise self.missing()
            return Fraction(value) if isinstance(value, Part) else value
        if self.take("√", "∛"):
            value = self.power()
            return _root(value, 2 if what == "√" else 3, self.spot(first))
        if kind == "function":
            self.at += 1
            if self.next()[1] == "(":
                self.at += 1
                value = self.expression()
                if not self.take(")") and self.next()[0] != "end":
                    raise self.missing()
            else:
                # sin 2π takes all of 2π
                value = self.power()
                while self.next()[0] in ("number", "constant") or self.next()[1] == "π":
                    value = self.times(value, self.power())
            return _tidy(FUNCTIONS[what](value, self.spot(first)))
        raise self.missing()


def work_out(text, last=None):
    """The value of an expression: a Fraction if it is exact, a Decimal with 60 figures if not."""
    if len(text) > LONGEST:
        raise Wrong("This is too long", LONGEST, len(text))
    with localcontext() as context:
        context.prec = WORK + 10
        context.Emax, context.Emin = FARTHEST, -FARTHEST
        reader = _Reader(text, last)
        value = reader.expression()
        if reader.next()[0] != "end":
            start, end = reader.next()[2:]
            raise Wrong("This bracket was never opened" if reader.next()[1] == ")" else "This does not belong here", start, end)
        value = Fraction(value) if isinstance(value, Part) else _tidy(value)
        if isinstance(value, Fraction) and value and (abs(value.numerator).bit_length() + value.denominator.bit_length()) * 0.30103 > LARGEST * 2:
            value = _wide(value)
        return value


# Showing

def _round(value, figures):
    """(sign, figures without zeros at the end, exponent of the first one, whether nothing was lost)"""
    with localcontext() as context:
        context.prec = max(figures + 8, WORK + 10)
        context.Emax, context.Emin = FARTHEST, -FARTHEST
        wide = _wide(value)
        context.prec = figures
        short = +wide
        sign, digits, _ = short.as_tuple()
        first = short.adjusted()
        digits = "".join(map(str, digits)).rstrip("0") or "0"
        if isinstance(value, Fraction):
            exact = Fraction(int(digits)) * Fraction(10) ** (first - len(digits) + 1) == abs(value) if abs(first) < 3000 else False
        else:
            exact = False
        return "−" if sign else "", digits, first, exact


def grouped(whole):
    return f"{int(whole):,}" if len(whole) < 4000 else whole


def show(value, figures=SHOWN):
    """A number for the page: {text, power, exact, fraction, plain}. `plain` can be typed in again."""
    if value == 0:
        return {"text": "0", "power": None, "exact": True, "fraction": None, "plain": "0"}
    whole = isinstance(value, Fraction) and value.denominator == 1
    if whole and abs(value) < 10 ** 21:
        text = f"{abs(int(value)):,}"
        sign = "−" if value < 0 else ""
        return {"text": sign + text, "power": None, "exact": True, "fraction": None, "plain": ("-" if value < 0 else "") + text.replace(",", "")}
    sign, digits, first, exact = _round(value, figures)
    fraction = None
    if isinstance(value, Fraction) and not whole and value.denominator <= 9999 and abs(value.numerator) < 10 ** 9:
        fraction = [sign, str(abs(value.numerator)), str(value.denominator)]
    if -7 <= first < 21:
        if first < 0:
            text = "0." + "0" * (-first - 1) + digits
        else:
            digits = digits.ljust(first + 1, "0")
            text = grouped(digits[:first + 1]) + ("." + digits[first + 1:] if len(digits) > first + 1 else "")
        power = None
        plain = text.replace(",", "")
    else:
        text = digits[0] + ("." + digits[1:] if len(digits) > 1 else "")
        power = first
        plain = f"{text}×10^{first}" if first > 0 else f"{text}×10^({first})"
    if fraction and not exact:
        plain = f"({fraction[1]}/{fraction[2]})"
    return {"text": sign + text, "power": power, "exact": exact, "fraction": fraction, "plain": ("-" if sign else "") + plain}
