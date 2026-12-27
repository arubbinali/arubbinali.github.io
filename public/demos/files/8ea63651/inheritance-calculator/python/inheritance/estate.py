"""What was left behind, and what of it is divided."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from fractions import Fraction as F

ZERO = F(0)


def amount(text):
    """An amount as it is written: 120000, 120,000 or 1250.50. Nothing at all counts as zero."""
    text = str(text if text is not None else "").replace(",", "").replace(" ", "").replace("\u00a0", "").replace("\u202f", "").strip()
    if not text:
        return ZERO
    try:
        number = Decimal(text)
    except InvalidOperation:
        raise ValueError("This is not a number") from None
    if not number.is_finite():
        raise ValueError("This is not a number")
    if number < 0:
        raise ValueError("An amount cannot be below zero")
    return F(number)


@dataclass
class Estate:
    wealth: F = ZERO
    zakat: F = ZERO
    mehr: F = ZERO
    loan: F = ZERO
    will: F = ZERO

    @property
    def after_debts(self):
        """Zakat, mehr and loan are paid first."""
        return self.wealth - self.zakat - self.mehr - self.loan

    @property
    def will_limit(self):
        """At most a third of what the debts leave."""
        return max(ZERO, self.after_debts / 3)

    @property
    def will_paid(self):
        return min(self.will, self.will_limit)

    @property
    def divided(self):
        return max(ZERO, self.after_debts - self.will_paid)
