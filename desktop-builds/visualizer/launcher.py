"""Asks for the MySQL connection, then starts the visualizer.

Nothing is saved: the details only live in memory while the app is open.
"""
import os
import sys
import tkinter as tk
import types


def ask():
    details = {}
    root = tk.Tk()
    root.title("Connect to MySQL")
    root.configure(bg="#272822", padx=24, pady=20)
    root.resizable(False, False)
    fields = {}
    for row, (label, value, hidden) in enumerate([("Host", "localhost", ""), ("Port", "3306", ""), ("root password", "", "*")]):
        tk.Label(root, text=label, bg="#272822", fg="white").grid(row=row, column=0, sticky="w", pady=6, padx=(0, 14))
        entry = tk.Entry(root, width=30, show=hidden)
        entry.insert(0, value)
        entry.grid(row=row, column=1)
        fields[label] = entry
    problem = tk.Label(root, bg="#272822", fg="#ff9b8f")
    problem.grid(row=3, column=0, columnspan=2)

    def connect(_event=None):
        try:
            port = int(fields["Port"].get())
        except ValueError:
            problem.config(text="Port must be a number")
            return
        details.update(host=fields["Host"].get().strip() or "localhost", port=port, password=fields["root password"].get())
        root.destroy()

    tk.Button(root, text="Connect", command=connect, width=16).grid(row=4, column=1, sticky="e", pady=(8, 0))
    root.bind("<Return>", connect)
    fields["root password"].focus_set()
    root.mainloop()
    return details


settings = {"host": "localhost", "port": 3306, "password": ""} if os.environ.get("APP_SMOKE_TEST") else ask()
if not settings:
    sys.exit()

passwords = types.ModuleType("passwords")
passwords.host = lambda: settings["host"]
passwords.port = lambda: settings["port"]
passwords.password = lambda: settings["password"]
sys.modules["passwords"] = passwords

import main  # noqa: F401,E402  builds the window and runs it
