"""Runs the original terminal program and keeps the window open at the end."""
import os
import sys

if sys.platform == "win32":
    os.system("chcp 65001 > nul")
for stream in (sys.stdout, sys.stderr):
    stream.reconfigure(encoding="utf-8")

try:
    import Inheritance  # noqa: F401  the program runs on import
except KeyboardInterrupt:
    pass

if not os.environ.get("APP_SMOKE_TEST"):
    input("\nPress Enter to close...")
