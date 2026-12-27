"""Digital storage in all of its units at once. Exact, because everything stays a fraction."""
from decimal import Decimal
from fractions import Fraction

from .calculate import Wrong, show, work_out

# id, name and sign in steps of 1000, name and sign in steps of 1024
UNITS = [
    ("bit", "Bit", "b", "Bit", "b"), ("byte", "Byte", "B", "Byte", "B"),
    ("kilo", "Kilobyte", "kB", "Kibibyte", "KiB"), ("mega", "Megabyte", "MB", "Mebibyte", "MiB"), ("giga", "Gigabyte", "GB", "Gibibyte", "GiB"),
    ("tera", "Terabyte", "TB", "Tebibyte", "TiB"), ("peta", "Petabyte", "PB", "Pebibyte", "PiB"), ("exa", "Exabyte", "EB", "Exbibyte", "EiB"),
]
ORDER = [one[0] for one in UNITS]


def size(unit, step):
    """Bytes in one of it."""
    at = ORDER.index(unit)
    return Fraction(1, 8) if at == 0 else Fraction(step) ** (at - 1)


def names(step):
    return [{"id": one[0], "name": one[1] if step == 1000 else one[3], "sign": one[2] if step == 1000 else one[4]} for one in UNITS]


def convert(text, unit, step=1000):
    """What is typed at one unit, in all others. And how it fills the next larger unit."""
    if step not in (1000, 1024) or unit not in ORDER:
        raise ValueError(unit)
    many = work_out(text) if text.strip() else Fraction(0)
    if isinstance(many, Decimal):
        many = Fraction(many)
    if many < 0:
        raise Wrong("There is no storage below zero", 0, len(text))
    if many > 10 ** 60:
        raise Wrong("This is too large to work out", 0, len(text))
    whole = many * size(unit, step)
    rows = [{**about, **show(whole / size(about["id"], step))} for about in names(step)]
    # The smallest unit that is larger than it, and how many of the one below are in there.
    above = next((i for i in range(1, len(ORDER)) if whole < size(ORDER[i], step)), len(ORDER) - 1)
    of = size(ORDER[above], step) / size(ORDER[above - 1], step)
    return {"rows": rows, "part": {"of": ORDER[above], "by": ORDER[above - 1], "all": int(of), "full": float(min(of, whole / size(ORDER[above - 1], step))), "over": whole >= size(ORDER[-1], step)}}
