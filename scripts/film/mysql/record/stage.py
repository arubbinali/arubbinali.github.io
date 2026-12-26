# Runs the real app, unseen and far larger than the screen, and photographs its window.
import ctypes, os, pathlib, sys
from ctypes import wintypes as w
import numpy as np
os.environ.update(MYSQL_HOST="127.0.0.1", MYSQL_PORT="3399", MYSQL_PASSWORD="")
ctypes.windll.shcore.SetProcessDpiAwareness(2)
import tkinter as tk
import customtkinter as ctk
W, H = 7680, 4320
ctk.deactivate_automatic_dpi_awareness()
from customtkinter.windows.widgets.scaling import ScalingTracker
ScalingTracker.get_window_dpi_scaling = classmethod(lambda cls, window: 1)
tk.Misc.winfo_screenwidth = lambda self: W
tk.Misc.winfo_screenheight = lambda self: H
plain = ctk.CTk.geometry
def beside(self, text=None):
    if text is None: return plain(self)
    self.maxsize(W, H); self.attributes("-alpha", 0.0)
    return plain(self, f"{W}x{H}+0+0")
ctk.CTk.geometry = beside
ctk.CTk.mainloop = lambda self, *a, **k: None

# The hidden window never gets the keyboard, so what the app has tied to a key is called by name.
KEYS = {}
tied = ctk.CTkEntry.bind
def tie(self, sequence=None, command=None, add=True): KEYS[(self, sequence)] = command; return tied(self, sequence, command, add)
ctk.CTkEntry.bind = tie

user, gdi = ctypes.windll.user32, ctypes.windll.gdi32
for f, r, a in ((user.GetWindowDC, w.HDC, [w.HWND]), (user.PrintWindow, w.BOOL, [w.HWND, w.HDC, w.UINT]), (user.GetAncestor, w.HWND, [w.HWND, w.UINT]), (gdi.CreateCompatibleDC, w.HDC, [w.HDC]), (gdi.SelectObject, w.HGDIOBJ, [w.HDC, w.HGDIOBJ]), (gdi.DeleteObject, w.BOOL, [w.HGDIOBJ]), (gdi.DeleteDC, w.BOOL, [w.HDC]), (user.ReleaseDC, ctypes.c_int, [w.HWND, w.HDC]), (gdi.CreateDIBSection, w.HBITMAP, [w.HDC, ctypes.c_void_p, w.UINT, ctypes.POINTER(ctypes.c_void_p), w.HANDLE, w.DWORD]), (gdi.BitBlt, w.BOOL, [w.HDC] + [ctypes.c_int] * 4 + [w.HDC, ctypes.c_int, ctypes.c_int, w.DWORD])):
    f.restype, f.argtypes = r, a
class Head(ctypes.Structure):
    _fields_ = [(n, t) for n, t in (("size", w.DWORD), ("width", w.LONG), ("height", w.LONG), ("planes", w.WORD), ("bits", w.WORD), ("kind", w.DWORD), ("bytes", w.DWORD), ("x", w.LONG), ("y", w.LONG), ("used", w.DWORD), ("important", w.DWORD))]

user.SetWindowPos.argtypes = [w.HWND, w.HWND] + [ctypes.c_int] * 4 + [w.UINT]
user.GetWindowLongPtrW.restype = ctypes.c_ssize_t; user.GetWindowLongPtrW.argtypes = [w.HWND, ctypes.c_int]
user.SetWindowLongPtrW.restype = ctypes.c_ssize_t; user.SetWindowLongPtrW.argtypes = [w.HWND, ctypes.c_int, ctypes.c_ssize_t]
SCREEN = (user.GetSystemMetrics(0), user.GetSystemMetrics(1))
steps = lambda size, part: [0] if size <= part else [-round(k * (size - part) / -(-(size - part) // part)) for k in range(-(-(size - part) // part) + 1)]
CORNERS = [(x, y) for y in steps(H, SCREEN[1]) for x in steps(W, SCREEN[0])]

# Nothing of it can be seen, and the mouse goes through it. It is behind all other windows.
def hide(window):
    hwnd = user.GetAncestor(window.winfo_id(), 2)
    user.SetWindowLongPtrW(hwnd, -20, user.GetWindowLongPtrW(hwnd, -20) | 0x80000 | 0x20 | 0x80 | 0x08000000) # layered, transparent, tool, never active
    window.attributes("-alpha", 0.0)
    user.SetWindowPos(hwnd, 1, 0, 0, 0, 0, 0x13)
    return hwnd

# Windows only draws what is on the screen, so the window is moved until each part of it was there.
def photo(window):
    hwnd = user.GetAncestor(window.winfo_id(), 2)
    for x, y in CORNERS[1:] + CORNERS[:1]: # it ends where it was
        user.SetWindowPos(hwnd, 1, x, y, 0, 0, 0x11); window.update(); window.update_idletasks()
    gdi.GdiFlush()
    dc = user.GetWindowDC(hwnd); mem = gdi.CreateCompatibleDC(dc); bits = ctypes.c_void_p()
    head = Head(ctypes.sizeof(Head), W, -H, 1, 32, 0, 0, 0, 0, 0, 0)
    bitmap = gdi.CreateDIBSection(dc, ctypes.byref(head), 0, ctypes.byref(bits), None, 0); old = gdi.SelectObject(mem, bitmap)
    gdi.BitBlt(mem, 0, 0, W, H, dc, 0, 0, 0x00CC0020); gdi.GdiFlush()
    image = np.ctypeslib.as_array(ctypes.cast(bits, ctypes.POINTER(ctypes.c_uint8)), (H, W, 4))[:, :, :3].copy()
    gdi.SelectObject(mem, old); gdi.DeleteObject(bitmap); gdi.DeleteDC(mem); user.ReleaseDC(hwnd, dc)
    return image

def open_app(folder):
    folder = pathlib.Path(folder).resolve(); sys.path.insert(0, str(folder)); os.chdir(folder)
    space = {"__name__": "__main__", "__file__": str(folder / "main.py")}
    exec(compile((folder / "main.py").read_text(encoding="utf-8"), "main.py", "exec"), space)
    hide(space["window"])
    return space
