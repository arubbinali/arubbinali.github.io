"""Where the packaged MathLab GUI finds its files (replaces the hardcoded C:/ paths)."""
import os
import sys
from pathlib import Path

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))


def asset(name):
    return str(ROOT / "assets" / name)


def workbook():
    """The student form saves to Documents, starting from an empty workbook."""
    folder = Path(os.path.expanduser("~")) / "Documents" / "MathLab GUI"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / "sheet.xlsx"
    if not path.exists():
        from openpyxl import Workbook
        Workbook().save(path)
    return str(path)
